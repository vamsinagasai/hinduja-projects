package sevadesk.signup;

/** Where one person stands on one shift. {@code line} is their place in the waiting list, or 0 once they are in. */
public record Standing(boolean confirmed, int line, boolean checkedIn) {
}
