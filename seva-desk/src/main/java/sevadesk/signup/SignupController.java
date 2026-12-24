package sevadesk.signup;

import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import sevadesk.account.SignedIn;
import sevadesk.common.India;
import sevadesk.common.Notice;
import sevadesk.common.RuleBroken;

@Controller
class SignupController {

    private final SignupService signups;

    SignupController(SignupService signups) {
        this.signups = signups;
    }

    @PostMapping("/shifts/{id}/join")
    String join(@PathVariable Long id, @RequestParam Long drive, @AuthenticationPrincipal SignedIn me,
                RedirectAttributes next) {
        try {
            Standing standing = signups.join(me.id(), id);
            Notice.good(next, standing.confirmed()
                    ? "You are in. Your check-in code is on the my shifts page."
                    : "This shift is full, so you are number " + standing.line()
                            + " in the waiting list. You move up on your own when someone leaves.");
        } catch (RuleBroken rule) {
            Notice.bad(next, rule.getMessage());
        }
        return "redirect:/drives/" + drive;
    }

    @PostMapping("/shifts/{id}/leave")
    String leave(@PathVariable Long id, @AuthenticationPrincipal SignedIn me, RedirectAttributes next) {
        try {
            signups.leave(me.id(), id);
            Notice.good(next, "You have left the shift. Thank you for telling us early.");
        } catch (RuleBroken rule) {
            Notice.bad(next, rule.getMessage());
        }
        return "redirect:/me";
    }

    @GetMapping("/me")
    String myShifts(@AuthenticationPrincipal SignedIn me, Model model) {
        List<MyShift> all = signups.shiftsOf(me.id());
        int minutes = all.stream().mapToInt(MyShift::creditedMinutes).sum();
        model.addAttribute("name", me.name());
        model.addAttribute("coming", all.stream().filter(shift -> !shift.ended()).toList());
        model.addAttribute("past", all.stream().filter(MyShift::ended).toList().reversed());
        model.addAttribute("minutes", minutes);
        model.addAttribute("hoursDone", India.duration(minutes));
        return "my-shifts";
    }
}
