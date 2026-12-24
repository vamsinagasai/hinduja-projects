package sevadesk.drive;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface ShiftRepository extends JpaRepository<Shift, Long> {

    /**
     * Holds the shift until the transaction ends. Everything that counts, gives out or frees places
     * takes this lock first, which is what keeps a shift from being overfilled.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Shift s where s.id = :id")
    Optional<Shift> lock(Long id);

    /** Locks in id order, so two requests can never wait for each other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Shift s where s.drive.id = :driveId order by s.id")
    List<Shift> lockAllOf(Long driveId);
}
