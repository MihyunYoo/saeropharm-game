package com.saeropharm.game.draw;

import static org.assertj.core.api.Assertions.assertThat;

import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.support.TestBoards;
import com.saeropharm.game.support.TestSites;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

/** 커밋된 데이터로 두 스레드가 동시에 뽑는 경우. 트랜잭션 롤백을 쓰지 않으므로 직접 정리한다. */
@SpringBootTest
@ActiveProfiles("test")
class DrawConcurrencyTest {

    static final String SITE = "site-concurrency";

    @Autowired
    DrawService draws;

    @Autowired
    MemberService members;

    @Autowired
    ChanceService chances;

    @Autowired
    JdbcTemplate jdbc;

    @AfterEach
    void cleanUp() {
        jdbc.update("delete from draw_log where member_id in (select id from member where site_id=?)", SITE);
        jdbc.update("delete from member_cell where member_id in (select id from member where site_id=?)", SITE);
        jdbc.update("delete from pity_counter where member_id in (select id from member where site_id=?)", SITE);
        jdbc.update("delete from daily_chance where member_id in (select id from member where site_id=?)", SITE);
        jdbc.update("delete from reward_event where site_id=?", SITE);
        jdbc.update("delete from ranking_score where site_id=?", SITE);
        jdbc.update("delete from board_cell where board_id in (select id from board where site_id=?)", SITE);
        jdbc.update("delete from board where site_id=?", SITE);
        jdbc.update("delete from member where site_id=?", SITE);
        jdbc.update("delete from site_setting where site_id=?", SITE);
        jdbc.update("delete from site where id=?", SITE);
    }

    @Test
    void concurrentDraws_withOneChance_onlyOneSucceeds() throws Exception {
        TestSites.insertSite(jdbc, SITE, "sk_concurrency_key_000000000000000000000000", null, true);
        TestBoards.openSite(jdbc, SITE);
        TestBoards.insertStandardBoard(jdbc, SITE, "main", 1);
        Member m = members.upsert(SITE, "u-race", "약국", false);
        chances.grantAttendanceIfFirst(m.id(), SITE);

        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        List<Future<String>> results = new ArrayList<>();
        for (String req : List.of("race-req-0001", "race-req-0002")) {
            Callable<String> task = () -> {
                start.await();
                try {
                    draws.draw(m.id(), req);
                    return "OK";
                } catch (ApiException e) {
                    return e.code();
                }
            };
            results.add(pool.submit(task));
        }
        start.countDown();
        List<String> outcomes = new ArrayList<>();
        for (Future<String> f : results) {
            outcomes.add(f.get());
        }
        pool.shutdown();
        assertThat(outcomes).containsExactlyInAnyOrder("OK", "NO_CHANCE");
    }
}
