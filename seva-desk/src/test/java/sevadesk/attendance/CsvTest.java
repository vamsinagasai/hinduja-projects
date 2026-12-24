package sevadesk.attendance;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class CsvTest {

    @ParameterizedTest
    @ValueSource(strings = {"=1+1", "+91", "-2", "@SUM(A1)", "  =1+1", "\t=1+1", "\r\n=1+1", "\uFF1D1+1"})
    void formulasBecomePlainText(String value) {
        assertThat(Csv.cell(value)).startsWith("\"'");
    }

    @Test
    void quotesCommasAndOrdinaryTextSurvive() {
        assertThat(Csv.write(List.of(List.of("Asha \"Ash\", R", "a-b", ""))))
                .isEqualTo("\uFEFF\"Asha \"\"Ash\"\", R\",\"a-b\",\"\"\r\n");
    }

    @Test
    void hoursAreDecimal() {
        assertThat(Csv.hours(150)).isEqualTo("2.5");
        assertThat(Csv.hours(600)).isEqualTo("10");
        assertThat(Csv.hours(0)).isEqualTo("0");
    }
}
