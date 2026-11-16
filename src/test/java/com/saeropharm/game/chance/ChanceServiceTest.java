package com.saeropharm.game.chance;

import static org.assertj.core.api.Assertions.assertThat;

import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.support.MutableClock;
import com.saeropharm.game.support.TestClockConfig;
import com.saeropharm.game.support.TestSites;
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
class ChanceServiceTest {

    @Autowired
    ChanceService chances;

    @Autowired
    MemberService members;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    Member member;

    @BeforeEach
    void setUp() {
        clock.set("2026-11-11T10:00:00+09:00");
        TestSites.insertDefaultSites(jdbc);
        member = members.upsert(TestSites.SITE, "u-1", "약국", false);
    }

    @Test
    void attendance_onlyOncePerDay() {
        assertThat(chances.grantAttendanceIfFirst(member.id(), TestSites.SITE)).isTrue();
        assertThat(chances.grantAttendanceIfFirst(member.id(), TestSites.SITE)).isFalse();
        assertThat(chances.remaining(member.id())).isEqualTo(1);
    }

    @Test
    void midnight_boundary() {
        clock.set("2026-11-11T23:59:59+09:00");
        chances.grantAttendanceIfFirst(member.id(), TestSites.SITE);
        assertThat(chances.remaining(member.id())).isEqualTo(1);

        clock.set("2026-11-12T00:00:01+09:00");
        assertThat(chances.today()).hasToString("2026-11-12");
        assertThat(chances.remaining(member.id())).isZero();
        assertThat(chances.grantAttendanceIfFirst(member.id(), TestSites.SITE)).isTrue();
        assertThat(chances.remaining(member.id())).isEqualTo(1);
    }

    @Test
    void browse_and_attendance_addUp() {
        chances.grantAttendanceIfFirst(member.id(), TestSites.SITE);
        assertThat(chances.grant(member.id(), TestSites.SITE, "BROWSE", "creative:1")).isTrue();
        assertThat(chances.grant(member.id(), TestSites.SITE, "BROWSE", "creative:2")).isFalse();
        assertThat(chances.remaining(member.id())).isEqualTo(2);
    }

    @Test
    void draws_reduceRemaining() {
        chances.grantAttendanceIfFirst(member.id(), TestSites.SITE);
        jdbc.update("insert into draw_log(member_id, board_id, cell_id, rarity, is_new, play_date, request_id) "
                + "values (?, 1, 1, 'COMMON', true, ?, 'r-1')", member.id(), java.sql.Date.valueOf(chances.today()));
        assertThat(chances.remaining(member.id())).isZero();
    }
}
