package sevadesk;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import sevadesk.account.Account;
import sevadesk.account.AccountRepository;
import sevadesk.account.Role;
import sevadesk.common.Codes;
import sevadesk.common.India;
import sevadesk.drive.Drive;
import sevadesk.drive.DriveKind;
import sevadesk.drive.DriveRepository;
import sevadesk.drive.Shift;
import sevadesk.signup.Signup;
import sevadesk.signup.SignupRepository;
import sevadesk.signup.SignupStatus;

/**
 * Made-up people and drives for an empty database, dated around today so every screen has something on it.
 * It writes rows directly because the services rightly refuse to add people to shifts in the past.
 */
@Component
@ConditionalOnProperty("seva.demo-data")
public class DemoData implements ApplicationRunner {

    /** Shown on the login page. Only ever used for the made-up accounts. */
    public static final String PASSWORD = "seva-demo";

    private final AccountRepository accounts;
    private final DriveRepository drives;
    private final SignupRepository signups;
    private final PasswordEncoder passwords;
    private final Clock clock;

    DemoData(AccountRepository accounts, DriveRepository drives, SignupRepository signups,
             PasswordEncoder passwords, Clock clock) {
        this.accounts = accounts;
        this.drives = drives;
        this.signups = signups;
        this.passwords = passwords;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (accounts.count() > 0) {
            return;
        }
        String hash = passwords.encode(PASSWORD);
        accounts.save(new Account("Leela", "leela@example.com", hash, Role.COORDINATOR));
        List<Account> people = List.of("Asha", "Ravi", "Meera", "Kabir", "Farah", "Arjun", "Nila", "Dev", "Priya",
                        "Imran", "Tara", "Joseph").stream()
                .map(name -> accounts.save(new Account(name, name.toLowerCase() + "@example.com", hash, Role.VOLUNTEER)))
                .toList();

        LocalDate today = LocalDate.now(clock);
        blood(today, people);
        beach(today.plusDays(4), people);
        teaching(today.plusDays(6), people);
        trees(today.plusDays(9), people);
        lakeside(today.minusDays(1), people);
        finished(today, people);
    }

    /** The drive that is on right now. It stays inside today even when the app starts close to midnight. */
    private void blood(LocalDate today, List<Account> people) {
        LocalTime now = LocalTime.now(clock).truncatedTo(ChronoUnit.HOURS);
        LocalTime from = now.getHour() < 1 ? LocalTime.MIDNIGHT : now.minusHours(1);
        LocalTime to = from.getHour() > 19 ? LocalTime.of(23, 59) : from.plusHours(4);

        Drive drive = drive("Blood donation camp", DriveKind.BLOOD, "Main auditorium, ground floor",
                "Help donors through the day: greet them, take their details, and make sure everyone sits down "
                        + "for juice and a biscuit before they leave. No medical work, the nurses do that.");
        Shift desk = drive.addShift("Registration desk", India.at(today, from), India.at(today, to), 6);
        Shift juice = drive.addShift("Juice and rest area", India.at(today, from), India.at(today, to), 4);
        Shift tomorrow = drive.addShift("Registration desk, day two", India.at(today.plusDays(1), LocalTime.of(9, 0)),
                India.at(today.plusDays(1), LocalTime.of(13, 0)), 8);
        drives.save(drive);
        arrived(add(desk, people.get(1)), 5);
        arrived(add(desk, people.get(2)), 9);
        add(desk, people.get(0));
        add(desk, people.get(3));
        arrived(add(juice, people.get(4)), 2);
        add(juice, people.get(5));
        add(juice, people.get(6));
        people.subList(7, 12).forEach(person -> add(tomorrow, person));
    }

    private void beach(LocalDate day, List<Account> people) {
        Drive drive = drive("Morning beach clean-up", DriveKind.BEACH, "Palm Grove beach, gate 2",
                "Walk the tide line in pairs and pick up what the sea and the weekend left behind. Gloves, sacks "
                        + "and water are given. Wear shoes that can get wet, and bring a cap.");
        Shift walk = drive.addShift("Tide line walk", India.at(day, LocalTime.of(6, 30)),
                India.at(day, LocalTime.of(9, 0)), 5);
        Shift sort = drive.addShift("Sorting and weighing", India.at(day, LocalTime.of(8, 30)),
                India.at(day, LocalTime.of(10, 30)), 6);
        drives.save(drive);
        people.subList(1, 8).forEach(person -> add(walk, person));
        people.subList(9, 11).forEach(person -> add(sort, person));
    }

