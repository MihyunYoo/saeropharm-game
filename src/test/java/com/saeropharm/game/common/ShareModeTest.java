package com.saeropharm.game.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:sharetest;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles({"local", "share"})
class ShareModeTest {

    static final String GUEST = "guest-abc123def456";

    @Autowired
    MockMvc mvc;

    @Value("${game.jwt.secret}")
    String jwtSecret;

    @Value("${server.address}")
    String address;

    @Test
    void 관리콘솔_사이트API_actuator는_없는주소처럼_막힌다() throws Exception {
        for (String path : new String[] {"/console/login", "/console/sites", "/CONSOLE/login",
                "/v1/rankings?metric=CATCH", "/actuator/health", "/h2-console"}) {
            mvc.perform(get(path)).andExpect(status().isNotFound());
        }
        mvc.perform(post("/console/login").param("username", "admin").param("password", "admin1234"))
                .andExpect(status().isNotFound());
    }

    @Test
    void 시연조작판은_막힌다() throws Exception {
        for (String path : new String[] {"/demo/chances", "/demo/fast?on=true", "/demo/reset",
                "/demo/sample-ranking", "/demo/close-month"}) {
            mvc.perform(post(path)).andExpect(status().isNotFound());
        }
    }

    @Test
    void 게임실행은_손님키만_받는다() throws Exception {
        mvc.perform(get("/demo/mode")).andExpect(jsonPath("$.share").value(true));
        mvc.perform(post("/demo/launch")).andExpect(status().isBadRequest());
        mvc.perform(post("/demo/launch?userKey=demo-pharmacy-1")).andExpect(status().isBadRequest());
        mvc.perform(post("/demo/launch?userKey=guest-x")).andExpect(status().isBadRequest());
        mvc.perform(post("/demo/launch?userKey=" + GUEST)).andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isString());
        mvc.perform(get("/demo/summary?userKey=" + GUEST)).andExpect(status().isOk())
                .andExpect(jsonPath("$.plays.games.basket.playsLeft").value(20));
    }

    @Test
    void 게임화면은_열린다() throws Exception {
        mvc.perform(get("/play/")).andExpect(status().isOk());
        mvc.perform(get("/demo/host.html")).andExpect(status().isOk());
    }

    @Test
    void 비밀값은_저장소의_로컬값이_아니고_이맥에서만_받는다() {
        assertThat(jwtSecret).doesNotContain("local-dev-secret").hasSizeGreaterThanOrEqualTo(32);
        assertThat(address).isEqualTo("127.0.0.1");
    }

    @Test
    void 같은주소의_게임실행은_1분에_20번까지_다음1분엔_다시() throws Exception {
        long[] now = {0};
        var filter = new ShareModeConfig.ShareGuardFilter(() -> now[0]);
        java.util.function.IntSupplier launch = () -> {
            var req = new org.springframework.mock.web.MockHttpServletRequest("POST", "/demo/launch");
            req.setServletPath("/demo/launch");
            req.setParameter("userKey", GUEST);
            req.addHeader("CF-Connecting-IP", "203.0.113.9");
            var res = new org.springframework.mock.web.MockHttpServletResponse();
            try {
                filter.doFilter(req, res, new org.springframework.mock.web.MockFilterChain());
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
            return res.getStatus();
        };
        for (int i = 0; i < ShareModeConfig.LAUNCH_PER_MIN; i++) {
            assertThat(launch.getAsInt()).isEqualTo(200);
        }
        assertThat(launch.getAsInt()).isEqualTo(429);
        now[0] = 60_000;
        assertThat(launch.getAsInt()).isEqualTo(200);
    }
}
