package sevadesk.drive;

import java.time.Instant;
import java.util.List;
import sevadesk.common.India;
import sevadesk.signup.Standing;

/** What the pages show. Plain data, so templates never touch the database. */
public final class DriveViews {

    private DriveViews() {
    }

    /** One card in a list of drives. */
    public record Card(Long id, String title, DriveKind kind, String place, String when, int shifts,
                       int free, int confirmed, int waiting, boolean today, boolean joinable, boolean over,
                       boolean done) {
    }

    public record Page(Long id, String title, DriveKind kind, String place, String summary, String when,
                       boolean done, List<ShiftLine> shifts) {
    }

    /** One shift as the person looking at it sees it. {@code mine} is null unless they have joined. */
    public record ShiftLine(Long id, String task, Instant startsAt, Instant endsAt, int capacity,
                            int confirmed, int waiting, boolean started, Standing mine) {

        public String day() {
            return India.day(startsAt);
        }

        public String hours() {
            return India.hours(startsAt, endsAt);
        }

        public int free() {
            return Math.max(0, capacity - confirmed);
        }
    }
}
