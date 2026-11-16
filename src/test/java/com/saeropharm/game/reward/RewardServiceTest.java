package com.saeropharm.game.reward;

import static org.assertj.core.api.Assertions.assertThat;

import com.saeropharm.game.draw.Rarity;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.support.TestSites;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class RewardServiceTest {

    @Autowired
    RewardService rewards;

    @Autowired
    MemberService members;

    @Autowired
    JdbcTemplate jdbc;

    Member member;

    @BeforeEach
    void setUp() {
        TestSites.insertDefaultSites(jdbc);
        member = members.upsert(TestSites.SITE, "u-reward", "약국", false);
    }

    private void rule(String code, String label, boolean active) {
        jdbc.update("insert into reward_rule(site_id, reward_code, label, active) values (?,?,?,?)",
                TestSites.SITE, code, label, active);
    }

    private int events() {
        return jdbc.queryForObject("select count(*) from reward_event where site_id=?", Integer.class,
                TestSites.SITE);
    }

    @Test
    void onDraw_noActiveRule_noEvent() {
        rule("CLAW_COMMON", "마일리지", false);
        List<RewardDto> r = rewards.onDraw(member.id(), TestSites.SITE, 1L, Rarity.COMMON, 10L, List.of(), false);
        assertThat(r).isEmpty();
        assertThat(events()).isZero();
    }

    @Test
    void onDraw_clawRarity_createsEventWithLabel() {
        rule("CLAW_RARE", "마일리지 50P", true);
        List<RewardDto> r = rewards.onDraw(member.id(), TestSites.SITE, 2L, Rarity.RARE, 10L, List.of(), false);
        assertThat(r).extracting(RewardDto::code).containsExactly("CLAW_RARE");
        assertThat(r.get(0).label()).isEqualTo("마일리지 50P");
        assertThat(r.get(0).status()).isEqualTo("PENDING");
    }

    @Test
    void onDraw_bingo_createsOnePerLine_andBoardComplete() {
        rule("BINGO_LINE", "반품무료배송쿠폰 1장", true);
        rule("BOARD_COMPLETE", "반품무료배송쿠폰 1장", true);
        List<RewardDto> r = rewards.onDraw(member.id(), TestSites.SITE, 3L, Rarity.LEGEND, 10L, List.of(1, 4, 6, 7),
                true);
        assertThat(r).extracting(RewardDto::code)
                .containsExactly("BINGO_LINE", "BINGO_LINE", "BINGO_LINE", "BINGO_LINE", "BOARD_COMPLETE");
    }

    @Test
    void onDraw_sameDrawTwice_noDuplicateEvent() {
        rule("CLAW_COMMON", "마일리지", true);
        rule("BINGO_LINE", "쿠폰", true);
        rewards.onDraw(member.id(), TestSites.SITE, 4L, Rarity.COMMON, 10L, List.of(0), false);
        List<RewardDto> again = rewards.onDraw(member.id(), TestSites.SITE, 4L, Rarity.COMMON, 10L, List.of(0), false);
        assertThat(again).hasSize(2);
        assertThat(events()).isEqualTo(2);
    }
}
