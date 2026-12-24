package sevadesk.account;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import sevadesk.DemoData;

@Controller
class LoginController {

    private final boolean demo;

    LoginController(@Value("${seva.demo-data}") boolean demo) {
        this.demo = demo;
    }

    @GetMapping("/login")
    String login(@RequestParam(required = false) String drive, @RequestParam(required = false) String error,
                 Model model) {
        model.addAttribute("failed", error != null);
        model.addAttribute("drive", drive);
        model.addAttribute("demo", demo);
        model.addAttribute("demoPassword", DemoData.PASSWORD);
        return "login";
    }
}
