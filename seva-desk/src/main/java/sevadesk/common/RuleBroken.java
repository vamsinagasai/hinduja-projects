package sevadesk.common;

/** A request that is well formed but not allowed right now. The message is shown to the person as it is. */
public class RuleBroken extends RuntimeException {

    public RuleBroken(String message) {
        super(message);
    }
}
