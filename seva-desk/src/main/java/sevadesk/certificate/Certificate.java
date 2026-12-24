package sevadesk.certificate;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;

@Entity
public class Certificate {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String code;
    private Long accountId;
    private String name;
    private int minutes;
    private int shifts;
    private Instant issuedAt;

    protected Certificate() {
    }

    Certificate(String code, Long accountId, String name, int minutes, int shifts, Instant issuedAt) {
        this.code = code;
        this.accountId = accountId;
        this.name = name;
        this.minutes = minutes;
        this.shifts = shifts;
        this.issuedAt = issuedAt;
    }

    String getCode() {
        return code;
    }

    String getName() {
        return name;
    }

    int getMinutes() {
        return minutes;
    }

    int getShifts() {
        return shifts;
    }

    Instant getIssuedAt() {
        return issuedAt;
    }
}
