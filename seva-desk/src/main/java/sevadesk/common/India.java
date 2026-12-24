package sevadesk.common;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Times are stored as instants and always read and shown in Indian time. */
@Configuration
public class India {

    public static final ZoneId ZONE = ZoneId.of("Asia/Kolkata");

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("EEE d MMM yyyy", Locale.ENGLISH);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);

    @Bean
    Clock clock() {
        return Clock.system(ZONE);
    }

    public static Instant at(LocalDate day, LocalTime time) {
        return day.atTime(time).atZone(ZONE).toInstant();
    }

    public static LocalDate dayOf(Instant instant) {
        return instant.atZone(ZONE).toLocalDate();
    }

    public static LocalTime timeOf(Instant instant) {
        return instant.atZone(ZONE).toLocalTime();
    }

    public static String day(Instant instant) {
        return DAY.format(instant.atZone(ZONE));
    }

    public static String time(Instant instant) {
        return TIME.format(instant.atZone(ZONE)).toLowerCase(Locale.ENGLISH);
    }

    public static String hours(Instant from, Instant to) {
        return time(from) + " to " + time(to);
    }

    /** 270 becomes "4 hours 30 minutes". */
    public static String duration(int minutes) {
        int hours = minutes / 60;
        int rest = minutes % 60;
        String inHours = hours == 1 ? "1 hour" : hours + " hours";
        String inMinutes = rest == 1 ? "1 minute" : rest + " minutes";
        if (rest == 0) {
            return inHours;
        }
        return hours == 0 ? inMinutes : inHours + " " + inMinutes;
    }
}
