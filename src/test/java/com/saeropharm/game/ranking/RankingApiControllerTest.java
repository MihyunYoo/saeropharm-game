package com.saeropharm.game.ranking;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.support.MutableClock;
import com.saeropharm.game.support.PlayFlow;
import com.saeropharm.game.support.TestBoards;
import com.saeropharm.game.support.TestClockConfig;
import com.saeropharm.game.support.TestSites;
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
class RankingApiControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    String play;

    @BeforeEach
    void setUp() throws Exception {
        clock.set("2026-11-11T10:00:00+09:00");
        TestSites.insertDefaultSites(jdbc);
        TestBoards.openSite(jdbc, TestSites.SITE);
        TestBoards.insertStandardBoard(jdbc, TestSites.SITE, "main", 1);
        play = PlayFlow.playToken(mvc, TestSites.KEY, "u-rank");
        // 뽑기 1회 → 새 칸 1개 → COLLECTION 점수 1 기록
        mvc.perform(post("/api/play/draw").header("Authorization", "Bearer " + play)
                .contentType(MediaType.APPLICATION_JSON).content("{\"requestId\":\"req-rank-0001\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void siteApi_returnsRanking_fromDraws() throws Exception {
        mvc.perform(get("/v1/rankings?metric=COLLECTION&period=2026-11")
                        .header("Authorization", TestSites.bearer(TestSites.KEY)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.metric").value("COLLECTION"))
                .andExpect(jsonPath("$.items[0].userKey").value("u-rank"))
                .andExpect(jsonPath("$.items[0].score").value(1))
                .andExpect(jsonPath("$.items[0].rank").value(1));
    }

    @Test
    void siteApi_scopedToSite() throws Exception {
        mvc.perform(get("/v1/rankings?metric=COLLECTION&period=ALL")
                        .header("Authorization", TestSites.bearer(TestSites.OTHER_KEY)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void siteApi_invalidPeriod_400() throws Exception {
        mvc.perform(get("/v1/rankings?metric=COLLECTION&period=2026-13")
                        .header("Authorization", TestSites.bearer(TestSites.KEY)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/v1/rankings?metric=NOPE&period=ALL")
                        .header("Authorization", TestSites.bearer(TestSites.KEY)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void playApi_hidesUserKey_showsMe() throws Exception {
        mvc.perform(get("/api/play/rankings?metric=COLLECTION&period=ALL").header("Authorization", "Bearer " + play))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].displayName").value("테스트약국"))
                .andExpect(jsonPath("$.items[0].userKey").doesNotExist())
                .andExpect(jsonPath("$.me.rank").value(1));
    }
}
