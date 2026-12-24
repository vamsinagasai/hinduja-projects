package sevadesk.common;

/** A broken rule that belongs to one field of a form, named the way Spring names it: {@code shifts[0].to}. */
public class FieldRuleBroken extends RuleBroken {

    private final String field;

    public FieldRuleBroken(String field, String message) {
        super(message);
        this.field = field;
    }

    public String getField() {
        return field;
    }
}
