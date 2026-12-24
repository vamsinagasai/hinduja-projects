package sevadesk.certificate;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import sevadesk.account.SignedIn;
import sevadesk.common.Notice;
import sevadesk.common.RuleBroken;

@Controller
class CertificateController {

    private final CertificateService certificates;

    CertificateController(CertificateService certificates) {
        this.certificates = certificates;
    }

    @PostMapping("/me/certificates")
    String issue(@AuthenticationPrincipal SignedIn me, RedirectAttributes next) {
        try {
            return "redirect:/me/certificates/" + certificates.issue(me.id()).code();
        } catch (RuleBroken rule) {
            Notice.bad(next, rule.getMessage());
            return "redirect:/me";
        }
    }

    @GetMapping("/me/certificates/{code}")
    String certificate(@PathVariable String code, @AuthenticationPrincipal SignedIn me, Model model) {
        model.addAttribute("certificate", certificates.ownedBy(me.id(), code));
        model.addAttribute("checkUrl", ServletUriComponentsBuilder.fromCurrentContextPath().path("/check").toUriString());
        return "certificate";
    }

    /** Public: anyone holding a certificate can see whether it is real. */
    @GetMapping("/check")
    String check(@RequestParam(required = false) String code, Model model) {
        boolean asked = code != null && !code.isBlank();
        model.addAttribute("asked", asked);
        model.addAttribute("code", code);
        model.addAttribute("found", asked ? certificates.check(code).orElse(null) : null);
        return "check";
    }
}
