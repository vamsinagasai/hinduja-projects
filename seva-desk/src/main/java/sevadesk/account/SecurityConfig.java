package sevadesk.account;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Locale;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandlerImpl;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.security.web.authentication.LoginUrlAuthenticationEntryPoint;
import org.springframework.security.web.authentication.SavedRequestAwareAuthenticationSuccessHandler;
import org.springframework.security.web.savedrequest.HttpSessionRequestCache;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

@Configuration
class SecurityConfig {

    private static final String CONTENT_POLICY = String.join("; ",
            "default-src 'self'",
            "style-src 'self' https://fonts.googleapis.com",
            "font-src https://fonts.gstatic.com",
            "object-src 'none'",
            "base-uri 'none'",
            "form-action 'self'",
            "frame-ancestors 'none'");

    /** Every path is listed here. One that is not listed is refused. */
    @Bean
    SecurityFilterChain security(HttpSecurity http, ObjectMapper json) throws Exception {
        RequestMatcher api = PathPatternRequestMatcher.withDefaults().matcher("/api/**");
        var loginPage = new LoginUrlAuthenticationEntryPoint("/login");
        AccessDeniedHandlerImpl refusedPage = new AccessDeniedHandlerImpl();

        return http
                .authorizeHttpRequests(paths -> paths
                        .requestMatchers("/brand/**", "/css/**", "/js/**", "/art/**", "/error").permitAll()
                        .requestMatchers("/login").permitAll()
                        .requestMatchers(HttpMethod.GET, "/", "/drives/{id}", "/check").permitAll()
                        .requestMatchers("/me", "/me/**").hasRole("VOLUNTEER")
                        .requestMatchers(HttpMethod.POST, "/shifts/{id}/join", "/shifts/{id}/leave").hasRole("VOLUNTEER")
                        .requestMatchers("/desk", "/desk/**", "/api/**").hasRole("COORDINATOR")
                        .anyRequest().denyAll())
                .formLogin(form -> form.loginPage("/login").usernameParameter("email").successHandler(goHome()))
                .requestCache(cache -> cache.requestCache(pagesOnly()))
                .logout(logout -> logout.logoutSuccessUrl("/"))
                .headers(headers -> headers.contentSecurityPolicy(policy -> policy.policyDirectives(CONTENT_POLICY)))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, error) -> {
                            if (api.matches(request)) {
                                problem(json, response, HttpStatus.UNAUTHORIZED, "Please sign in again.");
                            } else {
                                loginPage.commence(request, response, error);
                            }
                        })
                        .accessDeniedHandler((request, response, error) -> {
                            if (api.matches(request)) {
                                problem(json, response, HttpStatus.FORBIDDEN,
                                        "You cannot do this. If you were signed out, reload the page and sign in.");
                            } else {
                                refusedPage.handle(request, response, error);
                            }
                        }))
                .build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    UserDetailsService people(AccountRepository accounts) {
        return email -> accounts.findByEmail(email.strip().toLowerCase(Locale.ROOT))
                .map(SignedIn::from)
                .orElseThrow(() -> new UsernameNotFoundException("No account for this email"));
    }

    /** Remember only real pages to go back to after signing in, not the calls a page makes on its own. */
    private static HttpSessionRequestCache pagesOnly() {
        var cache = new HttpSessionRequestCache();
        var pages = PathPatternRequestMatcher.withDefaults();
        cache.setRequestMatcher(new OrRequestMatcher(
                pages.matcher(HttpMethod.GET, "/me/**"), pages.matcher(HttpMethod.GET, "/desk/**")));
        return cache;
    }

    /** Coordinators start at the desk. Volunteers go back to the drive they were reading, or to the list. */
    private static AuthenticationSuccessHandler goHome() {
        var toDesk = new SavedRequestAwareAuthenticationSuccessHandler();
        toDesk.setDefaultTargetUrl("/desk");
        var toDrives = new SavedRequestAwareAuthenticationSuccessHandler();
        return (request, response, signedIn) -> {
            Role role = ((SignedIn) signedIn.getPrincipal()).role();
            String next = driveToReturnTo(request);
            if (role == Role.VOLUNTEER && next != null) {
                response.sendRedirect(request.getContextPath() + next);
                return;
            }
            (role == Role.COORDINATOR ? toDesk : toDrives).onAuthenticationSuccess(request, response, signedIn);
        };
    }

    /** Only a drive number is accepted, so the login page can never send anyone to another site. */
    private static String driveToReturnTo(HttpServletRequest request) {
        String drive = request.getParameter("drive");
        return drive != null && drive.matches("\\d{1,18}") ? "/drives/" + drive : null;
    }

    private static void problem(ObjectMapper json, HttpServletResponse response, HttpStatus status, String detail)
            throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        json.writeValue(response.getWriter(), ProblemDetail.forStatusAndDetail(status, detail));
    }
}
