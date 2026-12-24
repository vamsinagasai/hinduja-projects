package sevadesk.certificate;

import sevadesk.common.India;

public record CertificateView(String code, String name, String hours, int shifts, String issued) {

    static CertificateView of(Certificate certificate) {
        String code = certificate.getCode();
        return new CertificateView(code.substring(0, 5) + "-" + code.substring(5), certificate.getName(),
                India.duration(certificate.getMinutes()), certificate.getShifts(),
                India.day(certificate.getIssuedAt()));
    }
}
