package sevadesk.drive;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import sevadesk.common.India;

/**
 * What a coordinator fills in to create or edit a drive. A plain class and not a record: Spring can only
 * give back a half valid form, with a word in a number field for example, when it can set fields one by one.
 */
public class DriveForm {

    private long version;
    @NotBlank(message = "Give the drive a name.")
    @Size(max = 80, message = "Keep the name under 80 characters.")
    private String title;
    @NotNull(message = "Pick a kind of drive.")
    private DriveKind kind;
    @NotBlank(message = "Say where people should come.")
    @Size(max = 120, message = "Keep the place under 120 characters.")
    private String place;
    @NotBlank(message = "Say what volunteers will do.")
    @Size(max = 600, message = "Keep the details under 600 characters.")
    private String summary;
    @Valid
    @NotNull(message = "Add at least one shift.")
    @Size(min = 1, max = 12, message = "A drive needs between 1 and 12 shifts.")
    private List<ShiftRow> shifts = new ArrayList<>();

    public DriveForm() {
    }

    public DriveForm(long version, String title, DriveKind kind, String place, String summary, List<ShiftRow> shifts) {
        this.version = version;
        this.title = title;
        this.kind = kind;
        this.place = place;
        this.summary = summary;
        this.shifts = shifts;
    }

    static DriveForm blank() {
        return new DriveForm(0, "", null, "", "", List.of(ShiftRow.blank()));
    }

    static DriveForm of(Drive drive) {
        return new DriveForm(drive.getVersion(), drive.getTitle(), drive.getKind(), drive.getPlace(),
                drive.getSummary(), drive.getShifts().stream().map(ShiftRow::of).toList());
    }

    public long getVersion() {
        return version;
    }

    public void setVersion(long version) {
        this.version = version;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public DriveKind getKind() {
        return kind;
    }

    public void setKind(DriveKind kind) {
        this.kind = kind;
    }

    public String getPlace() {
        return place;
    }

    public void setPlace(String place) {
        this.place = place;
    }

    public String getSummary() {
        return summary;
    }

    public void setSummary(String summary) {
        this.summary = summary;
    }

    public List<ShiftRow> getShifts() {
        return shifts;
    }

    public void setShifts(List<ShiftRow> shifts) {
        this.shifts = shifts;
    }

    public static class ShiftRow {

        private Long id;
        @NotBlank(message = "Say what this shift is for.")
        @Size(max = 80, message = "Keep the task under 80 characters.")
        private String task;
        @NotNull(message = "Pick a date.")
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
        private LocalDate day;
        @NotNull(message = "Pick a start time.")
        @DateTimeFormat(iso = DateTimeFormat.ISO.TIME)
        private LocalTime from;
        @NotNull(message = "Pick an end time.")
        @DateTimeFormat(iso = DateTimeFormat.ISO.TIME)
        private LocalTime to;
        @NotNull(message = "Enter the number of places.")
        @Min(value = 1, message = "A shift needs at least 1 place.")
        @Max(value = 200, message = "A shift can have up to 200 places.")
        private Integer capacity;

        public ShiftRow() {
        }

        public ShiftRow(Long id, String task, LocalDate day, LocalTime from, LocalTime to, Integer capacity) {
            this.id = id;
            this.task = task;
            this.day = day;
            this.from = from;
            this.to = to;
            this.capacity = capacity;
        }

        static ShiftRow blank() {
            return new ShiftRow(null, "", null, null, null, 10);
        }

        static ShiftRow of(Shift shift) {
            return new ShiftRow(shift.getId(), shift.getTask(), India.dayOf(shift.getStartsAt()),
                    India.timeOf(shift.getStartsAt()), India.timeOf(shift.getEndsAt()), shift.getCapacity());
        }

        Instant startsAt() {
            return India.at(day, from);
        }

        Instant endsAt() {
            return India.at(day, to);
        }

        public Long getId() {
            return id;
        }

        public void setId(Long id) {
            this.id = id;
        }

        public String getTask() {
            return task;
        }

        public void setTask(String task) {
            this.task = task;
        }

        public LocalDate getDay() {
            return day;
        }

        public void setDay(LocalDate day) {
            this.day = day;
        }

        public LocalTime getFrom() {
            return from;
        }

        public void setFrom(LocalTime from) {
            this.from = from;
        }

        public LocalTime getTo() {
            return to;
        }

        public void setTo(LocalTime to) {
            this.to = to;
        }

        public Integer getCapacity() {
            return capacity;
        }

        public void setCapacity(Integer capacity) {
            this.capacity = capacity;
        }
    }
}
