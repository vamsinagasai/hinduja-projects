package sevadesk.drive;

import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sevadesk.common.India;
import sevadesk.common.NotFound;
import sevadesk.signup.MyShift;
import sevadesk.signup.SignupRepository;
import sevadesk.signup.SignupRepository.Headcount;
import sevadesk.signup.SignupService;
import sevadesk.signup.Standing;

/** Reads drives for the pages. Changes go through {@link DriveService}. */
@Service
@Transactional(readOnly = true)
public class DriveCatalog {

    private final DriveRepository drives;
    private final SignupRepository signups;
    private final SignupService signupService;
    private final Clock clock;

    DriveCatalog(DriveRepository drives, SignupRepository signups, SignupService signupService, Clock clock) {
        this.drives = drives;
        this.signups = signups;
        this.signupService = signupService;
        this.clock = clock;
    }

    /** Drives with something still to come, soonest first. A null kind means all of them. */
    public List<DriveViews.Card> open(DriveKind kind) {
        return cards(drives.findAllWithShifts().stream()
                .filter(drive -> !drive.isDone() && !isOver(drive))
                .filter(drive -> kind == null || drive.getKind() == kind)
                .sorted(Comparator.comparing(DriveCatalog::firstStart))
                .toList());
    }

    /** Every drive, newest first, for the coordinators' desk. */
    public List<DriveViews.Card> all() {
        return cards(drives.findAllWithShifts().stream()
                .sorted(Comparator.comparing(DriveCatalog::firstStart).reversed())
                .toList());
    }

    /** One drive as this person sees it. A null account means nobody is signed in. */
    public DriveViews.Page page(Long driveId, Long accountId) {
        Drive drive = drives.findWithShifts(driveId).orElseThrow(() -> new NotFound("There is no such drive."));
        Map<Long, Headcount> heads = headcounts(drive.getShifts());
        Map<Long, Standing> mine = accountId == null ? Map.of() : signupService.shiftsOf(accountId).stream()
                .collect(Collectors.toMap(MyShift::shiftId, MyShift::standing));
        Instant now = clock.instant();

        List<DriveViews.ShiftLine> lines = drive.getShifts().stream()
                .map(shift -> new DriveViews.ShiftLine(shift.getId(), shift.getTask(), shift.getStartsAt(),
                        shift.getEndsAt(), shift.getCapacity(), confirmed(heads, shift), waiting(heads, shift),
                        !now.isBefore(shift.getStartsAt()), mine.get(shift.getId())))
                .toList();
        return new DriveViews.Page(drive.getId(), drive.getTitle(), drive.getKind(), drive.getPlace(),
                drive.getSummary(), when(drive), drive.isDone(), lines);
    }

    private List<DriveViews.Card> cards(List<Drive> found) {
        Map<Long, Headcount> heads = headcounts(found.stream().flatMap(drive -> drive.getShifts().stream()).toList());
        return found.stream().map(drive -> card(drive, heads)).toList();
    }

    private DriveViews.Card card(Drive drive, Map<Long, Headcount> heads) {
        Instant now = clock.instant();
        List<Shift> shifts = drive.getShifts();
        int confirmed = shifts.stream().mapToInt(shift -> confirmed(heads, shift)).sum();
        int waiting = shifts.stream().mapToInt(shift -> waiting(heads, shift)).sum();
        int free = shifts.stream().filter(shift -> now.isBefore(shift.getStartsAt()))
                .mapToInt(shift -> Math.max(0, shift.getCapacity() - confirmed(heads, shift))).sum();
        boolean today = shifts.stream().anyMatch(shift ->
                India.dayOf(shift.getStartsAt()).equals(India.dayOf(now)));
        boolean joinable = shifts.stream().anyMatch(shift -> now.isBefore(shift.getStartsAt()));
        return new DriveViews.Card(drive.getId(), drive.getTitle(), drive.getKind(), drive.getPlace(), when(drive),
                shifts.size(), free, confirmed, waiting, today, joinable, isOver(drive), drive.isDone());
    }

    private Map<Long, Headcount> headcounts(Collection<Shift> shifts) {
        return signups.countByShift(shifts.stream().map(Shift::getId).toList()).stream()
                .collect(Collectors.toMap(Headcount::getShiftId, Function.identity()));
    }

    private static int confirmed(Map<Long, Headcount> heads, Shift shift) {
        Headcount count = heads.get(shift.getId());
        return count == null ? 0 : count.getConfirmed();
    }

    private static int waiting(Map<Long, Headcount> heads, Shift shift) {
        Headcount count = heads.get(shift.getId());
        return count == null ? 0 : count.getWaiting();
    }

    private boolean isOver(Drive drive) {
        return drive.getShifts().stream().noneMatch(shift -> clock.instant().isBefore(shift.getEndsAt()));
    }

    private static Instant firstStart(Drive drive) {
        return drive.getShifts().getFirst().getStartsAt();
    }

    private static String when(Drive drive) {
        String first = India.day(firstStart(drive));
        String last = India.day(drive.getShifts().getLast().getStartsAt());
        return first.equals(last) ? first : first + " to " + last;
    }
}
