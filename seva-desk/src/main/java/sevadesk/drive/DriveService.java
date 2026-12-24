package sevadesk.drive;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sevadesk.common.FieldRuleBroken;
import sevadesk.common.India;
import sevadesk.common.NotFound;
import sevadesk.common.RuleBroken;
import sevadesk.drive.DriveForm.ShiftRow;
import sevadesk.signup.Signup;
import sevadesk.signup.SignupRepository;
import sevadesk.signup.SignupService;
import sevadesk.signup.SignupStatus;

/** Creates, edits and closes drives. Locks the drive first, then its shifts in id order. */
@Service
@Transactional
public class DriveService {

    private final DriveRepository drives;
    private final ShiftRepository shifts;
    private final SignupRepository signups;
    private final SignupService signupService;
    private final Clock clock;

    DriveService(DriveRepository drives, ShiftRepository shifts, SignupRepository signups,
                 SignupService signupService, Clock clock) {
        this.drives = drives;
        this.shifts = shifts;
        this.signups = signups;
        this.signupService = signupService;
        this.clock = clock;
    }

    public Long create(DriveForm form) {
        Drive drive = new Drive();
        drive.describe(form.getTitle().strip(), form.getKind(), form.getPlace().strip(), form.getSummary().strip());
        for (int i = 0; i < form.getShifts().size(); i++) {
            addShift(drive, form.getShifts().get(i), i);
        }
        return drives.save(drive).getId();
    }

    @Transactional(readOnly = true)
    public DriveForm formOf(Long driveId) {
        Drive drive = drives.findWithShifts(driveId).orElseThrow(DriveService::noSuchDrive);
        refuseIfDone(drive);
        return DriveForm.of(drive);
    }

    public void update(Long driveId, DriveForm form) {
        Drive drive = drives.lock(driveId).orElseThrow(DriveService::noSuchDrive);
        refuseIfDone(drive);
        if (drive.getVersion() != form.getVersion()) {
            throw new RuleBroken("Someone else changed this drive while you were editing. "
                    + "Open it again to see the latest details.");
        }
        Map<Long, Shift> current = shifts.lockAllOf(driveId).stream()
                .collect(Collectors.toMap(Shift::getId, Function.identity()));

        removeMissing(drive, current, form.getShifts());
        for (int i = 0; i < form.getShifts().size(); i++) {
            ShiftRow row = form.getShifts().get(i);
            if (row.getId() == null) {
                addShift(drive, row, i);
            } else if (current.containsKey(row.getId())) {
                changeShift(current.get(row.getId()), row, i);
            } else {
                throw new NotFound("There is no such shift on this drive.");
            }
        }
        drive.describe(form.getTitle().strip(), form.getKind(), form.getPlace().strip(), form.getSummary().strip());
    }

    /** Closes the drive and gives everyone who was checked in the full length of their shift. */
    public void markDone(Long driveId) {
        Drive drive = drives.lock(driveId).orElseThrow(DriveService::noSuchDrive);
        refuseIfDone(drive);
        Instant now = clock.instant();
        if (shifts.lockAllOf(driveId).stream().anyMatch(shift -> now.isBefore(shift.getEndsAt()))) {
            throw new RuleBroken("You can close this drive once its last shift has ended.");
        }
        signups.findAllOnDrive(driveId).forEach(Signup::creditHours);
        drive.markDone();
    }

    private void removeMissing(Drive drive, Map<Long, Shift> current, List<ShiftRow> rows) {
        Set<Long> kept = rows.stream().map(ShiftRow::getId).filter(Objects::nonNull).collect(Collectors.toSet());
        for (Shift shift : current.values()) {
            if (kept.contains(shift.getId())) {
                continue;
            }
            if (signups.existsByShiftId(shift.getId())) {
                throw new RuleBroken("People have joined \"%s\", so it cannot be removed.".formatted(shift.getTask()));
            }
            drive.getShifts().remove(shift);
        }
    }

    private void addShift(Drive drive, ShiftRow row, int index) {
        checkTimes(row, index);
        drive.addShift(row.getTask().strip(), row.startsAt(), row.endsAt(), row.getCapacity());
    }

    private void changeShift(Shift shift, ShiftRow row, int index) {
        boolean moved = !shift.getStartsAt().equals(row.startsAt()) || !shift.getEndsAt().equals(row.endsAt());
        if (moved) {
            if (signups.existsByShiftId(shift.getId())) {
                throw new FieldRuleBroken(field(index, "from"),
                        "People have joined this shift, so its time cannot change. It was %s, %s."
                                .formatted(India.day(shift.getStartsAt()),
                                        India.hours(shift.getStartsAt(), shift.getEndsAt())));
            }
            checkTimes(row, index);
        }
        int confirmed = signups.countByShiftIdAndStatus(shift.getId(), SignupStatus.CONFIRMED);
        if (row.getCapacity() < confirmed) {
            throw new FieldRuleBroken(field(index, "capacity"),
                    "%d people already have a place, so this cannot go below %d.".formatted(confirmed, confirmed));
        }
        shift.change(row.getTask().strip(), row.startsAt(), row.endsAt(), row.getCapacity());
        signupService.fillFreePlaces(shift);
    }

    private void checkTimes(ShiftRow row, int index) {
        if (!row.getTo().isAfter(row.getFrom())) {
            throw new FieldRuleBroken(field(index, "to"), "The end must be later than the start, on the same day.");
        }
        if (!row.startsAt().isAfter(clock.instant())) {
            throw new FieldRuleBroken(field(index, "day"), "Pick a day and time that is still to come.");
        }
    }

    private static void refuseIfDone(Drive drive) {
        if (drive.isDone()) {
            throw new RuleBroken("This drive is closed, so it cannot be changed.");
        }
    }

    private static NotFound noSuchDrive() {
        return new NotFound("There is no such drive.");
    }

    private static String field(int index, String name) {
        return "shifts[%d].%s".formatted(index, name);
    }
}
