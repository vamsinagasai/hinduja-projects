package sevadesk.common;

import java.security.SecureRandom;
import java.util.Locale;
import java.util.function.Predicate;

/** Short codes that people read out and type in, so letters and digits that look alike are left out. */
public final class Codes {

    private static final String ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private Codes() {
    }

    public static String unused(int length, Predicate<String> taken) {
        String code;
        do {
            code = RANDOM.ints(length, 0, ALPHABET.length())
                    .collect(StringBuilder::new, (text, i) -> text.append(ALPHABET.charAt(i)), StringBuilder::append)
                    .toString();
        } while (taken.test(code));
        return code;
    }

    /** Accepts what people really type: lower case, spaces and dashes. */
    public static String clean(String typed) {
        return typed == null ? "" : typed.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
    }
}
