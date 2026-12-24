package sevadesk.certificate;

import java.time.Clock;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sevadesk.account.Account;
import sevadesk.account.AccountRepository;
import sevadesk.common.Codes;
import sevadesk.common.NotFound;
import sevadesk.common.RuleBroken;
import sevadesk.signup.MyShift;
import sevadesk.signup.SignupService;

@Service
@Transactional
public class CertificateService {

    /** Long enough that nobody can find other people's certificates by guessing. */
    private static final int CODE_LENGTH = 10;

    private final CertificateRepository certificates;
    private final AccountRepository accounts;
    private final SignupService signups;
    private final Clock clock;

    CertificateService(CertificateRepository certificates, AccountRepository accounts, SignupService signups,
                       Clock clock) {
        this.certificates = certificates;
        this.accounts = accounts;
        this.signups = signups;
        this.clock = clock;
    }

    /** Returns the latest certificate if the hours have not changed since, otherwise makes a new one. */
    public CertificateView issue(Long accountId) {
        Account account = accounts.lock(accountId).orElseThrow(() -> new NotFound("There is no such person."));
        List<MyShift> done = signups.shiftsOf(accountId).stream()
                .filter(shift -> shift.creditedMinutes() > 0).toList();
        if (done.isEmpty()) {
            throw new RuleBroken("You get a certificate once your first shift is credited.");
        }
        int minutes = done.stream().mapToInt(MyShift::creditedMinutes).sum();
        Certificate certificate = certificates.findFirstByAccountIdOrderByIdDesc(accountId)
                .filter(latest -> latest.getMinutes() == minutes && latest.getShifts() == done.size())
                .orElseGet(() -> certificates.save(new Certificate(
                        Codes.unused(CODE_LENGTH, certificates::existsByCode),
                        accountId, account.getName(), minutes, done.size(), clock.instant())));
        return CertificateView.of(certificate);
    }

    @Transactional(readOnly = true)
    public CertificateView ownedBy(Long accountId, String code) {
        return certificates.findByCodeAndAccountId(Codes.clean(code), accountId).map(CertificateView::of)
                .orElseThrow(() -> new NotFound("There is no such certificate."));
    }

    @Transactional(readOnly = true)
    public Optional<CertificateView> check(String typedCode) {
        return certificates.findByCode(Codes.clean(typedCode)).map(CertificateView::of);
    }
}
