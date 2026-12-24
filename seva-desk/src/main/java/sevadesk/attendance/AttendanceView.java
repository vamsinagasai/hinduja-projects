package sevadesk.attendance;

import java.util.List;

/** The live list for one drive, as sent to the attendance page. */
public record AttendanceView(boolean done, boolean canClose, int checkedIn, int expected, List<ShiftList> shifts) {

    public record ShiftList(Long id, String task, String when, int capacity, List<Person> people) {
    }

    /** {@code arrived} is the check-in time, or null. {@code line} is the place in the waiting list, or 0. */
    public record Person(Long signupId, String name, int line, String arrived) {
    }
}
