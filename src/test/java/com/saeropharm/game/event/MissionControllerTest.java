package com.saeropharm.game.event;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@Import(TestClockConfig.class)
class MissionControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    String play;
    long creativeId;
    long otherSiteCreativeId;

    @BeforeEach
    void setUp() throws Exception {
        clock.set("2026-11-11T10:00:00+09:00");
        TestSites.insertDefaultSites(jdbc);
        creativeId = insertCreative(TestSites.SITE);
        otherSiteCreativeId = insertCreative(TestSites.OTHER_SITE);
        play = PlayFlow.playToken(mvc, TestSites.KEY, "u-browse");
    }

    private long insertCreative(String site) {
        jdbc.update("insert into ad_creative(site_id, slot, title, image_url, link_url, category, start_at, end_at, "
                + "priority, active) values (?, 'RESULT_CARD', '상품', '/i.png', 'https://shop/p/7', 'OTC', "
                + "timestamp '2026-01-01 00:00:00', timestamp '2026-12-31 00:00:00', 1, true)", site);
        return jdbc.queryForObject("select max(id) from ad_creative where site_id=?", Long.class, site);
    }

    private ResultActions browse(long id) throws Exception {
        return mvc.perform(post("/api/play/mission/browse").header("Authorization", "Bearer " + play)
                .contentType(MediaType.APPLICATION_JSON).content("{\"creativeId\":" + id + "}"));
    }

    @Test
    void browse_grantsOncePerDay_countsClick() throws Exception {
        browse(creativeId).andExpect(status().isOk())
                .andExpect(jsonPath("$.granted").value(true))
                .andExpect(jsonPath("$.remaining").value(2))
                .andExpect(jsonPath("$.linkUrl").value("https://shop/p/7"));
        browse(creativeId).andExpect(jsonPath("$.granted").value(false))
                .andExpect(jsonPath("$.remaining").value(2));
        assertThat(jdbc.queryForObject("select clicks from ad_stat where creative_id=?", Integer.class, creativeId))
                .isEqualTo(2);
    }

    @Test
    void browse_otherSitesCreative_404() throws Exception {
        browse(otherSiteCreativeId).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CREATIVE_NOT_FOUND"));
    }
}
