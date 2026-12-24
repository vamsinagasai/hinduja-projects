package sevadesk.drive;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface DriveRepository extends JpaRepository<Drive, Long> {

    @Query("select distinct d from Drive d join fetch d.shifts")
    List<Drive> findAllWithShifts();

    @Query("select d from Drive d join fetch d.shifts where d.id = :id")
    Optional<Drive> findWithShifts(Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select d from Drive d where d.id = :id")
    Optional<Drive> lock(Long id);
}
