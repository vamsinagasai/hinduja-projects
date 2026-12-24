package sevadesk.signup;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import java.time.Instant;
import sevadesk.account.Account;
import sevadesk.drive.Shift;

/** One person on one shift, either with a place or in the waiting list. */
@Entity
public class Signup {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Shift shift;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Account account;
    @Enumerated(EnumType.STRING)
    private SignupStatus status;
    private String code;
    private Instant joinedAt;
    private Instant movedUpAt;
    private Instant checkedInAt;
    private int creditedMinutes;

    protected Signup() {
    }

    public Signup(Shift shift, Account account, SignupStatus status, String code, Instant joinedAt) {
        this.shift = shift;
        this.account = account;
        this.status = status;
        this.code = code;
        this.joinedAt = joinedAt;
    }

    void moveUp(Instant now) {
        status = SignupStatus.CONFIRMED;
        movedUpAt = now;
    }

    public void checkIn(Instant now) {
        checkedInAt = now;
    }

    public void undoCheckIn() {
        checkedInAt = null;
    }

    public void creditHours() {
        if (isCheckedIn()) {
            creditedMinutes = shift.minutes();
        }
    }

    public boolean isConfirmed() {
        return status == SignupStatus.CONFIRMED;
    }

    public boolean isCheckedIn() {
        return checkedInAt != null;
    }

    public Long getId() {
        return id;
    }

    public Shift getShift() {
        return shift;
    }

    public Account getAccount() {
        return account;
    }

    public String getCode() {
        return code;
    }

    public Instant getJoinedAt() {
        return joinedAt;
    }

    public Instant getMovedUpAt() {
        return movedUpAt;
    }

    public Instant getCheckedInAt() {
        return checkedInAt;
    }

    public int getCreditedMinutes() {
        return creditedMinutes;
    }
}
