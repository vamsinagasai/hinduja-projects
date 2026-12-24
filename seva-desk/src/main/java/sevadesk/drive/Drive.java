package sevadesk.drive;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
public class Drive {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String title;
    @Enumerated(EnumType.STRING)
    private DriveKind kind;
    private String place;
    private String summary;
    private boolean done;
    /** Goes up on every saved edit, so an edit made from an old copy of the form can be refused. */
    private long version;

    @OneToMany(mappedBy = "drive", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("startsAt, id")
    private List<Shift> shifts = new ArrayList<>();

    public Drive() {
    }

    public void describe(String title, DriveKind kind, String place, String summary) {
        this.title = title;
        this.kind = kind;
        this.place = place;
        this.summary = summary;
        version++;
    }

    public Shift addShift(String task, Instant startsAt, Instant endsAt, int capacity) {
        Shift shift = new Shift(this, task, startsAt, endsAt, capacity);
        shifts.add(shift);
        return shift;
    }

    public void markDone() {
        done = true;
    }

    public Long getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    public DriveKind getKind() {
        return kind;
    }

    public String getPlace() {
        return place;
    }

    public String getSummary() {
        return summary;
    }

    public boolean isDone() {
        return done;
    }

    public long getVersion() {
        return version;
    }

    public List<Shift> getShifts() {
        return shifts;
    }
}
