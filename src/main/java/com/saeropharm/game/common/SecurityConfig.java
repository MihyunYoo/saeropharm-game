package com.saeropharm.game.common;

import com.saeropharm.game.console.AdminUserDetailsService;
import com.saeropharm.game.play.PlayAuthFilter;
import com.saeropharm.game.site.SiteAuthFilter;
import com.saeropharm.game.token.TokenService;
import com.saeropharm.game.site.SiteMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;

@Configuration
public class SecurityConfig {

    /** 사이트 서버용 API: 사이트 API 키. */
    @Bean
    @Order(1)
    SecurityFilterChain siteApiChain(HttpSecurity http, SiteMapper siteMapper) throws Exception {
        http.securityMatcher("/v1/**")
                .csrf(c -> c.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .addFilterBefore(new SiteAuthFilter(siteMapper), AuthorizationFilter.class)
                .authorizeHttpRequests(a -> a.anyRequest().permitAll());
        return http.build();
    }

    /** 게임 화면용 API: 플레이 토큰(Bearer). 다른 도메인 iframe에서도 동작하도록 쿠키를 쓰지 않는다. */
    @Bean
    @Order(2)
    SecurityFilterChain playApiChain(HttpSecurity http, TokenService tokens, SiteMapper siteMapper) throws Exception {
        http.securityMatcher("/api/play/**")
                .csrf(c -> c.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .addFilterBefore(new PlayAuthFilter(tokens, siteMapper), AuthorizationFilter.class)
                .authorizeHttpRequests(a -> a.anyRequest().permitAll());
        return http.build();
    }

    /** 운영자 콘솔: 폼 로그인, 세션, CSRF. */
    @Bean
    @Order(3)
    SecurityFilterChain consoleChain(HttpSecurity http, AdminUserDetailsService users) throws Exception {
        http.securityMatcher("/console/**")
                .userDetailsService(users)
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/console/login", "/console/assets/**").permitAll()
                        .anyRequest().authenticated())
                .formLogin(f -> f.loginPage("/console/login").loginProcessingUrl("/console/login")
                        .defaultSuccessUrl("/console/sites", true).failureUrl("/console/login?error").permitAll())
                .logout(l -> l.logoutUrl("/console/logout").logoutSuccessUrl("/console/login?logout"));
        return http.build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    /** 공개 정적 리소스 등 나머지. */
    @Bean
    @Order(100)
    SecurityFilterChain publicChain(HttpSecurity http) throws Exception {
        http.csrf(c -> c.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(h -> h.frameOptions(f -> f.disable()))
                .authorizeHttpRequests(a -> a.anyRequest().permitAll());
        return http.build();
    }
}
