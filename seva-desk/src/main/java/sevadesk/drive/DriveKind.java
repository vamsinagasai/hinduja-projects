package sevadesk.drive;

import java.util.Locale;

public enum DriveKind {
    BLOOD("Blood donation"),
    BEACH("Beach clean-up"),
    TEACHING("Teaching"),
    TREES("Tree planting");

    private final String label;

    DriveKind(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }

    /** The drawing for this kind, in static/art. */
    public String getArt() {
        return "/art/" + name().toLowerCase(Locale.ROOT) + ".svg";
    }
}
