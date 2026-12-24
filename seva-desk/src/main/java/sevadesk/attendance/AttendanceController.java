package sevadesk.attendance;

import java.nio.charset.StandardCharsets;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import sevadesk.drive.DriveCatalog;

@Controller
@RequestMapping("/desk/drives/{id}")
class AttendanceController {

    private final AttendanceService attendance;
    private final DriveCatalog catalog;

    AttendanceController(AttendanceService attendance, DriveCatalog catalog) {
        this.attendance = attendance;
        this.catalog = catalog;
    }

    @GetMapping
    String page(@PathVariable Long id, Model model) {
        model.addAttribute("drive", catalog.page(id, null));
        return "desk/attendance";
    }

    @GetMapping("/attendance.csv")
    ResponseEntity<byte[]> download(@PathVariable Long id) {
        String fileName = ContentDisposition.attachment().filename("attendance-" + id + ".csv").build().toString();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, fileName)
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(attendance.csv(id).getBytes(StandardCharsets.UTF_8));
    }
}
