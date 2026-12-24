package sevadesk;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static sevadesk.TestDesk.TODAY;
import static sevadesk.TestDesk.tomorrow;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import sevadesk.common.RuleBroken;
import sevadesk.signup.MyShift;
import sevadesk.signup.SignupService;
import sevadesk.signup.Standing;

@DeskTest
class SignupRulesTest {

    @Autowired
    private TestDesk desk;
    @Autowired
    private SignupService signups;

    @BeforeEach
    void emptyDesk() {
        desk.reset();
    }

    @Test
    void fullShiftPutsPeopleInTheWaitingListInOrder() {
        Long shift = desk.shift(desk.drive(tomorrow("Weeding", 9, 11, 1)), "Weeding");

        assertThat(signups.join(desk.person("Asha"), shift)).isEqualTo(new Standing(true, 0, false));
        assertThat(signups.join(desk.person("Ravi"), shift)).isEqualTo(new Standing(false, 1, false));
        assertThat(signups.join(desk.person("Meera"), shift)).isEqualTo(new Standing(false, 2, false));
    }

    @Test
    void leavingMovesTheFirstPersonInLineUp() {
        Long shift = desk.shift(desk.drive(tomorrow("Weeding", 9, 11, 1)), "Weeding");
        Long asha = desk.person("Asha");
        Long ravi = desk.person("Ravi");
        signups.join(asha, shift);
        signups.join(ravi, shift);
        signups.join(desk.person("Meera"), shift);

        signups.leave(asha, shift);

        assertThat(desk.names(shift, "CONFIRMED")).containsExactly("Ravi");
        assertThat(desk.names(shift, "WAITING")).containsExactly("Meera");
        assertThat(signups.shiftsOf(ravi)).singleElement().extracting(MyShift::movedUp).isEqualTo(true);
    }

    @Test
    void joiningAgainStartsAtTheEndOfTheLine() {
        Long shift = desk.shift(desk.drive(tomorrow("Weeding", 9, 11, 1)), "Weeding");
        Long ravi = desk.person("Ravi");
        signups.join(desk.person("Asha"), shift);
        signups.join(ravi, shift);
        signups.join(desk.person("Meera"), shift);

        signups.leave(ravi, shift);
        signups.join(ravi, shift);

        assertThat(desk.names(shift, "WAITING")).containsExactly("Meera", "Ravi");
    }

    @Test
    void waitingPersonWhoLeavesDoesNotMoveAnyoneIn() {
        Long shift = desk.shift(desk.drive(tomorrow("Weeding", 9, 11, 1)), "Weeding");
        Long ravi = desk.person("Ravi");
        signups.join(desk.person("Asha"), shift);
        signups.join(ravi, shift);
        signups.join(desk.person("Meera"), shift);

        signups.leave(ravi, shift);

        assertThat(desk.names(shift, "CONFIRMED")).containsExactly("Asha");
        assertThat(desk.names(shift, "WAITING")).containsExactly("Meera");
    }

    @Test
    void samePersonCannotJoinTwice() {
        Long shift = desk.shift(desk.drive(tomorrow("Weeding", 9, 11, 5)), "Weeding");
        Long asha = desk.person("Asha");
        signups.join(asha, shift);

        assertThatThrownBy(() -> signups.join(asha, shift)).isInstanceOf(RuleBroken.class)
                .hasMessageContaining("already joined");
    }

    @Test
    void overlappingShiftsAreRefusedEvenWhenOnlyWaiting() {
        Long drive = desk.drive(tomorrow("Weeding", 9, 11, 1), tomorrow("Watering", 10, 12, 5));
        Long asha = desk.person("Asha");
        signups.join(desk.person("Ravi"), desk.shift(drive, "Weeding"));
        signups.join(asha, desk.shift(drive, "Weeding"));

        assertThatThrownBy(() -> signups.join(asha, desk.shift(drive, "Watering"))).isInstanceOf(RuleBroken.class)
                .hasMessageContaining("same time").hasMessageContaining("Weeding");
    }

    @Test
    void shiftsThatOnlyTouchAreFine() {
        Long drive = desk.drive(tomorrow("Weeding", 9, 11, 5), tomorrow("Watering", 11, 12, 5));
        Long asha = desk.person("Asha");
        signups.join(asha, desk.shift(drive, "Weeding"));

        assertThat(signups.join(asha, desk.shift(drive, "Watering")).confirmed()).isTrue();
    }

    @Test
    void nobodyCanJoinOrLeaveOnceTheShiftStarts() {
        Long shift = desk.shift(desk.drive(tomorrow("Weeding", 9, 11, 5)), "Weeding");
        Long asha = desk.person("Asha");
        signups.join(asha, shift);
        desk.setTime(TODAY.plusDays(1), 9, 0);

        assertThatThrownBy(() -> signups.join(desk.person("Ravi"), shift)).isInstanceOf(RuleBroken.class);
        assertThatThrownBy(() -> signups.leave(asha, shift)).isInstanceOf(RuleBroken.class);
        assertThat(desk.names(shift, "CONFIRMED")).containsExactly("Asha");
    }
}
