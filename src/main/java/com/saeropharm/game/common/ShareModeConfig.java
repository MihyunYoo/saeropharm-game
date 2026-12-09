package com.saeropharm.game.common;

import com.saeropharm.game.settings.SettingsService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * 외부 공유 모드(share 프로필, local과 함께). 터널로 바깥 사람에게 게임만 보여 줄 때 쓴다.
 * <ul>
 *   <li>관리 콘솔, 사이트 API(/v1), actuator, 시연 조작판(기록 지우기·충전 등)은 없는 주소처럼 404.</li>
 *   <li>시연 실행·배지는 방문자마다 무작위 손님 키(guest-xxxxxxxxxxxx)만 받는다. 손님은 최대 {@value #MAX_GUESTS}명.</li>
 *   <li>접속 주소(IP)별로 1분에 요청 {@value #PER_MIN}번, 게임 실행 {@value #LAUNCH_PER_MIN}번까지만 받는다.</li>
 * </ul>
 */
@Configuration
@Profile("share")
public class ShareModeConfig {

    static final int MAX_GUESTS = 300;
    static final int PER_MIN = 600;
    static final int LAUNCH_PER_MIN = 20;
    static final Pattern GUEST_KEY = Pattern.compile("guest-[a-z0-9]{12}");
    private static final List<String> BLOCKED_PREFIXES = List.of(
            "/console", "/v1", "/actuator", "/h2-console");
    private static final Set<String> BLOCKED_DEMO = Set.of(
            "/demo/chances", "/demo/fast", "/demo/reset", "/demo/sample-ranking", "/demo/close-month");
    private static final Set<String> GUEST_PATHS = Set.of("/demo/launch", "/demo/summary");

    @Bean
    FilterRegistrationBean<ShareGuardFilter> shareGuardFilter() {
        var bean = new FilterRegistrationBean<>(new ShareGuardFilter(System::currentTimeMillis));
        bean.setOrder(Ordered.HIGHEST_PRECEDENCE);
        bean.addUrlPatterns("/*");
        return bean;
    }

    /** 바깥 손님이 충전 버튼 없이도 여러 판 해 볼 수 있게, 게임마다 하루 20판으로 연다. */
    @Bean
    ApplicationRunner shareDailyPlays(SettingsService settings) {
        return args -> {
            for (String game : List.of("catch", "merge", "run", "bake", "smash", "basket")) {
                settings.update("saeropharm", "game." + game + ".dailyPlays", "20", "share");
            }
        };
    }

    interface Clock {
        long millis();
    }

    static final class ShareGuardFilter extends OncePerRequestFilter {
        private final Clock clock;
        private final Set<String> guests = ConcurrentHashMap.newKeySet();
        private final Map<String, int[]> hits = new ConcurrentHashMap<>();
        private volatile long window;

        ShareGuardFilter(Clock clock) {
            this.clock = clock;
        }

        @Override
        protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                throws ServletException, IOException {
            // 서블릿 경로는 이미 디코딩·정리된 값이다(%2e, //, ; 같은 우회 표기 방지). 대소문자도 무시한다.
            String path = (req.getServletPath() + (req.getPathInfo() == null ? "" : req.getPathInfo()))
                    .toLowerCase(Locale.ROOT);
            if (isBlocked(path)) {
                res.sendError(HttpServletResponse.SC_NOT_FOUND);
                return;
            }
            String ip = clientIp(req);
            boolean launch = path.equals("/demo/launch");
            if (!allow(ip, launch)) {
                res.sendError(429);
                return;
            }
            if (GUEST_PATHS.contains(path)) {
                String key = req.getParameter("userKey");
                if (key == null || !GUEST_KEY.matcher(key).matches()) {
                    res.sendError(HttpServletResponse.SC_BAD_REQUEST);
                    return;
                }
                if (!guests.contains(key) && (guests.size() >= MAX_GUESTS || !guests.add(key))) {
                    res.sendError(429);
                    return;
                }
            }
            chain.doFilter(req, res);
        }

        static boolean isBlocked(String path) {
            if (BLOCKED_DEMO.contains(path)) return true;
            for (String p : BLOCKED_PREFIXES) {
                if (path.equals(p) || path.startsWith(p + "/")) return true;
            }
            return false;
        }

        /** 서버는 127.0.0.1에만 열려 있어 요청은 모두 터널을 거친다. 실제 방문자 주소는 Cloudflare가 붙여 준다. */
        private static String clientIp(HttpServletRequest req) {
            String cf = req.getHeader("CF-Connecting-IP");
            return cf != null && !cf.isBlank() ? cf.trim() : req.getRemoteAddr();
        }

        /** 1분 단위 고정 창 카운터. [0]=전체 요청, [1]=게임 실행 */
        private boolean allow(String ip, boolean launch) {
            long now = clock.millis() / 60_000;
            if (now != window) {
                synchronized (this) {
                    if (now != window) {
                        hits.clear();
                        window = now;
                    }
                }
            }
            int[] c = hits.computeIfAbsent(ip, k -> new int[2]);
            synchronized (c) {
                if (c[0] >= PER_MIN || (launch && c[1] >= LAUNCH_PER_MIN)) return false;
                c[0]++;
                if (launch) c[1]++;
                return true;
            }
        }
    }
}
