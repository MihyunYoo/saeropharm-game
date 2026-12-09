package com.saeropharm.game.score;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.saeropharm.game.support.MutableClock;
import com.saeropharm.game.support.PlayFlow;
import com.saeropharm.game.support.TestBoards;
import com.saeropharm.game.support.TestClockConfig;
import com.saeropharm.game.support.TestSites;
import java.time.Duration;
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
class ScoreGameFlowTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    @Autowired
    MonthlyRankingCloser closer;

    @Autowired
    com.saeropharm.game.settings.SettingsService settings;

    String play;

    @BeforeEach
    void setUp() throws Exception {
        clock.set("2026-11-18T10:00:00+09:00");
        TestSites.insertDefaultSites(jdbc);
        TestBoards.openSite(jdbc, TestSites.SITE);
        TestBoards.insertStandardBoard(jdbc, TestSites.SITE, "main", 1);
        play = PlayFlow.playToken(mvc, TestSites.KEY, "u-score");
    }

    private JsonNode start(String game) throws Exception {
        String body = mvc.perform(post("/api/play/games/" + game + "/start").header("Authorization", "Bearer " + play))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JSON.readTree(body);
    }

    private ResultActions finish(String game, long playId, String json) throws Exception {
        return mvc.perform(post("/api/play/games/" + game + "/plays/" + playId + "/finish")
                .header("Authorization", "Bearer " + play).contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private long playCatch(int hits, int special) throws Exception {
        long id = start("catch").get("playId").asLong();
        jdbc.update("update game_play set specials = ? where id = ?", special > 0 ? "5000:1" : null, id);
        clock.advance(Duration.ofSeconds(31));
        int score = ScoreRules.catchScore(hits, special, 0);
        finish("catch", id, "{\"score\":" + score + ",\"hits\":" + hits + ",\"specialHits\":" + special
                + ",\"sleepyHits\":0}").andExpect(status().isOk()).andExpect(jsonPath("$.valid").value(true));
        return id;
    }

    @Test
    void catch_validPlay_recordsWeeklyAndMonthlyRanking() throws Exception {
        long id = start("catch").get("playId").asLong();
        clock.advance(Duration.ofSeconds(31));
        finish("catch", id, "{\"score\":120,\"hits\":12,\"specialHits\":0,\"sleepyHits\":0}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true))
                .andExpect(jsonPath("$.score").value(120))
                .andExpect(jsonPath("$.weekBest").value(120))
                .andExpect(jsonPath("$.weekRank").value(1))
                .andExpect(jsonPath("$.monthRank").value(1))
                .andExpect(jsonPath("$.playsLeft").value(2));
        mvc.perform(get("/v1/rankings?metric=CATCH&period=2026-W47").header("Authorization",
                        TestSites.bearer(TestSites.KEY)))
                .andExpect(jsonPath("$.items[0].userKey").value("u-score"))
                .andExpect(jsonPath("$.items[0].score").value(120));
        mvc.perform(get("/api/play/rankings?metric=CATCH&period=WEEK").header("Authorization", "Bearer " + play))
                .andExpect(jsonPath("$.period").value("2026-W47"))
                .andExpect(jsonPath("$.me.score").value(120));
    }

    @Test
    void catch_tooFast_isInvalid_andNotRanked() throws Exception {
        long id = start("catch").get("playId").asLong();
        clock.advance(Duration.ofSeconds(5));
        finish("catch", id, "{\"score\":120,\"hits\":12,\"specialHits\":0,\"sleepyHits\":0}")
                .andExpect(jsonPath("$.valid").value(false))
                .andExpect(jsonPath("$.weekRank").doesNotExist());
        assertThat(jdbc.queryForObject("select invalid_reason from game_play where id = ?", String.class, id))
                .isEqualTo("TOO_FAST");
    }

    @Test
    void finishTwice_conflict() throws Exception {
        long id = playCatch(5, 0);
        finish("catch", id, "{\"score\":50,\"hits\":5,\"specialHits\":0,\"sleepyHits\":0}")
                .andExpect(status().isConflict());
    }

    @Test
    void dailyPlays_limit_andAbandonedPlaysDoNotCount() throws Exception {
        start("catch"); // 그만둔 판
        start("catch"); // 앞의 판은 ABANDONED가 된다
        for (int i = 0; i < 3; i++) {
            playCatch(3, 0);
        }
        mvc.perform(post("/api/play/games/catch/start").header("Authorization", "Bearer " + play))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("NO_PLAYS"));
        assertThat(jdbc.queryForObject("select count(*) from game_play where status = 'ABANDONED'", Integer.class))
                .isEqualTo(2);
    }

    @Test
    void restarts_areCapped() throws Exception {
        for (int i = 0; i < 3 + ScorePlayService.EXTRA_STARTS; i++) {
            start("catch");
        }
        mvc.perform(post("/api/play/games/catch/start").header("Authorization", "Bearer " + play))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("TOO_MANY_RESTARTS"));
    }

    @Test
    void special_firstOfDay_grantsOneDrawChance() throws Exception {
        int before = JSON.readTree(mvc.perform(get("/api/play/me").header("Authorization", "Bearer " + play))
                .andReturn().getResponse().getContentAsString()).get("remaining").asInt();
        long first = start("catch").get("playId").asLong();
        jdbc.update("update game_play set specials = '5000:1' where id = ?", first);
        clock.advance(Duration.ofSeconds(31));
        finish("catch", first, "{\"score\":60,\"hits\":1,\"specialHits\":1,\"sleepyHits\":0}")
                .andExpect(jsonPath("$.specialChanceGranted").value(true))
                .andExpect(jsonPath("$.remainingDraws").value(before + 1));
        long second = start("catch").get("playId").asLong();
        jdbc.update("update game_play set specials = '5000:1' where id = ?", second);
        clock.advance(Duration.ofSeconds(31));
        finish("catch", second, "{\"score\":60,\"hits\":1,\"specialHits\":1,\"sleepyHits\":0}")
                .andExpect(jsonPath("$.specialChanceGranted").value(false));
    }

    @Test
    void lastPlayOfDay_withoutSpecialYet_guaranteesSpecial() throws Exception {
        playCatch(3, 0);
        playCatch(3, 0);
        JsonNode last = start("catch");
        assertThat(last.get("specials").size()).isGreaterThanOrEqualTo(1);
    }

    @Test
    void merge_validPlay_rankedSeparately() throws Exception {
        long id = start("merge").get("playId").asLong();
        clock.advance(Duration.ofSeconds(60));
        finish("merge", id, "{\"score\":80,\"drops\":30,\"merges\":12,\"maxTier\":5}")
                .andExpect(jsonPath("$.valid").value(true))
                .andExpect(jsonPath("$.monthBest").value(80));
        mvc.perform(get("/api/play/rankings?metric=MERGE&period=MONTH").header("Authorization", "Bearer " + play))
                .andExpect(jsonPath("$.items[0].score").value(80));
        mvc.perform(get("/api/play/rankings?metric=CATCH&period=MONTH").header("Authorization", "Bearer " + play))
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void me_listsPlaysLeftPerGame() throws Exception {
        playCatch(2, 0);
        mvc.perform(get("/api/play/me").header("Authorization", "Bearer " + play))
                .andExpect(jsonPath("$.games.catch.playsLeft").value(2))
                .andExpect(jsonPath("$.games.merge.playsLeft").value(3));
    }

    @Test
    void playRankings_includeMonthlyPrizeLabels_onlyForActiveRules() throws Exception {
        jdbc.update("insert into reward_rule (site_id, reward_code, label, active) values (?,?,?,TRUE)",
                TestSites.SITE, "RANK_MONTHLY_1", "1위 · 5,000P");
        jdbc.update("insert into reward_rule (site_id, reward_code, label, active) values (?,?,?,FALSE)",
                TestSites.SITE, "RANK_MONTHLY_2", "2위 · 3,000P");
        mvc.perform(get("/api/play/rankings?metric=CATCH&period=MONTH").header("Authorization", "Bearer " + play))
                .andExpect(jsonPath("$.prizes.length()").value(1))
                .andExpect(jsonPath("$.prizes[0]").value("1위 · 5,000P"));
        mvc.perform(get("/api/play/rankings?metric=MERGE&period=MONTH").header("Authorization", "Bearer " + play))
                .andExpect(jsonPath("$.prizes.length()").value(0));
    }

    @Test
    void unknownGame_404() throws Exception {
        mvc.perform(post("/api/play/games/tetris/start").header("Authorization", "Bearer " + play))
                .andExpect(status().isNotFound());
    }

    @Test
    void monthClose_createsTop3Rewards_once_andSkipsExcluded() throws Exception {
        jdbc.update("insert into reward_rule (site_id, reward_code, label, active) values (?,?,?,TRUE)",
                TestSites.SITE, "RANK_MONTHLY_1", "5,000P");
        jdbc.update("insert into reward_rule (site_id, reward_code, label, active) values (?,?,?,TRUE)",
                TestSites.SITE, "RANK_MONTHLY_2", "3,000P");
        playCatch(20, 0); // u-score 200
        String other = PlayFlow.playToken(mvc, TestSites.KEY, "u-staff");
        jdbc.update("update member set rank_excluded = TRUE where user_key = 'u-staff'");
        String saved = play;
        play = other;
        playCatch(30, 0); // 직원 300점: 랭킹·보상 제외
        play = saved;

        var created = closer.close(TestSites.SITE, "2026-11");
        assertThat(created).hasSize(1);
        assertThat(created.get(0).code()).isEqualTo("RANK_MONTHLY_1");
        assertThat(closer.close(TestSites.SITE, "2026-11")).hasSize(1); // 같은 이벤트를 다시 돌려줄 뿐 새로 만들지 않음
        assertThat(jdbc.queryForObject("select count(*) from reward_event where reward_code like 'RANK_MONTHLY_%'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void run_isDisabledByDefault_andCanBeEnabledPerSite() throws Exception {
        mvc.perform(post("/api/play/games/run/start").header("Authorization", "Bearer " + play))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("GAME_DISABLED"));
        mvc.perform(get("/api/play/me").header("Authorization", "Bearer " + play))
                .andExpect(jsonPath("$.games.run.enabled").value(false))
                .andExpect(jsonPath("$.games.catch.enabled").value(true))
                .andExpect(jsonPath("$.clawEnabled").value(true));

        settings.update(TestSites.SITE, "game.run.enabled", "true", "test");
        long id = start("run").get("playId").asLong();
        clock.advance(Duration.ofSeconds(80));
        int score = ScoreRules.runScore(35, 4, 2);
        finish("run", id, "{\"score\":" + score + ",\"coins\":35,\"stomps\":4,\"timeMs\":76000,\"clears\":2,\"timers\":1,\"pouches\":1}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true))
                .andExpect(jsonPath("$.score").value(score));
        mvc.perform(get("/api/play/rankings?metric=RUN&period=WEEK").header("Authorization", "Bearer " + play))
                .andExpect(jsonPath("$.me.score").value(score));
    }

    @Test
    void disabledGame_blocksStart_andClawDisabled_blocksOffer() throws Exception {
        settings.update(TestSites.SITE, "game.catch.enabled", "false", "test");
        mvc.perform(post("/api/play/games/catch/start").header("Authorization", "Bearer " + play))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("GAME_DISABLED"));
        settings.update(TestSites.SITE, "game.claw.enabled", "false", "test");
        mvc.perform(post("/api/play/draw/offer").header("Authorization", "Bearer " + play))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("GAME_DISABLED"));
    }

    @Test
    void bake_isDisabledByDefault_andScoresWhenEnabled() throws Exception {
        mvc.perform(post("/api/play/games/bake/start").header("Authorization", "Bearer " + play))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("GAME_DISABLED"));

        settings.update(TestSites.SITE, "game.bake.enabled", "true", "test");
        var started = start("bake");
        org.assertj.core.api.Assertions.assertThat(started.get("durationMs").asInt()).isEqualTo(ScoreRules.BAKE_START_MS);
        long id = started.get("playId").asLong();
        clock.advance(Duration.ofSeconds(126));
        int score = ScoreRules.bakeScore(8, 5, 1, 3);
        finish("bake", id, "{\"score\":" + score + ",\"perfect\":8,\"good\":5,\"burnt\":1,\"orders\":3,\"raw\":1,\"clocks\":1}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true))
                .andExpect(jsonPath("$.score").value(score));
        mvc.perform(get("/api/play/rankings?metric=BAKE&period=WEEK").header("Authorization", "Bearer " + play))
                .andExpect(jsonPath("$.me.score").value(score));
    }

    @Test
    void smash_isDisabledByDefault_andScoresWhenEnabled() throws Exception {
        mvc.perform(post("/api/play/games/smash/start").header("Authorization", "Bearer " + play))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("GAME_DISABLED"));
        settings.update(TestSites.SITE, "game.smash.enabled", "true", "test");
        long id = start("smash").get("playId").asLong();
        clock.advance(Duration.ofSeconds(45));
        int score = ScoreRules.smashScore(30, 12, 3, 5);
        finish("smash", id, "{\"score\":" + score + ",\"perfect\":30,\"good\":12,\"gold\":3,\"vitamins\":5}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true))
                .andExpect(jsonPath("$.score").value(score));
        mvc.perform(get("/api/play/rankings?metric=SMASH&period=WEEK").header("Authorization", "Bearer " + play))
                .andExpect(jsonPath("$.me.score").value(score));
    }

    @Test
    void basket_isDisabledByDefault_andScoresWhenEnabled() throws Exception {
        mvc.perform(post("/api/play/games/basket/start").header("Authorization", "Bearer " + play))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("GAME_DISABLED"));
        settings.update(TestSites.SITE, "game.basket.enabled", "true", "test");
        long id = start("basket").get("playId").asLong();
        clock.advance(Duration.ofSeconds(50));
        int score = ScoreRules.basketScore(40, 5);
        finish("basket", id, "{\"score\":" + score + ",\"pills\":40,\"golds\":5,\"hearts\":2}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true))
                .andExpect(jsonPath("$.score").value(score));
        mvc.perform(get("/api/play/rankings?metric=BASKET&period=WEEK").header("Authorization", "Bearer " + play))
                .andExpect(jsonPath("$.me.score").value(score));
    }
}
