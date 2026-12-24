package sevadesk.drive;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import java.time.Duration;
import java.time.Instant;

@Entity
public class Shift {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Drive drive;
    private String task;
    private Instant startsAt;
    private Instant endsAt;
    private int capacity;

    protected Shift() {
    }

    Shift(Drive drive, String task, Instant startsAt, Instant endsAt, int capacity) {
        this.drive = drive;
        this.task = task;
        this.startsAt = startsAt;
        this.endsAt = endsAt;
        this.capacity = capacity;
    }

    void change(String task, Instant startsAt, Instant endsAt, int capacity) {
        this.task = task;
        this.startsAt = startsAt;
        this.endsAt = endsAt;
        this.capacity = capacity;
    }

    public int minutes() {
        return (int) Duration.between(startsAt, endsAt).toMinutes();
    }

    public Long getId() {
        return id;
    }

    public Drive getDrive() {
        return drive;
    }

    public String getTask() {
        return task;
    }

    public Instant getStartsAt() {
        return startsAt;
    }

    public Instant getEndsAt() {
        return endsAt;
    }

    public int getCapacity() {
        return capacity;
    }
}