    private void teaching(LocalDate day, List<Account> people) {
        Drive drive = drive("Reading and maths hour", DriveKind.TEACHING, "Government primary school, Lake Road",
                "Sit with four or five children from classes 3 to 5. One hour of reading aloud, one hour of maths "
                        + "games. The lesson sheets are ready, so you only need patience and a loud voice.");
        Shift first = drive.addShift("Classes 3 and 4", India.at(day, LocalTime.of(10, 0)),
                India.at(day, LocalTime.of(12, 0)), 6);
        Shift second = drive.addShift("Class 5", India.at(day, LocalTime.of(13, 0)),
                India.at(day, LocalTime.of(15, 0)), 4);
        drives.save(drive);
        add(first, people.get(0));
        add(first, people.get(8));
        add(first, people.get(4));
        add(second, people.get(11));
    }

    private void trees(LocalDate day, List<Account> people) {
        Drive drive = drive("Plant a shady path", DriveKind.TREES, "North gate, near the cycle stand",
                "Forty neem and pungam saplings need holes, soil, a stake and a first drink of water. "
                        + "Tools are shared, so come with a friend and take turns.");
        Shift dig = drive.addShift("Digging and planting", India.at(day, LocalTime.of(7, 0)),
                India.at(day, LocalTime.of(10, 0)), 12);
        drives.save(drive);
        people.subList(3, 8).forEach(person -> add(dig, person));
    }

    /** Over, but not closed yet, so a coordinator can try giving out hours. */
    private void lakeside(LocalDate day, List<Account> people) {
        Drive drive = drive("Lakeside clean-up", DriveKind.BEACH, "Lake Road steps",
                "Clear plastic from the steps and the path around the lake before the morning walkers arrive.");
        Shift morning = drive.addShift("Steps and path", India.at(day, LocalTime.of(6, 0)),
                India.at(day, LocalTime.of(8, 30)), 6);
        drives.save(drive);
        people.subList(0, 4).forEach(person -> arrived(add(morning, person), 3));
        add(morning, people.get(9));
    }

    private void finished(LocalDate today, List<Account> people) {
        Drive reading = drive("Library story time", DriveKind.TEACHING, "Town library, first floor",
                "Read picture books aloud to small groups and help them draw the ending.");
        LocalDate readingDay = today.minusDays(20);
        Shift stories = reading.addShift("Story circle", India.at(readingDay, LocalTime.of(10, 0)),
                India.at(readingDay, LocalTime.of(12, 30)), 5);
        close(reading, stories, people.subList(0, 5));

        Drive saplings = drive("Hostel garden day", DriveKind.TREES, "Behind the girls' hostel",
                "Turn the empty patch behind the hostel into a small kitchen garden.");
        LocalDate gardenDay = today.minusDays(34);
        Shift garden = saplings.addShift("Beds and seedlings", India.at(gardenDay, LocalTime.of(7, 0)),
                India.at(gardenDay, LocalTime.of(11, 0)), 8);
        close(saplings, garden, List.of(people.get(0), people.get(5), people.get(6), people.get(7)));
    }

    private void close(Drive drive, Shift shift, List<Account> people) {
        drives.save(drive);
        people.forEach(person -> {
            Signup signup = add(shift, person);
            arrived(signup, 4);
            signup.creditHours();
        });
        drive.markDone();
    }

    private static Drive drive(String title, DriveKind kind, String place, String summary) {
        Drive drive = new Drive();
        drive.describe(title, kind, place, summary);
        return drive;
    }

    private Signup add(Shift shift, Account person) {
        boolean free = signups.countByShiftIdAndStatus(shift.getId(), SignupStatus.CONFIRMED) < shift.getCapacity();
        Instant joined = shift.getStartsAt().minus(12, ChronoUnit.DAYS);
        return signups.save(new Signup(shift, person, free ? SignupStatus.CONFIRMED : SignupStatus.WAITING,
                Codes.unused(6, signups::existsByCode), joined));
    }

    private static void arrived(Signup signup, int minutesAfterStart) {
        signup.checkIn(signup.getShift().getStartsAt().plus(minutesAfterStart, ChronoUnit.MINUTES));
    }
}
