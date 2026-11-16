package com.saeropharm.game.console;

import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class AdminUserDetailsService implements UserDetailsService {

    private final AdminUserMapper mapper;

    public AdminUserDetailsService(AdminUserMapper mapper) {
        this.mapper = mapper;
    }

    @Override
    public UserDetails loadUserByUsername(String username) {
        AdminPrincipal p = mapper.findByUsername(username);
        if (p == null) {
            throw new UsernameNotFoundException(username);
        }
        return p;
    }
}
