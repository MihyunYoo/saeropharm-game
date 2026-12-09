package com.saeropharm.game.launch;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.support.MutableClock;
import com.saeropharm.game.support.TestBoards;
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
class UserSummaryControllerTest {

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

    @BeforeEach
    void setUp() {
        clock.set("2026-11-11T10:00:00+09:00");
        TestSites.insertDefaultSites(jdbc);
        TestBoards.openSite(jdbc, TestSites.SITE);
        long board = TestBoards.insertStandardBoard(jdbc, TestSites.SITE, "main", 1);
        Member m = members.upsert(TestSites.SITE, "u-sum", "약국", false);
        chances.grantAttendanceIfFirst(m.id(), TestSites.SITE);
        TestBoards.own(jdbc, m.id(), board, 0, 1, 2);
    }

    @Test
    void summary_returnsRemainingAndActiveBoard() throws Exception {
        mvc.perform(get("/v1/users/u-sum").header("Authorization", TestSites.bearer(TestSites.KEY)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userKey").value("u-sum"))
                .andExpect(jsonPath("$.remaining").value(1))
                .andExpect(jsonPath("$.open").value(true))
                .andExpect(jsonPath("$.activeBoard.owned").value(3))
                .andExpect(jsonPath("$.activeBoard.bingoLines[0]").value(0))
                // 오늘 참여 요약(버튼 배지용)
                .andExpect(jsonPath("$.plays.playedToday").value(0))
                .andExpect(jsonPath("$.plays.playsLeft").isNumber())
                .andExpect(jsonPath("$.plays.games").isMap());
    }

    @Test
    void summary_unknownUser_404() throws Exception {
        mvc.perform(get("/v1/users/nobody").header("Authorization", TestSites.bearer(TestSites.KEY)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("MEMBER_NOT_FOUND"));
    }

    @Test
    void summary_otherSitesUser_404() throws Exception {
        mvc.perform(get("/v1/users/u-sum").header("Authorization", TestSites.bearer(TestSites.OTHER_KEY)))
                .andExpect(status().isNotFound());
    }
}
