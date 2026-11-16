package com.saeropharm.game.reward;

import static org.assertj.core.api.Assertions.assertThat;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.draw.Rarity;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.support.TestSites;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.RepeatedTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

/** PAID와 REJECTED가 동시에 회신되면 하나만 반영되고 다른 하나는 409여야 한다. 커밋된 데이터로 확인한다. */
@SpringBootTest
@ActiveProfiles("test")
class RewardAckRaceTest {

    static final String SITE = "site-ack-race";

    @Autowired
    RewardService rewards;

    @Autowired
    MemberService members;

    @Autowired
    JdbcTemplate jdbc;

    @AfterEach
    void cleanUp() {
        jdbc.update("delete from reward_event where site_id=?", SITE);
        jdbc.update("delete from reward_rule where site_id=?", SITE);
        jdbc.update("delete from member where site_id=?", SITE);
        jdbc.update("delete from site where id=?", SITE);
    }

    @RepeatedTest(5)
    void concurrentPaidAndRejected_oneWinsOtherConflicts() throws Exception {
        TestSites.insertSite(jdbc, SITE, "sk_ack_race_key_00000000000000000000000000", null, true);
        jdbc.update("insert into reward_rule(site_id, reward_code, label, active) values (?, 'CLAW_RARE', 'm', true)", SITE);
        Member m = members.upsert(SITE, "u-race", "약국", false);
        long id = rewards.onDraw(m.id(), SITE, System.nanoTime(), Rarity.RARE, 1L, List.of(), false).get(0).id();

        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        List<Future<String>> results = new ArrayList<>();
        for (String status : List.of("PAID", "REJECTED")) {
            results.add(pool.submit(() -> {
                start.await();
                try {
                    return "OK:" + rewards.ack(SITE, id, status, null).status();
                } catch (ApiException e) {
                    return e.code();
                }
            }));
        }
        start.countDown();
        List<String> outcomes = new ArrayList<>();
        for (Future<String> f : results) {
            outcomes.add(f.get());
        }
        pool.shutdown();
        assertThat(outcomes).filteredOn(o -> o.startsWith("OK:")).hasSize(1);
        assertThat(outcomes).contains("REWARD_ALREADY_ACKED");
        String finalStatus = jdbc.queryForObject("select status from reward_event where id=?", String.class, id);
        assertThat(outcomes).contains("OK:" + finalStatus);
    }
}
