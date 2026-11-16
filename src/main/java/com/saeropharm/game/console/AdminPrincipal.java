package com.saeropharm.game.console;

import java.util.Collection;
import java.util.List;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

/** 콘솔 관리자. siteId가 없으면 전체 관리자(ROLE_SUPER), 있으면 해당 사이트만(ROLE_SITE). */
public record AdminPrincipal(String username, String passwordHash, String siteId, boolean active)
        implements UserDetails {

    public boolean isSuper() {
        return siteId == null;
    }

    public boolean canAccess(String targetSiteId) {
        return isSuper() || siteId.equals(targetSiteId);
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority(isSuper() ? "ROLE_SUPER" : "ROLE_SITE"));
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return username;
    }

    @Override
    public boolean isEnabled() {
        return active;
    }
}
