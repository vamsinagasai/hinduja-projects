package sevadesk;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestBuilders.formLogin;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.authenticated;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.unauthenticated;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static sevadesk.TestDesk.TODAY;
import static sevadesk.TestDesk.tomorrow;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import sevadesk.account.Account;
import sevadesk.account.AccountRepository;
import sevadesk.account.Role;
import sevadesk.account.SignedIn;
import sevadesk.signup.SignupService;

@DeskTest
class SecurityTest {

    @Autowired
    private MockMvc web;
    @Autowired
    private TestDesk desk;
    @Autowired
    private SignupService signups;
    @Autowired
    private AccountRepository accounts;
    @Autowired
    private PasswordEncoder passwords;

    private Long drive;
    private Long shift;
    private Long asha;

    @BeforeEach
    void smallDrive() {
        desk.reset();
        drive = desk.drive(tomorrow("Weeding", 9, 11, 2));
        shift = desk.shift(drive, "Weeding");
        asha = desk.person("Asha");
    }

    @ParameterizedTest
    @CsvSource({"/", "/login", "/check", "/check?code=nope", "/brand/brand.css", "/js/page.js", "/art/blood.svg"})
    void anyoneCanReadThePublicPages(String path) throws Exception {
        web.perform(get(path)).andExpect(status().isOk());
    }

    /** One line for each address that changes or shows something private, with the only role that may use it. */
    @ParameterizedTest
    @CsvSource({
            "GET,    /me,                               VOLUNTEER",
            "POST,   /me/certificates,                  VOLUNTEER",
            "GET,    /me/certificates/ABC,              VOLUNTEER",
            "POST,   /shifts/{shift}/join,              VOLUNTEER",
            "POST,   /shifts/{shift}/leave,             VOLUNTEER",
            "GET,    /desk,                             COORDINATOR",
            "GET,    /desk/drives/new,                  COORDINATOR",
            "POST,   /desk/drives/new,                  COORDINATOR",
            "GET,    /desk/drives/{drive},              COORDINATOR",
            "GET,    /desk/drives/{drive}/edit,         COORDINATOR",
            "POST,   /desk/drives/{drive}/edit,         COORDINATOR",
            "POST,   /desk/drives/{drive}/done,         COORDINATOR",
            "GET,    /desk/drives/{drive}/attendance.csv, COORDINATOR",
            "GET,    /api/drives/{drive}/attendance,    COORDINATOR",
            "POST,   /api/drives/{drive}/check-ins,     COORDINATOR",
            "DELETE, /api/drives/{drive}/check-ins/1,   COORDINATOR"})
    void eachAddressIsForOneRole(String method, String template, Role allowed) throws Exception {
        String path = template.replace("{drive}", drive.toString()).replace("{shift}", shift.toString());
        Role other = allowed == Role.VOLUNTEER ? Role.COORDINATOR : Role.VOLUNTEER;
        HttpMethod verb = HttpMethod.valueOf(method);

        web.perform(request(verb, path).with(csrf()).with(as(other))).andExpect(status().isForbidden());
        if (path.startsWith("/api/")) {
            web.perform(request(verb, path).with(csrf())).andExpect(status().isUnauthorized());
        } else {
            web.perform(request(verb, path).with(csrf())).andExpect(redirectedUrlPattern("**/login"));
        }
        web.perform(request(verb, path).with(csrf()).with(as(allowed)))
                .andExpect(result -> {
                    if (result.getResponse().getStatus() == 403 || result.getResponse().getStatus() == 401) {
                        throw new AssertionError(allowed + " was refused at " + path);
                    }
                });
    }

    @Test
    void addressesNobodyListedAreRefused() throws Exception {
        web.perform(get("/actuator").with(as(Role.COORDINATOR))).andExpect(status().isForbidden());
        web.perform(get("/h2-console").with(as(Role.COORDINATOR))).andExpect(status().isForbidden());
    }

