package com.saeropharm.game.play;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.support.MutableClock;
import com.saeropharm.game.support.PlayFlow;
import com.saeropharm.game.support.TestClockConfig;
import com.saeropharm.game.support.TestSites;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@Import(TestClockConfig.class)
class PlaySessionControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    @BeforeEach
    void setUp() {
        clock.set("2026-11-11T10:00:00+09:00");
        TestSites.insertDefaultSites(jdbc);
    }

    @Test
    void session_exchangesOnce() throws Exception {
        String launch = PlayFlow.launchToken(mvc, TestSites.KEY, "u-1");
        String body = "{\"launchToken\":\"" + launch + "\"}";
        mvc.perform(post("/api/play/session").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.playToken").isString())
                .andExpect(jsonPath("$.expiresIn").value(28800))
                .andExpect(jsonPath("$.game").value("claw"));
        mvc.perform(post("/api/play/session").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("TOKEN_REUSED"));
    }

    @Test
    void playApi_withoutBearer_401() throws Exception {
        mvc.perform(get("/api/play/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("PLAY_AUTH_REQUIRED"));
    }

    @Test
    void deactivatedSite_blocksExistingPlayToken_andLaunchExchange() throws Exception {
        String play = PlayFlow.playToken(mvc, TestSites.KEY, "u-3");
        String launch = PlayFlow.launchToken(mvc, TestSites.KEY, "u-4");
        jdbc.update("update site set active=false where id=?", TestSites.SITE);
        mvc.perform(get("/api/play/me").header("Authorization", "Bearer " + play))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SITE_INACTIVE"));
        mvc.perform(post("/api/play/session").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"launchToken\":\"" + launch + "\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SITE_INACTIVE"));
    }

    @Test
    void playApi_withExpiredPlayToken_401() throws Exception {
        String play = PlayFlow.playToken(mvc, TestSites.KEY, "u-2");
        clock.advance(Duration.ofHours(9));
        mvc.perform(get("/api/play/me").header("Authorization", "Bearer " + play))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("TOKEN_EXPIRED"));
    }
}
