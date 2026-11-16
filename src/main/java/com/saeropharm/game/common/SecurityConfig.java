package com.saeropharm.game.common;

import com.saeropharm.game.play.PlayAuthFilter;
import com.saeropharm.game.site.SiteAuthFilter;
import com.saeropharm.game.token.TokenService;
import com.saeropharm.game.site.SiteMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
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
    SecurityFilterChain playApiChain(HttpSecurity http, TokenService tokens) throws Exception {
        http.securityMatcher("/api/play/**")
                .csrf(c -> c.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .addFilterBefore(new PlayAuthFilter(tokens), AuthorizationFilter.class)
                .authorizeHttpRequests(a -> a.anyRequest().permitAll());
        return http.build();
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