    @Test
    void changesNeedACsrfToken() throws Exception {
        web.perform(post("/shifts/{id}/join", shift).param("drive", drive.toString()).with(as(Role.VOLUNTEER)))
                .andExpect(status().isForbidden());
        web.perform(post("/api/drives/{id}/check-ins", drive).with(as(Role.COORDINATOR))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"ABC234\"}"))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void apiAnswersWithProblemDetails() throws Exception {
        checkIn("{\"code\":\"NOPE22\"}").andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value(containsString("Nobody on this drive")));
        checkIn("{\"code\":\" \"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Type the code first."));
        checkIn("not json").andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        signups.join(asha, shift);
        checkIn("{\"code\":\"" + desk.code(shift, asha) + "\"}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value(containsString("opens on")));
        desk.setTime(TODAY.plusDays(1), 9, 0);
        checkIn("{\"code\":\"" + desk.code(shift, asha) + "\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Asha"))
                .andExpect(jsonPath("$.list.checkedIn").value(1));
    }

    @Test
    void publicDrivePageShowsCountsButNoNamesOrCodes() throws Exception {
        signups.join(asha, shift);

        web.perform(get("/drives/{id}", drive)).andExpect(status().isOk())
                .andExpect(content().string(containsString("1 of 2 places taken")))
                .andExpect(content().string(not(containsString("Asha"))))
                .andExpect(content().string(not(containsString(desk.code(shift, asha)))));
    }

    @Test
    void typedTextIsEscaped() throws Exception {
        web.perform(get("/check").param("code", "\"><script>alert(1)</script>"))
                .andExpect(content().string(not(containsString("<script>alert"))))
                .andExpect(header().string("Content-Security-Policy", containsString("default-src 'self'")));
    }

    @Test
    void badFormComesBackWithWhatWasTypedAndFriendlyMessages() throws Exception {
        web.perform(post("/desk/drives/new").with(csrf()).with(as(Role.COORDINATOR))
                        .param("version", "0").param("title", "").param("kind", "NOPE")
                        .param("place", "City park").param("summary", "Bring gloves.")
                        .param("shifts[0].task", "Weeding").param("shifts[0].day", "soon")
                        .param("shifts[0].from", "09:00").param("shifts[0].to", "11:00")
                        .param("shifts[0].capacity", "many"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Give the drive a name.")))
                .andExpect(content().string(containsString("Pick a kind of drive.")))
                .andExpect(content().string(containsString("Pick a date.")))
                .andExpect(content().string(containsString("Enter a whole number.")))
                .andExpect(content().string(containsString("value=\"Weeding\"")))
                .andExpect(content().string(containsString("value=\"City park\"")));
    }

    @Test
    void signInChecksTheHashAndSendsEachRoleToItsPage() throws Exception {
        accounts.save(new Account("Leela", "leela@example.com", passwords.encode("right one"), Role.COORDINATOR));
        accounts.save(new Account("Nila", "nila@example.com", passwords.encode("right one"), Role.VOLUNTEER));

        web.perform(signIn("leela@example.com", "wrong one")).andExpect(unauthenticated())
                .andExpect(redirectedUrl("/login?error"));
        web.perform(signIn("Leela@Example.com", "right one")).andExpect(authenticated()).andExpect(redirectedUrl("/desk"));
        web.perform(signIn("nila@example.com", "right one")).andExpect(redirectedUrl("/"));
        web.perform(post("/login").with(csrf()).param("email", "nila@example.com").param("password", "right one")
                .param("drive", drive.toString())).andExpect(redirectedUrl("/drives/" + drive));
        web.perform(post("/login").with(csrf()).param("email", "nila@example.com").param("password", "right one")
                .param("drive", "//evil.example")).andExpect(redirectedUrl("/"));
    }

    private RequestPostProcessor as(Role role) {
        return user(new SignedIn(asha, "Asha", "asha@example.com", "not-a-hash", role));
    }

    private static RequestBuilder signIn(String email, String password) {
        return formLogin().userParameter("email").user(email).password(password);
    }

    private ResultActions checkIn(String body) throws Exception {
        return web.perform(post("/api/drives/{id}/check-ins", drive).with(csrf()).with(as(Role.COORDINATOR))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }
}
