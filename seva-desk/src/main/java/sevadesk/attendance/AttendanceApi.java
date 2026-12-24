package sevadesk.attendance;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Called by attendance.js. Every change answers with the new list, so the page needs no second request. */
@RestController
@RequestMapping("/api/drives/{driveId}")
class AttendanceApi {

    record CheckIn(@NotBlank(message = "Type the code first.") String code) {
    }

    record CheckedIn(String name, AttendanceView list) {
    }

    private final AttendanceService attendance;

    AttendanceApi(AttendanceService attendance) {
        this.attendance = attendance;
    }

    @GetMapping("/attendance")
    AttendanceView list(@PathVariable Long driveId) {
        return attendance.of(driveId);
    }

    @PostMapping("/check-ins")
    CheckedIn checkIn(@PathVariable Long driveId, @Valid @RequestBody CheckIn request) {
        String name = attendance.checkIn(driveId, request.code());
        return new CheckedIn(name, attendance.of(driveId));
    }

    @DeleteMapping("/check-ins/{signupId}")
    AttendanceView undo(@PathVariable Long driveId, @PathVariable Long signupId) {
        attendance.undoCheckIn(driveId, signupId);
        return attendance.of(driveId);
    }
}
