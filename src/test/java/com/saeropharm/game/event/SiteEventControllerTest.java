package com.saeropharm.game.event;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.support.MutableClock;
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
class SiteEventControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MemberService members;

    @Autowired
    ChanceService chances;

    @Autowired
    MutableClock clock;

    Member member;

    @BeforeEach
    void setUp() {
        clock.set("2026-11-11T10:00:00+09:00");
        TestSites.insertDefaultSites(jdbc);
        member = members.upsert(TestSites.SITE, "u-order", "약국", false);
    }

    private ResultActions event(String userKey, String ref) throws Exception {
        return mvc.perform(post("/v1/events").header("Authorization", TestSites.bearer(TestSites.KEY))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"userKey\":\"" + userKey + "\",\"code\":\"ORDER_COMPLETED\",\"ref\":\"" + ref + "\"}"));
    }

    private void enableOrderEvent() {
        jdbc.update("insert into site_setting(site_id, setting_key, setting_value) "
                + "values (?, 'event.orderCompleted.enabled', 'true')", TestSites.SITE);
    }

    @Test
    void order_disabled_recordsOnly() throws Exception {
        event("u-order", "ORD-1").andExpect(status().isOk()).andExpect(jsonPath("$.granted").value(false));
        assertThat(jdbc.queryForObject("select count(*) from site_event where site_id=?", Integer.class,
                TestSites.SITE)).isEqualTo(1);
        assertThat(chances.remaining(member.id())).isZero();
    }

    @Test
    void order_enabled_grantsOncePerDay() throws Exception {
        enableOrderEvent();
        event("u-order", "ORD-1").andExpect(jsonPath("$.granted").value(true));
        event("u-order", "ORD-2").andExpect(jsonPath("$.granted").value(false));
        assertThat(chances.remaining(member.id())).isEqualTo(1);
    }

    @Test
    void order_sameRefTwice_noSecondGrant() throws Exception {
        enableOrderEvent();
        event("u-order", "ORD-9").andExpect(jsonPath("$.granted").value(true));
        clock.set("2026-11-12T10:00:00+09:00");
        event("u-order", "ORD-9").andExpect(status().isOk()).andExpect(jsonPath("$.granted").value(false));
    }

    @Test
    void unknownUser_404() throws Exception {
        event("nobody", "ORD-1").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("MEMBER_NOT_FOUND"));
    }
}
