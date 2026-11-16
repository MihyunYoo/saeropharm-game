package com.saeropharm.game.ranking;

import static org.assertj.core.api.Assertions.assertThat;

import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.support.MutableClock;
import com.saeropharm.game.support.TestClockConfig;
import com.saeropharm.game.support.TestSites;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
@Import(TestClockConfig.class)
class RankingServiceTest {

    @Autowired
    RankingService ranking;

    @Autowired
    MemberService members;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    Member a;
    Member b;

    @BeforeEach
    void setUp() {
        clock.set("2026-11-11T10:00:00+09:00");
        TestSites.insertDefaultSites(jdbc);
        a = members.upsert(TestSites.SITE, "u-a", "가약국", false);
        b = members.upsert(TestSites.SITE, "u-b", "나약국", false);
    }

    @Test
    void record_keepsMax_andUpdatesAchievedAt() {
        ranking.record(TestSites.SITE, a.id(), "COLLECTION", 5);
        clock.set("2026-11-11T11:00:00+09:00");
        ranking.record(TestSites.SITE, a.id(), "COLLECTION", 3);
        RankRow row = ranking.top(TestSites.SITE, "COLLECTION", "ALL", 10).get(0);
        assertThat(row.score()).isEqualTo(5);
        assertThat(row.achievedAt()).isEqualTo(java.time.OffsetDateTime.parse("2026-11-11T10:00:00+09:00").toInstant());

        ranking.record(TestSites.SITE, a.id(), "COLLECTION", 7);
        RankRow updated = ranking.top(TestSites.SITE, "COLLECTION", "ALL", 10).get(0);
        assertThat(updated.score()).isEqualTo(7);
        assertThat(updated.achievedAt()).isEqualTo(java.time.OffsetDateTime.parse("2026-11-11T11:00:00+09:00").toInstant());
    }

    @Test
    void top_tieBreaksByEarlierAchieved() {
        ranking.record(TestSites.SITE, b.id(), "COLLECTION", 4);
        clock.set("2026-11-11T12:00:00+09:00");
        ranking.record(TestSites.SITE, a.id(), "COLLECTION", 4);
        List<RankRow> top = ranking.top(TestSites.SITE, "COLLECTION", "ALL", 10);
        assertThat(top).extracting(RankRow::userKey).containsExactly("u-b", "u-a");
        assertThat(top).extracting(RankRow::rank).containsExactly(1, 2);
        assertThat(ranking.myRank(TestSites.SITE, "COLLECTION", "ALL", a.id())).get()
                .extracting(RankRow::rank).isEqualTo(2);
    }

    @Test
    void top_excludesRankExcluded() {
        Member staff = members.upsert(TestSites.SITE, "u-staff", "영업", true);
        ranking.record(TestSites.SITE, staff.id(), "COLLECTION", 9);
        ranking.record(TestSites.SITE, a.id(), "COLLECTION", 1);
        assertThat(ranking.top(TestSites.SITE, "COLLECTION", "ALL", 10)).extracting(RankRow::userKey)
                .containsExactly("u-a");
        assertThat(ranking.myRank(TestSites.SITE, "COLLECTION", "ALL", staff.id())).isEmpty();
    }

    @Test
    void record_writesAllAndMonthKeys() {
        ranking.record(TestSites.SITE, a.id(), "COLLECTION", 2);
        assertThat(ranking.top(TestSites.SITE, "COLLECTION", "2026-11", 10)).hasSize(1);
        assertThat(ranking.top(TestSites.SITE, "COLLECTION", "2026-10", 10)).isEmpty();
        assertThat(ranking.top(TestSites.SITE, "COLLECTION", "ALL", 10)).hasSize(1);
    }
}
