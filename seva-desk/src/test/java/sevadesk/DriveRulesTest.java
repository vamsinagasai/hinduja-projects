package sevadesk;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static sevadesk.TestDesk.TODAY;
import static sevadesk.TestDesk.form;
import static sevadesk.TestDesk.tomorrow;

import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import sevadesk.common.FieldRuleBroken;
import sevadesk.common.NotFound;
import sevadesk.common.RuleBroken;
import sevadesk.drive.DriveCatalog;
import sevadesk.drive.DriveForm;
import sevadesk.drive.DriveForm.ShiftRow;
import sevadesk.drive.DriveService;
import sevadesk.signup.SignupService;

@DeskTest
class DriveRulesTest {

    @Autowired
    private TestDesk desk;
    @Autowired
    private DriveService drives;
    @Autowired
    private DriveCatalog catalog;
    @Autowired
    private SignupService signups;

    @BeforeEach
    void emptyDesk() {
        desk.reset();
    }

    @Test
    void morePlacesBringPeopleInFromTheWaitingListInOrder() {
        Long drive = desk.drive(tomorrow("Weeding", 9, 11, 1));
        Long shift = desk.shift(drive, "Weeding");
        for (String name : List.of("Asha", "Ravi", "Meera", "Kabir")) {
            signups.join(desk.person(name), shift);
        }

        drives.update(drive, withCapacity(drives.formOf(drive), 3));

        assertThat(desk.names(shift, "CONFIRMED")).containsExactly("Asha", "Ravi", "Meera");
        assertThat(desk.names(shift, "WAITING")).containsExactly("Kabir");
    }

    @Test
    void placesCannotGoBelowThePeopleWhoHaveOne() {
        Long drive = desk.drive(tomorrow("Weeding", 9, 11, 3));
        signups.join(desk.person("Asha"), desk.shift(drive, "Weeding"));
        signups.join(desk.person("Ravi"), desk.shift(drive, "Weeding"));

        assertThatThrownBy(() -> drives.update(drive, withCapacity(drives.formOf(drive), 1)))
                .isInstanceOfSatisfying(FieldRuleBroken.class,
                        rule -> assertThat(rule.getField()).isEqualTo("shifts[0].capacity"));
    }

    @Test
    void timeIsFixedOnceSomeoneHasJoined() {
        Long drive = desk.drive(tomorrow("Weeding", 9, 11, 3));
        ShiftRow old = drives.formOf(drive).getShifts().getFirst();
        ShiftRow later = new ShiftRow(old.getId(), old.getTask(), old.getDay(), LocalTime.of(10, 0), old.getTo(), old.getCapacity());
        drives.update(drive, withShifts(drives.formOf(drive), later));
        signups.join(desk.person("Asha"), old.getId());

        assertThatThrownBy(() -> drives.update(drive, withShifts(drives.formOf(drive), old)))
                .isInstanceOf(FieldRuleBroken.class).hasMessageContaining("time cannot change");
    }

    @Test
    void shiftWithPeopleCannotBeRemovedButAnEmptyOneCan() {
        Long drive = desk.drive(tomorrow("Weeding", 9, 11, 3), tomorrow("Watering", 12, 13, 3));
        signups.join(desk.person("Asha"), desk.shift(drive, "Weeding"));
        ShiftRow weeding = drives.formOf(drive).getShifts().get(0);
        ShiftRow watering = drives.formOf(drive).getShifts().get(1);

        assertThatThrownBy(() -> drives.update(drive, withShifts(drives.formOf(drive), watering)))
                .isInstanceOf(RuleBroken.class).hasMessageContaining("cannot be removed");
        drives.update(drive, withShifts(drives.formOf(drive), weeding));

        assertThat(drives.formOf(drive).getShifts()).extracting(ShiftRow::getTask).containsExactly("Weeding");
    }

    @Test
    void editFromAnOldCopyOfTheFormIsRefused() {
        Long drive = desk.drive(tomorrow("Weeding", 9, 11, 3));
        DriveForm firstCopy = drives.formOf(drive);
        drives.update(drive, withCapacity(drives.formOf(drive), 4));

        assertThatThrownBy(() -> drives.update(drive, firstCopy))
                .isInstanceOf(RuleBroken.class).hasMessageContaining("Someone else changed");
    }

    @Test
    void shiftOfAnotherDriveCannotBeEditedThroughThisOne() {
        Long mine = desk.drive(tomorrow("Weeding", 9, 11, 3));
        Long other = desk.drive(tomorrow("Watering", 9, 11, 3));
        ShiftRow foreign = drives.formOf(other).getShifts().getFirst();

        assertThatThrownBy(() -> drives.update(mine, withShifts(drives.formOf(mine), foreign)))
                .isInstanceOf(NotFound.class);
    }

    @Test
    void shiftMustEndAfterItStartsAndBeInTheFuture() {
        ShiftRow earlierToday = new ShiftRow(null, "Weeding", TODAY, LocalTime.of(7, 0), LocalTime.of(9, 0), 3);

        assertThatThrownBy(() -> drives.create(form(tomorrow("Weeding", 11, 9, 3))))
                .isInstanceOfSatisfying(FieldRuleBroken.class,
                        rule -> assertThat(rule.getField()).isEqualTo("shifts[0].to"));
        assertThatThrownBy(() -> drives.create(form(earlierToday)))
                .isInstanceOfSatisfying(FieldRuleBroken.class,
                        rule -> assertThat(rule.getField()).isEqualTo("shifts[0].day"));
    }

    @Test
    void homeListDropsDrivesThatAreOver() {
        desk.drive(tomorrow("Weeding", 9, 11, 3));
        assertThat(catalog.open(null)).hasSize(1);

        desk.setTime(TODAY.plusDays(1), 11, 0);

        assertThat(catalog.open(null)).isEmpty();
        assertThat(catalog.all()).hasSize(1);
    }

    private static DriveForm withShifts(DriveForm form, ShiftRow... shifts) {
        return new DriveForm(form.getVersion(), form.getTitle(), form.getKind(), form.getPlace(), form.getSummary(), List.of(shifts));
    }

    private static DriveForm withCapacity(DriveForm form, int capacity) {
        ShiftRow row = form.getShifts().getFirst();
        return withShifts(form, new ShiftRow(row.getId(), row.getTask(), row.getDay(), row.getFrom(), row.getTo(), capacity));
    }
}
