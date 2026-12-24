package sevadesk.certificate;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

interface CertificateRepository extends JpaRepository<Certificate, Long> {

    Optional<Certificate> findByCode(String code);

    Optional<Certificate> findByCodeAndAccountId(String code, Long accountId);

    Optional<Certificate> findFirstByAccountIdOrderByIdDesc(Long accountId);

    boolean existsByCode(String code);
}
