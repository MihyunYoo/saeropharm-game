package com.saeropharm.game.common;

import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.token.TokenService;
import java.util.Map;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 로컬 시연 전용(local 프로필). 가짜 "사이트" 페이지(/demo/host.html)와,
 * 사이트 서버 역할을 대신하는 실행 토큰 발급 주소(/demo/launch)를 제공한다. 운영에는 올라가지 않는다.
 */
@Configuration
@Profile("local")
public class LocalDemoConfig implements WebMvcConfigurer {

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/demo/**").addResourceLocations("classpath:/demo/");
    }

    @RestController
    @Profile("local")
    static class DemoLaunchController {
        private final MemberService members;
        private final TokenService tokens;

        DemoLaunchController(MemberService members, TokenService tokens) {
            this.members = members;
            this.tokens = tokens;
        }

        @PostMapping("/demo/launch")
        Map<String, Object> launch(@RequestParam(defaultValue = "demo-pharmacy-1") String userKey) {
            members.upsert("saeropharm", userKey, "새로*약국", false);
            return Map.of("token", tokens.issueLaunch("saeropharm", userKey, "claw"));
        }
    }
}
