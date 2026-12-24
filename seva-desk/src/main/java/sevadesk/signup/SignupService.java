package sevadesk.signup;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sevadesk.account.Account;
import sevadesk.account.AccountRepository;
import sevadesk.common.Codes;
import sevadesk.common.India;
import sevadesk.common.NotFound;
import sevadesk.common.RuleBroken;
import sevadesk.drive.Shift;
import sevadesk.drive.ShiftRepository;

/**
 * Joining and leaving shifts. Rows are always locked in the same order, person first and then shift:
 * the shift lock protects the number of places, the person lock stops one person from
 * joining two overlapping shifts at the same moment.
 */
@Service
@Transactional
public class SignupService {

    private static final int CODE_LENGTH = 6;

    private final AccountRepository accounts;
    private final ShiftRepository shifts;
    private final SignupRepository signups;
    private final Clock clock;

    SignupService(AccountRepository accounts, ShiftRepository shifts, SignupRepository signups, Clock clock) {
        this.accounts = accounts;
        this.shifts = shifts;
        this.signups = signups;
        this.clock = clock;
    }

    public Standing join(Long accountId, Long shiftId) {
        Account account = accounts.lock(accountId).orElseThrow(() -> new NotFound("There is no such person."));
        Shift shift = lockShift(shiftId);
        Instant now = clock.instant();

        if (shift.getDrive().isDone() || !now.isBefore(shift.getStartsAt())) {
            throw new RuleBroken("This shift has already started, so it is closed for joining.");
        }
        if (signups.findByShiftIdAndAccountId(shiftId, accountId).isPresent()) {
            throw new RuleBroken("You have already joined this shift.");
        }
        // A place in a waiting list counts too, otherwise moving up could create an overlap later.
        signups.findOverlapping(accountId, shift.getStartsAt(), shift.getEndsAt()).stream().findFirst()
                .ifPresent(other -> {
                    throw new RuleBroken("This is at the same time as your shift \"%s\", %s. Leave that one first."
                            .formatted(other.getShift().getTask(),
                                    India.hours(other.getShift().getStartsAt(), other.getShift().getEndsAt())));
                });

        boolean free = signups.countByShiftIdAndStatus(shiftId, SignupStatus.CONFIRMED) < shift.getCapacity();
        SignupStatus status = free ? SignupStatus.CONFIRMED : SignupStatus.WAITING;
        Signup signup = signups.save(new Signup(shift, account, status,
                Codes.unused(CODE_LENGTH, signups::existsByCode), now));
        return standing(signup);
    }

    public void leave(Long accountId, Long shiftId) {
        Shift shift = lockShift(shiftId);
        Signup signup = signups.findByShiftIdAndAccountId(shiftId, accountId)
                .orElseThrow(() -> new RuleBroken("You are not on this shift."));
        if (!clock.instant().isBefore(shift.getStartsAt()) || signup.isCheckedIn()) {
            throw new RuleBroken("This shift has already started, so you cannot leave it here. "
                    + "Please tell the coordinator.");
        }
        signups.delete(signup);
        signups.flush();
        fillFreePlaces(shift);
    }

    /** Moves people up from the waiting list, first come first served. The caller must hold the shift lock. */
    public void fillFreePlaces(Shift shift) {
        int free = shift.getCapacity() - signups.countByShiftIdAndStatus(shift.getId(), SignupStatus.CONFIRMED);
        if (free > 0) {
            signups.findByShiftIdAndStatusOrderById(shift.getId(), SignupStatus.WAITING, Limit.of(free))
                    .forEach(next -> next.moveUp(clock.instant()));
        }
    }

    @Transactional(readOnly = true)
    public List<MyShift> shiftsOf(Long accountId) {
        Instant now = clock.instant();
        return signups.findAllOf(accountId).stream().map(signup -> MyShift.of(signup, standing(signup), now)).toList();
    }

    private Standing standing(Signup signup) {
        int line = signup.isConfirmed() ? 0 : signups.countAhead(signup.getShift().getId(), signup.getId()) + 1;
        return new Standing(signup.isConfirmed(), line, signup.isCheckedIn());
    }

    private Shift lockShift(Long shiftId) {
        return shifts.lock(shiftId).orElseThrow(() -> new NotFound("There is no such shift."));
    }
}
