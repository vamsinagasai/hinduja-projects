package sevadesk.drive;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import sevadesk.account.Role;
import sevadesk.account.SignedIn;

/** The pages anyone can read. They show counts only, never who has joined. */
@Controller
class DriveController {

    private final DriveCatalog catalog;

    DriveController(DriveCatalog catalog) {
        this.catalog = catalog;
    }

    @GetMapping("/")
    String home(@RequestParam(required = false) DriveKind kind, Model model) {
        model.addAttribute("kinds", DriveKind.values());
        model.addAttribute("chosen", kind);
        model.addAttribute("drives", catalog.open(kind));
        return "home";
    }

    @GetMapping("/drives/{id}")
    String drive(@PathVariable Long id, @AuthenticationPrincipal SignedIn me, Model model) {
        boolean volunteer = me != null && me.role() == Role.VOLUNTEER;
        model.addAttribute("drive", catalog.page(id, volunteer ? me.id() : null));
        return "drive";
    }
}
