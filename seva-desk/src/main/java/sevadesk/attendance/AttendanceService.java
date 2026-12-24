package sevadesk.attendance;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sevadesk.attendance.AttendanceView.Person;
import sevadesk.attendance.AttendanceView.ShiftList;
import sevadesk.common.Codes;
import sevadesk.common.India;
import sevadesk.common.NotFound;
import sevadesk.common.RuleBroken;
import sevadesk.drive.Drive;
import sevadesk.drive.DriveRepository;
import sevadesk.drive.Shift;
import sevadesk.drive.ShiftRepository;
import sevadesk.signup.Signup;
import sevadesk.signup.SignupRepository;

@Service
@Transactional
public class AttendanceService {

    static final Duration OPENS_BEFORE_START = Duration.ofHours(1);

    private final DriveRepository drives;
    private final ShiftRepository shifts;
    private final SignupRepository signups;
    private final Clock clock;

    AttendanceService(DriveRepository drives, ShiftRepository shifts, SignupRepository signups, Clock clock) {
        this.drives = drives;
        this.shifts = shifts;
        this.signups = signups;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public AttendanceView of(Long driveId) {
        Drive drive = find(driveId);
        Map<Long, List<Signup>> byShift = signups.findAllOnDrive(driveId).stream()
                .collect(Collectors.groupingBy(signup -> signup.getShift().getId()));
        List<ShiftList> lists = drive.getShifts().stream()
                .map(shift -> new ShiftList(shift.getId(), shift.getTask(), when(shift), shift.getCapacity(),
                        people(byShift.getOrDefault(shift.getId(), List.of()))))
                .toList();

        List<Person> expected = lists.stream().flatMap(list -> list.people().stream())
                .filter(person -> person.line() == 0).toList();
        int checkedIn = (int) expected.stream().filter(person -> person.arrived() != null).count();
        Instant now = clock.instant();
        boolean over = drive.getShifts().stream().noneMatch(shift -> now.isBefore(shift.getEndsAt()));
        return new AttendanceView(drive.isDone(), over && !drive.isDone(), checkedIn, expected.size(), lists);
    }

    /** Checks in the person who holds this code and returns their name. */
    public String checkIn(Long driveId, String typedCode) {
        // Read only the id first: the row itself must be read after the lock, or it could be out of date.
        Long shiftId = signups.findShiftIdByCode(Codes.clean(typedCode), driveId)
                .orElseThrow(() -> new NotFound("Nobody on this drive has that code. Check it and try again."));
        Shift shift = lockOpenShift(shiftId);
        Signup signup = signups.findByCode(Codes.clean(typedCode))
                .orElseThrow(() -> new NotFound("This person has just left the shift."));

        String name = signup.getAccount().getName();
        if (!signup.isConfirmed()) {
            throw new RuleBroken(name + " is still in the waiting list for " + shift.getTask() + ".");
        }
        if (signup.isCheckedIn()) {
            throw new RuleBroken(name + " is already checked in.");
        }
        Instant opens = shift.getStartsAt().minus(OPENS_BEFORE_START);
        if (clock.instant().isBefore(opens)) {
            throw new RuleBroken("Check-in for " + shift.getTask() + " opens on "
                    + India.day(opens) + " at " + India.time(opens) + ".");
        }
        signup.checkIn(clock.instant());
        return name;
    }

    public void undoCheckIn(Long driveId, Long signupId) {
        Long shiftId = signups.findShiftIdOnDrive(signupId, driveId).orElseThrow(AttendanceService::notOnDrive);
        lockOpenShift(shiftId);
        signups.findById(signupId).orElseThrow(AttendanceService::notOnDrive).undoCheckIn();
    }

    /** Everyone on the drive, one row each, for a spreadsheet. */
    @Transactional(readOnly = true)
    public String csv(Long driveId) {
        Drive drive = find(driveId);
        Map<Long, Shift> byId = drive.getShifts().stream().collect(Collectors.toMap(Shift::getId, shift -> shift));
        List<List<String>> rows = new ArrayList<>();
        rows.add(List.of("Drive", "Shift", "Date", "Time", "Name", "Email", "Status", "Checked in at", "Hours"));
        signups.findAllOnDrive(driveId).stream()
                .sorted(Comparator.comparing((Signup signup) -> byId.get(signup.getShift().getId()).getStartsAt())
                        .thenComparing(Signup::getId))
                .forEach(signup -> {
                    Shift shift = byId.get(signup.getShift().getId());
                    rows.add(List.of(drive.getTitle(), shift.getTask(), India.day(shift.getStartsAt()),
                            India.hours(shift.getStartsAt(), shift.getEndsAt()), signup.getAccount().getName(),
                            signup.getAccount().getEmail(), signup.isConfirmed() ? "Has a place" : "Waiting",
                            signup.isCheckedIn() ? India.time(signup.getCheckedInAt()) : "",
                            Csv.hours(signup.getCreditedMinutes())));
                });
        return Csv.write(rows);
    }

    private Drive find(Long driveId) {
        return drives.findWithShifts(driveId).orElseThrow(() -> new NotFound("There is no such drive."));
    }

    private Shift lockOpenShift(Long shiftId) {
        Shift shift = shifts.lock(shiftId).orElseThrow(AttendanceService::notOnDrive);
        if (shift.getDrive().isDone()) {
            throw new RuleBroken("This drive is closed, so attendance cannot change.");
        }
        return shift;
    }

    private static List<Person> people(List<Signup> inOrder) {
        List<Person> people = new ArrayList<>();
        inOrder.stream().filter(Signup::isConfirmed).forEach(signup -> people.add(new Person(
                signup.getId(), signup.getAccount().getName(), 0,
                signup.isCheckedIn() ? India.time(signup.getCheckedInAt()) : null)));
        int line = 1;
        for (Signup signup : inOrder) {
            if (!signup.isConfirmed()) {
                people.add(new Person(signup.getId(), signup.getAccount().getName(), line++, null));
            }
        }
        return people;
    }

    private static String when(Shift shift) {
        return India.day(shift.getStartsAt()) + ", " + India.hours(shift.getStartsAt(), shift.getEndsAt());
    }

    private static NotFound notOnDrive() {
        return new NotFound("This person is not on this drive.");
    }
}
