package sevadesk;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static sevadesk.TestDesk.TODAY;
import static sevadesk.TestDesk.tomorrow;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import sevadesk.attendance.AttendanceService;
import sevadesk.certificate.CertificateService;
import sevadesk.certificate.CertificateView;
import sevadesk.common.NotFound;
import sevadesk.common.RuleBroken;
import sevadesk.drive.DriveService;
import sevadesk.signup.MyShift;
import sevadesk.signup.SignupService;

@DeskTest
class AttendanceTest {

    @Autowired
    private TestDesk desk;
    @Autowired
    private SignupService signups;
    @Autowired
    private AttendanceService attendance;
    @Autowired
    private DriveService drives;
    @Autowired
    private CertificateService certificates;

    private Long drive;
    private Long shift;
    private Long asha;
    private Long ravi;
    private Long meera;

    /** A two hour shift with two places: Asha and Ravi are in, Meera waits. */
    @BeforeEach
    void smallDrive() {
        desk.reset();
        drive = desk.drive(tomorrow("Weeding", 9, 11, 2));
        shift = desk.shift(drive, "Weeding");
        asha = desk.person("Asha");
        ravi = desk.person("Ravi");
        meera = desk.person("Meera");
        signups.join(asha, shift);
        signups.join(ravi, shift);
        signups.join(meera, shift);
    }

    @Test
    void checkInOpensOneHourBeforeTheShift() {
        String code = desk.code(shift, asha);
        desk.setTime(TODAY.plusDays(1), 7, 59);
        assertThatThrownBy(() -> attendance.checkIn(drive, code)).isInstanceOf(RuleBroken.class)
                .hasMessageContaining("opens on Tue 2 Mar 2027 at 8:00 am");

        desk.setTime(TODAY.plusDays(1), 8, 0);
        String asTyped = " " + code.substring(0, 3).toLowerCase() + "-" + code.substring(3);
        assertThat(attendance.checkIn(drive, asTyped)).isEqualTo("Asha");
        assertThat(attendance.of(drive).checkedIn()).isEqualTo(1);
    }

    @Test
    void wrongWaitingAndRepeatedCodesAreRefused() {
        desk.setTime(TODAY.plusDays(1), 9, 0);
        attendance.checkIn(drive, desk.code(shift, asha));
        Long otherDrive = desk.drive(tomorrow("Watering", 15, 16, 2));

        assertThatThrownBy(() -> attendance.checkIn(drive, desk.code(shift, asha))).hasMessageContaining("already checked in");
        assertThatThrownBy(() -> attendance.checkIn(drive, desk.code(shift, meera))).hasMessageContaining("waiting list");
        assertThatThrownBy(() -> attendance.checkIn(drive, "WRONG1")).isInstanceOf(NotFound.class);
        assertThatThrownBy(() -> attendance.checkIn(otherDrive, desk.code(shift, ravi))).isInstanceOf(NotFound.class);
    }

    @Test
    void closingCreditsOnlyThePeopleWhoCame() {
        desk.setTime(TODAY.plusDays(1), 9, 5);
        attendance.checkIn(drive, desk.code(shift, asha));
        assertThatThrownBy(() -> drives.markDone(drive)).isInstanceOf(RuleBroken.class)
                .hasMessageContaining("last shift has ended");

        desk.setTime(TODAY.plusDays(1), 11, 0);
        drives.markDone(drive);

        assertThat(signups.shiftsOf(asha)).extracting(MyShift::creditedMinutes).containsExactly(120);
        assertThat(signups.shiftsOf(ravi)).extracting(MyShift::creditedMinutes).containsExactly(0);
        assertThatThrownBy(() -> drives.markDone(drive)).isInstanceOf(RuleBroken.class);
        assertThatThrownBy(() -> attendance.checkIn(drive, desk.code(shift, ravi))).hasMessageContaining("closed");
    }

    @Test
    void certificateShowsCreditedHoursAndCanBeChecked() {
        assertThatThrownBy(() -> certificates.issue(asha)).isInstanceOf(RuleBroken.class);
        desk.setTime(TODAY.plusDays(1), 11, 0);
        attendance.checkIn(drive, desk.code(shift, asha));
        drives.markDone(drive);

        CertificateView certificate = certificates.issue(asha);

        assertThat(certificate.name()).isEqualTo("Asha");
        assertThat(certificate.hours()).isEqualTo("2 hours");
        assertThat(certificates.issue(asha)).isEqualTo(certificate);
        assertThat(certificates.check(certificate.code().toLowerCase())).contains(certificate);
        assertThat(certificates.check("AAAAA-AAAAA")).isEmpty();
        assertThatThrownBy(() -> certificates.ownedBy(ravi, certificate.code())).isInstanceOf(NotFound.class);
    }
}
