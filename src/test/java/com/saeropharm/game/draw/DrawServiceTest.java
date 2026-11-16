package com.saeropharm.game.draw;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.support.MutableClock;
import com.saeropharm.game.support.TestBoards;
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
class DrawServiceTest {

    @Autowired
    DrawService draws;

    @Autowired
    MemberService members;

    @Autowired
    ChanceService chances;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    Member member;
    long boardId;

    @BeforeEach
    void setUp() {
        clock.set("2026-11-11T10:00:00+09:00");
        TestSites.insertDefaultSites(jdbc);
        TestBoards.openSite(jdbc, TestSites.SITE);
        boardId = TestBoards.insertStandardBoard(jdbc, TestSites.SITE, "main", 1);
        member = members.upsert(TestSites.SITE, "u-draw", "약국", false);
        chances.grantAttendanceIfFirst(member.id(), TestSites.SITE);
    }

    @Test
    void draw_consumesOneChance_andStoresCell() {
        DrawResult r = draws.draw(member.id(), "req-00000001");
        assertThat(r.remaining()).isZero();
        assertThat(r.isNew()).isTrue();
        assertThat(r.ownedCount()).isEqualTo(1);
        assertThat(r.boardId()).isEqualTo(boardId);
        assertThat(jdbc.queryForObject("select count(*) from member_cell where member_id=?", Integer.class,
                member.id())).isEqualTo(1);
    }

    @Test
    void sameRequestId_twice_returnsSameResult_consumesOnce() {
        DrawResult first = draws.draw(member.id(), "req-00000002");
        DrawResult again = draws.draw(member.id(), "req-00000002");
        assertThat(again.drawId()).isEqualTo(first.drawId());
        assertThat(again.cell().position()).isEqualTo(first.cell().position());
        assertThat(jdbc.queryForObject("select count(*) from draw_log where member_id=?", Integer.class,
                member.id())).isEqualTo(1);
    }

    @Test
    void noChance_409() {
        draws.draw(member.id(), "req-00000003");
        assertThatThrownBy(() -> draws.draw(member.id(), "req-00000004"))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("NO_CHANCE");
    }

    @Test
    void completingTopRow_reportsBingoLine0() {
        long smallBoard = TestBoards.insertBoard(jdbc, TestSites.SITE, "small", 0, new int[] {0, 1, 2});
        TestBoards.own(jdbc, member.id(), smallBoard, 0, 1);
        jdbc.update("update member set active_board_id=? where id=?", smallBoard, member.id());
        // 새 칸 보장을 걸어 남은 빈 칸(2번)이 반드시 나오게 한다.
        jdbc.update("insert into pity_counter(member_id, board_id, dup_streak, since_rare) values (?,?,10,0)",
                member.id(), smallBoard);
        DrawResult r = draws.draw(member.id(), "req-00000005");
        assertThat(r.cell().position()).isEqualTo(2);
        assertThat(r.newBingoLines()).containsExactly(0);
    }

    @Test
    void siteClosed_403_unlessRankExcluded() {
        jdbc.update("update site_setting set setting_value='false' where site_id=? and setting_key='site.open'",
                TestSites.SITE);
        assertThatThrownBy(() -> draws.draw(member.id(), "req-00000006"))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("SITE_CLOSED");

        Member tester = members.upsert(TestSites.SITE, "u-tester", "시연", true);
        chances.grantAttendanceIfFirst(tester.id(), TestSites.SITE);
        assertThat(draws.draw(tester.id(), "req-00000007").isNew()).isTrue();
    }

    @Test
    void rankExcludedMember_getsNoRewardEvents() {
        jdbc.update("insert into reward_rule(site_id, reward_code, label, active) values (?, 'CLAW_COMMON', 'm', true), "
                + "(?, 'CLAW_RARE', 'm', true), (?, 'CLAW_LEGEND', 'm', true)", TestSites.SITE, TestSites.SITE, TestSites.SITE);
        Member staff = members.upsert(TestSites.SITE, "u-staff", "영업", true);
        chances.grantAttendanceIfFirst(staff.id(), TestSites.SITE);
        DrawResult r = draws.draw(staff.id(), "req-00000009");
        assertThat(r.rewards()).isEmpty();
        assertThat(jdbc.queryForObject("select count(*) from reward_event where member_id=?", Integer.class,
                staff.id())).isZero();
    }

    @Test
    void resultIncludesActiveAdCard() {
        jdbc.update("insert into ad_creative(site_id, slot, title, image_url, link_url, category, start_at, end_at, "
                + "priority, active) values (?, 'RESULT_CARD', '오늘의 상품', '/img.png', 'https://shop/p/1', 'OTC', "
                + "timestamp '2026-01-01 00:00:00', timestamp '2026-12-31 00:00:00', 1, true)", TestSites.SITE);
        DrawResult r = draws.draw(member.id(), "req-00000008");
        assertThat(r.adCard()).isNotNull();
        assertThat(r.adCard().linkUrl()).isEqualTo("https://shop/p/1");
        assertThat(jdbc.queryForObject("select impressions from ad_stat", Integer.class)).isEqualTo(1);
    }
}
