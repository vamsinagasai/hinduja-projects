package sevadesk.account;

import java.util.Collection;
import java.util.List;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

/** The person behind the current session. */
public record SignedIn(Long id, String name, String email, String passwordHash, Role role) implements UserDetails {

    static SignedIn from(Account account) {
        return new SignedIn(account.getId(), account.getName(), account.getEmail(),
                account.getPasswordHash(), account.getRole());
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role));
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public String toString() {
        return "SignedIn[id=" + id + ", role=" + role + "]";
    }
}
