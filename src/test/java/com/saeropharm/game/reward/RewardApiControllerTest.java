package com.saeropharm.game.reward;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.draw.Rarity;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.support.MutableClock;
import com.saeropharm.game.support.PlayFlow;
import com.saeropharm.game.support.TestClockConfig;
import com.saeropharm.game.support.TestSites;
import java.util.List;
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
class RewardApiControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    RewardService rewards;

    @Autowired
    MemberService members;

    @Autowired
    MutableClock clock;

    long eventId;
    long otherSiteEventId;

    @BeforeEach
    void setUp() {
        clock.set("2026-11-11T10:00:00+09:00");
        TestSites.insertDefaultSites(jdbc);
        for (String site : List.of(TestSites.SITE, TestSites.OTHER_SITE)) {
            jdbc.update("insert into reward_rule(site_id, reward_code, label, active) values (?, 'CLAW_RARE', '마일리지', true)",
                    site);
        }
        Member a = members.upsert(TestSites.SITE, "u-a", "약국A", false);
        Member b = members.upsert(TestSites.OTHER_SITE, "u-b", "약국B", false);
        eventId = rewards.onDraw(a.id(), TestSites.SITE, 11L, Rarity.RARE, 1L, List.of(), false).get(0).id();
        otherSiteEventId = rewards.onDraw(b.id(), TestSites.OTHER_SITE, 12L, Rarity.RARE, 1L, List.of(), false)
                .get(0).id();
    }

    private ResultActions ack(long id, String body) throws Exception {
        return mvc.perform(post("/v1/rewards/" + id + "/ack").header("Authorization", TestSites.bearer(TestSites.KEY))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @Test
    void list_onlyOwnSitePending() throws Exception {
        mvc.perform(get("/v1/rewards?status=PENDING").header("Authorization", TestSites.bearer(TestSites.KEY)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(eventId))
                .andExpect(jsonPath("$.items[0].code").value("CLAW_RARE"))
                .andExpect(jsonPath("$.items[0].userKey").value("u-a"))
                .andExpect(jsonPath("$.nextAfterId").value(eventId));
    }

    @Test
    void ack_paid_thenNotPending_andIdempotent() throws Exception {
        ack(eventId, "{\"status\":\"PAID\"}").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PAID"));
        ack(eventId, "{\"status\":\"PAID\"}").andExpect(status().isOk());
        mvc.perform(get("/v1/rewards?status=PENDING").header("Authorization", TestSites.bearer(TestSites.KEY)))
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void ack_conflict_409() throws Exception {
        ack(eventId, "{\"status\":\"PAID\"}").andExpect(status().isOk());
        ack(eventId, "{\"status\":\"REJECTED\",\"reason\":\"한도 초과\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REWARD_ALREADY_ACKED"));
    }

    @Test
    void ack_otherSite_404() throws Exception {
        ack(otherSiteEventId, "{\"status\":\"PAID\"}")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("REWARD_NOT_FOUND"));
    }

    @Test
    void ack_invalidStatus_400() throws Exception {
        ack(eventId, "{\"status\":\"DONE\"}").andExpect(status().isBadRequest());
    }

    @Test
    void playRewards_showsMyRewardsWithStatus() throws Exception {
        String play = PlayFlow.playToken(mvc, TestSites.KEY, "u-a");
        ack(eventId, "{\"status\":\"PAID\"}");
        mvc.perform(get("/api/play/rewards").header("Authorization", "Bearer " + play))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].label").value("마일리지"))
                .andExpect(jsonPath("$.items[0].status").value("PAID"));
    }
}
