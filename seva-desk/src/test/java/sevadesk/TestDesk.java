package sevadesk;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import sevadesk.account.Account;
import sevadesk.account.AccountRepository;
import sevadesk.account.Role;
import sevadesk.common.India;
import sevadesk.drive.DriveForm;
import sevadesk.drive.DriveForm.ShiftRow;
import sevadesk.drive.DriveKind;
import sevadesk.drive.DriveService;

/** Builds people and drives for tests, and holds a clock that tests can move. */
@TestConfiguration
@Import(TestDesk.MovableClock.class)
public class TestDesk {

    /** 8 am on 1 March 2027 in India. */
    static final LocalDate TODAY = LocalDate.of(2027, 3, 1);
    static final Instant START = India.at(TODAY, LocalTime.of(8, 0));

    @Autowired
    private AccountRepository accounts;
    @Autowired
    private DriveService drives;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private MovableClock clock;

    public void reset() {
        clock.now = START;
        List.of("certificate", "signup", "shift", "drive", "account").forEach(table -> jdbc.update("delete from " + table));
    }

    public void setTime(LocalDate day, int hour, int minute) {
        clock.now = India.at(day, LocalTime.of(hour, minute));
    }

    public void pass(Duration time) {
        clock.now = clock.now.plus(time);
    }

    public Long person(String name) {
        return accounts.save(new Account(name, name.toLowerCase() + "@example.com", "not-a-hash", Role.VOLUNTEER)).getId();
    }

    /** A shift tomorrow between two full hours. */
    static ShiftRow tomorrow(String task, int from, int to, int capacity) {
        return new ShiftRow(null, task, TODAY.plusDays(1), LocalTime.of(from, 0), LocalTime.of(to, 0), capacity);
    }

    static DriveForm form(ShiftRow... shifts) {
        return new DriveForm(0, "Park clean-up", DriveKind.TREES, "City park", "Bring gloves.", List.of(shifts));
    }

    public Long drive(ShiftRow... shifts) {
        return drives.create(form(shifts));
    }

    public Long shift(Long driveId, String task) {
        return jdbc.queryForObject("select id from shift where drive_id = ? and task = ?", Long.class, driveId, task);
    }

    public String code(Long shiftId, Long accountId) {
        return jdbc.queryForObject("select code from signup where shift_id = ? and account_id = ?",
                String.class, shiftId, accountId);
    }

    /** Names of the people with this status, in the order they joined. */
    public List<String> names(Long shiftId, String status) {
        return jdbc.queryForList("""
                select a.name from signup s join account a on a.id = s.account_id
                where s.shift_id = ? and s.status = ? order by s.id""", String.class, shiftId, status);
    }

    @Primary
    @TestConfiguration
    static class MovableClock extends Clock {

        private volatile Instant now = START;

        @Override
        public ZoneId getZone() {
            return India.ZONE;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return Clock.fixed(now, zone);
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
