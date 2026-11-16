package com.saeropharm.game.play;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.support.MutableClock;
import com.saeropharm.game.support.PlayFlow;
import com.saeropharm.game.support.TestClockConfig;
import com.saeropharm.game.support.TestSites;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@Import(TestClockConfig.class)
class PlayMeControllerTest {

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
        jdbc.update("insert into board(id, site_id, code, name, sort_order, active) values (901, ?, 'b1', '판1', 1, true)",
                TestSites.SITE);
    }

    @Test
    void me_afterSession_hasOneChance_andGuide() throws Exception {
        String play = PlayFlow.playToken(mvc, TestSites.KEY, "u-me");
        mvc.perform(get("/api/play/me").header("Authorization", "Bearer " + play))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("테스트약국"))
                .andExpect(jsonPath("$.remaining").value(1))
                .andExpect(jsonPath("$.open").value(false))
                .andExpect(jsonPath("$.boards[0].code").value("b1"))
                .andExpect(jsonPath("$.boards[0].owned").value(0))
                .andExpect(jsonPath("$.guide.rates.common").value(75))
                .andExpect(jsonPath("$.guide.noCarryOver").value(true));
    }
}
