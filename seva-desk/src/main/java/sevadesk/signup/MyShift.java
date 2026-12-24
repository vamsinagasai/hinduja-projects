package sevadesk.signup;

import java.time.Instant;
import sevadesk.common.India;
import sevadesk.drive.Drive;
import sevadesk.drive.DriveKind;
import sevadesk.drive.Shift;

/** One line on the "My shifts" page. */
public record MyShift(Long shiftId, Long driveId, String drive, DriveKind kind, String place, String task,
                      Instant startsAt, Instant endsAt, Standing standing, String code, boolean movedUp,
                      boolean started, boolean ended, boolean driveDone, int creditedMinutes) {

    static MyShift of(Signup signup, Standing standing, Instant now) {
        Shift shift = signup.getShift();
        Drive drive = shift.getDrive();
        return new MyShift(shift.getId(), drive.getId(), drive.getTitle(), drive.getKind(), drive.getPlace(),
                shift.getTask(), shift.getStartsAt(), shift.getEndsAt(), standing, signup.getCode(),
                signup.getMovedUpAt() != null, !now.isBefore(shift.getStartsAt()), !now.isBefore(shift.getEndsAt()),
                drive.isDone(), signup.getCreditedMinutes());
    }

    public String day() {
        return India.day(startsAt);
    }

    public String hours() {
        return India.hours(startsAt, endsAt);
    }

    public String credited() {
        return India.duration(creditedMinutes);
    }

    /** What became of a shift that is over. */
    public String outcome() {
        if (creditedMinutes > 0) {
            return credited();
        }
        if (!standing.confirmed()) {
            return "No place came free";
        }
        if (!driveDone) {
            return standing.checkedIn() ? "Hours come when the drive is closed" : "Not checked in yet";
        }
        return "Not checked in";
    }
}
