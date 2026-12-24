package sevadesk.common;

import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/** A one-time message shown at the top of the next page. */
public record Notice(boolean good, String text) {

    public static void good(RedirectAttributes next, String text) {
        next.addFlashAttribute("notice", new Notice(true, text));
    }

    public static void bad(RedirectAttributes next, String text) {
        next.addFlashAttribute("notice", new Notice(false, text));
    }
}
