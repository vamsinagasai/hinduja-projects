package sevadesk.signup;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SignupRepository extends JpaRepository<Signup, Long> {

    int countByShiftIdAndStatus(Long shiftId, SignupStatus status);

    boolean existsByShiftId(Long shiftId);

    boolean existsByCode(String code);

    Optional<Signup> findByShiftIdAndAccountId(Long shiftId, Long accountId);

    List<Signup> findByShiftIdAndStatusOrderById(Long shiftId, SignupStatus status, Limit limit);

    /** Shifts this person is on, or waiting for, that share any time with the given one. */
    @Query("""
            select s from Signup s join fetch s.shift t
            where s.account.id = :accountId and t.startsAt < :endsAt and t.endsAt > :startsAt
            order by t.startsAt""")
    List<Signup> findOverlapping(Long accountId, Instant startsAt, Instant endsAt);

    @Query("""
            select s from Signup s join fetch s.shift t join fetch t.drive
            where s.account.id = :accountId order by t.startsAt, t.id""")
    List<Signup> findAllOf(Long accountId);

    @Query("""
            select s from Signup s join fetch s.account
            where s.shift.drive.id = :driveId order by s.id""")
    List<Signup> findAllOnDrive(Long driveId);

    Optional<Signup> findByCode(String code);

    @Query("select s.shift.id from Signup s where s.code = :code and s.shift.drive.id = :driveId")
    Optional<Long> findShiftIdByCode(String code, Long driveId);

    @Query("select s.shift.id from Signup s where s.id = :signupId and s.shift.drive.id = :driveId")
    Optional<Long> findShiftIdOnDrive(Long signupId, Long driveId);

    @Query("""
            select s.shift.id as shiftId,
                   sum(case when s.status = CONFIRMED then 1 else 0 end) as confirmed,
                   sum(case when s.status = WAITING then 1 else 0 end) as waiting
            from Signup s where s.shift.id in :shiftIds group by s.shift.id""")
    List<Headcount> countByShift(Collection<Long> shiftIds);

    /** How many people in the same waiting list joined it earlier. */
    @Query("""
            select count(s) from Signup s
            where s.shift.id = :shiftId and s.status = WAITING and s.id < :signupId""")
    int countAhead(Long shiftId, Long signupId);

    interface Headcount {
        Long getShiftId();

        int getConfirmed();

        int getWaiting();
    }
}
