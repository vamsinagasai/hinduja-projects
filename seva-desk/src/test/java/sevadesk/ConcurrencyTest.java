package sevadesk;

import static org.assertj.core.api.Assertions.assertThat;
import static sevadesk.TestDesk.tomorrow;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Timeout;
import org.springframework.beans.factory.annotation.Autowired;
import sevadesk.common.RuleBroken;
import sevadesk.signup.SignupService;
import sevadesk.signup.Standing;

@DeskTest
@Timeout(60)
class ConcurrencyTest {

    @Autowired
    private TestDesk desk;
    @Autowired
    private SignupService signups;

    @BeforeEach
    void emptyDesk() {
        desk.reset();
    }

    @RepeatedTest(5)
    void fiftyPeopleAtOnceForFivePlaces() throws Exception {
        Long shift = desk.shift(desk.drive(tomorrow("Weeding", 9, 11, 5)), "Weeding");
        List<Long> people = IntStream.range(0, 50).mapToObj(i -> desk.person("Person" + i)).toList();

        List<Standing> results = allAtOnce(people.stream()
                .map(person -> (Callable<Standing>) () -> signups.join(person, shift)).toList());

        assertThat(results).filteredOn(Standing::confirmed).hasSize(5);
        assertThat(results).filteredOn(standing -> !standing.confirmed()).extracting(Standing::line)
                .containsExactlyInAnyOrderElementsOf(IntStream.rangeClosed(1, 45).boxed().toList());
        assertThat(desk.names(shift, "CONFIRMED")).hasSize(5);
    }

    @RepeatedTest(5)
    void everyoneLeavingAtOnceFillsEachPlaceOnce() throws Exception {
        Long shift = desk.shift(desk.drive(tomorrow("Weeding", 9, 11, 5)), "Weeding");
        List<Long> people = IntStream.range(0, 12).mapToObj(i -> desk.person("Person" + i)).toList();
        people.forEach(person -> signups.join(person, shift));

        allAtOnce(people.subList(0, 5).stream().map(person -> (Callable<Boolean>) () -> {
            signups.leave(person, shift);
            return true;
        }).toList());

        assertThat(desk.names(shift, "CONFIRMED"))
                .containsExactly("Person5", "Person6", "Person7", "Person8", "Person9");
        assertThat(desk.names(shift, "WAITING")).containsExactly("Person10", "Person11");
    }

    @RepeatedTest(5)
    void onePersonCannotRaceIntoTwoOverlappingShifts() throws Exception {
        Long drive = desk.drive(tomorrow("Weeding", 9, 11, 5), tomorrow("Watering", 10, 12, 5));
        Long asha = desk.person("Asha");

        List<Boolean> joined = allAtOnce(List.of("Weeding", "Watering").stream()
                .map(task -> desk.shift(drive, task))
                .map(shift -> (Callable<Boolean>) () -> {
                    try {
                        return signups.join(asha, shift).confirmed();
                    } catch (RuleBroken overlap) {
                        return false;
                    }
                }).toList());

        assertThat(joined).containsExactlyInAnyOrder(true, false);
        assertThat(signups.shiftsOf(asha)).hasSize(1);
    }

    /** Holds every thread at the same line, lets them go together, and rethrows anything that failed. */
    private static <T> List<T> allAtOnce(List<Callable<T>> jobs) throws Exception {
        CountDownLatch ready = new CountDownLatch(jobs.size());
        CountDownLatch go = new CountDownLatch(1);
        try (var threads = Executors.newFixedThreadPool(jobs.size())) {
            List<Future<T>> running = jobs.stream().map(job -> threads.submit(() -> {
                ready.countDown();
                go.await();
                return job.call();
            })).toList();
            ready.await();
            go.countDown();

            List<T> results = new ArrayList<>();
            for (Future<T> one : running) {
                results.add(one.get());
            }
            return results;
        }
    }
}
