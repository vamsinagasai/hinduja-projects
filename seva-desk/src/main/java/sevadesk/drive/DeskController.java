package sevadesk.drive;

import jakarta.validation.Valid;
import java.util.function.Supplier;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import sevadesk.common.FieldRuleBroken;
import sevadesk.common.Notice;
import sevadesk.common.RuleBroken;

/** The coordinators' list of drives, and the form to create or edit one. */
@Controller
@RequestMapping("/desk")
class DeskController {

    private final DriveCatalog catalog;
    private final DriveService drives;

    DeskController(DriveCatalog catalog, DriveService drives) {
        this.catalog = catalog;
        this.drives = drives;
    }

    @ModelAttribute("kinds")
    DriveKind[] kinds() {
        return DriveKind.values();
    }

    @GetMapping
    String desk(Model model) {
        var all = catalog.all();
        model.addAttribute("open", all.stream().filter(drive -> !drive.done()).toList().reversed());
        model.addAttribute("closed", all.stream().filter(DriveViews.Card::done).toList());
        return "desk/drives";
    }

    @GetMapping("/drives/new")
    String blankForm(Model model) {
        model.addAttribute("form", DriveForm.blank());
        return "desk/form";
    }

    @PostMapping("/drives/new")
    String create(@Valid @ModelAttribute("form") DriveForm form, BindingResult problems, RedirectAttributes next) {
        return save(problems, next, "The drive is ready. Volunteers can join it now.", () -> drives.create(form));
    }

    @GetMapping("/drives/{id}/edit")
    String filledForm(@PathVariable Long id, Model model, RedirectAttributes next) {
        try {
            model.addAttribute("form", drives.formOf(id));
            return "desk/form";
        } catch (RuleBroken rule) {
            Notice.bad(next, rule.getMessage());
            return "redirect:/desk/drives/" + id;
        }
    }

    @PostMapping("/drives/{id}/edit")
    String update(@PathVariable Long id, @Valid @ModelAttribute("form") DriveForm form, BindingResult problems,
                  RedirectAttributes next) {
        return save(problems, next, "Your changes are saved.", () -> {
            drives.update(id, form);
            return id;
        });
    }

    @PostMapping("/drives/{id}/done")
    String markDone(@PathVariable Long id, RedirectAttributes next) {
        try {
            drives.markDone(id);
            Notice.good(next, "The drive is closed and hours are credited.");
        } catch (RuleBroken rule) {
            Notice.bad(next, rule.getMessage());
        }
        return "redirect:/desk/drives/" + id;
    }


    private static String save(BindingResult problems, RedirectAttributes next, String thanks, Supplier<Long> save) {
        if (!problems.hasErrors()) {
            try {
                Long id = save.get();
                Notice.good(next, thanks);
                return "redirect:/desk/drives/" + id;
            } catch (FieldRuleBroken rule) {
                problems.rejectValue(rule.getField(), "rule", rule.getMessage());
            } catch (RuleBroken rule) {
                problems.reject("rule", rule.getMessage());
            }
        }
        return "desk/form";
    }
}
