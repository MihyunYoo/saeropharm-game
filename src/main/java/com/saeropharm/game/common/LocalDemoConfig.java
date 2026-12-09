package com.saeropharm.game.common;

import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.settings.SettingsService;
import com.saeropharm.game.token.TokenService;
import java.sql.Date;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 로컬 시연 전용(local 프로필). 가짜 "사이트" 페이지(/demo/host.html)와,
 * 사이트 서버 역할을 대신하는 실행 토큰 발급 주소(/demo/launch)를 제공한다. 운영에는 올라가지 않는다.
 */
@Configuration
@Profile("local")
public class LocalDemoConfig implements WebMvcConfigurer {

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/demo/**").addResourceLocations("classpath:/demo/");
    }

    /** 로컬 시연: 주소만 입력해도(휴대폰 등) 시연 페이지로 보낸다 */
    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        registry.addRedirectViewController("/", "/demo/host.html");
    }

    @RestController
    @Profile("local")
    static class DemoLaunchController {
        private final MemberService members;
        private final TokenService tokens;
        private final ChanceService chances;
        private final com.saeropharm.game.score.ScorePlayService scoreGames;

        private final boolean share;

        DemoLaunchController(MemberService members, TokenService tokens, ChanceService chances,
                             com.saeropharm.game.score.ScorePlayService scoreGames,
                             @org.springframework.beans.factory.annotation.Value("${game.share:false}") boolean share) {
            this.share = share;
            this.members = members;
            this.tokens = tokens;
            this.chances = chances;
            this.scoreGames = scoreGames;
        }

        /** 외부 공유 모드인가(그러면 시연 페이지가 조작판을 숨기고 방문자마다 손님 키를 쓴다) */
        @org.springframework.web.bind.annotation.GetMapping("/demo/mode")
        Map<String, Object> mode() {
            return Map.of("share", share);
        }

        /** 시연 쇼핑몰 게임 버튼 배지: 사이트 서버가 GET /v1/users/{userKey} 로 받는 값과 같은 모양(뽑기 기회 + 오늘 참여) */
        @org.springframework.web.bind.annotation.GetMapping("/demo/summary")
        Map<String, Object> summary(@RequestParam(defaultValue = "demo-pharmacy-1") String userKey) {
            var m = members.upsert("saeropharm", userKey, "새로*약국", false);
            return Map.of("remaining", chances.remaining(m.id()), "plays", scoreGames.todaySummary(m.id(), "saeropharm"));
        }

        @PostMapping("/demo/launch")
        Map<String, Object> launch(@RequestParam(defaultValue = "demo-pharmacy-1") String userKey) {
            members.upsert("saeropharm", userKey, "새로*약국", false);
            return Map.of("token", tokens.issueLaunch("saeropharm", userKey, "claw"));
        }
    }

    /** 시연 조작판: 기회 충전, 빠른 진행 모드, 회원 기록 초기화. */
    @RestController
    @Profile("local")
    static class DemoControlController {
        private static final String SITE = "saeropharm";
        private static final List<String> MEMBER_TABLES = List.of(
                "member_cell", "pity_counter", "daily_chance", "draw_log", "reward_event", "site_event",
                "ranking_score", "game_play");

        private final JdbcTemplate jdbc;
        private final ChanceService chances;
        private final SettingsService settings;
        private final MemberService members;
        @org.springframework.beans.factory.annotation.Autowired
        private com.saeropharm.game.ranking.RankingService ranking;
        private final org.springframework.beans.factory.ObjectProvider<
                com.saeropharm.game.score.MonthlyRankingCloser> closerProvider;

        DemoControlController(JdbcTemplate jdbc, ChanceService chances, SettingsService settings,
                              MemberService members,
                              org.springframework.beans.factory.ObjectProvider<
                                      com.saeropharm.game.score.MonthlyRankingCloser> closerProvider) {
            this.closerProvider = closerProvider;
            this.jdbc = jdbc;
            this.chances = chances;
            this.settings = settings;
            this.members = members;
        }

        private long memberId(String userKey) {
            return members.upsert(SITE, userKey, "새로*약국", false).id();
        }

        /** 시연용 충전: 오늘 뽑기 기회를 amount만큼 더하고, 친구 잡기·알약 합치기 하루 판수를 넉넉히(20판) 연다. */
        @PostMapping("/demo/chances")
        @Transactional
        Map<String, Object> addChances(@RequestParam(defaultValue = "demo-pharmacy-1") String userKey,
                                       @RequestParam(defaultValue = "10") int amount) {
            long id = memberId(userKey);
            Date day = Date.valueOf(chances.today());
            int updated = jdbc.update("UPDATE daily_chance SET amount = amount + ? "
                    + "WHERE member_id = ? AND play_date = ? AND reason = 'DEMO'", amount, id, day);
            if (updated == 0) {
                jdbc.update("INSERT INTO daily_chance (member_id, play_date, reason, amount) VALUES (?, ?, 'DEMO', ?)",
                        id, day, amount);
            }
            settings.update(SITE, "game.catch.dailyPlays", "20", "demo");
            settings.update(SITE, "game.merge.dailyPlays", "20", "demo");
            settings.update(SITE, "game.run.dailyPlays", "20", "demo");
            settings.update(SITE, "game.bake.dailyPlays", "20", "demo");
            settings.update(SITE, "game.smash.dailyPlays", "20", "demo");
            settings.update(SITE, "game.basket.dailyPlays", "20", "demo");
            return Map.of("remaining", chances.remaining(id), "dailyPlays", 20);
        }

        /** 빠른 모드: 뽑을 때마다 새 칸이 채워져 몇 번 만에 빙고·판 완성을 볼 수 있다. */
        @PostMapping("/demo/fast")
        Map<String, Object> fast(@RequestParam boolean on) {
            settings.update(SITE, "pacing.newCellProbStart", on ? "1.0" : "0.30", "demo");
            settings.update(SITE, "pacing.newCellProbEnd", on ? "1.0" : "0.05", "demo");
            return Map.of("fast", on);
        }

        /** 이번 달 친구 잡기 랭킹을 바로 확정해 1~3위 리워드 이벤트를 만든다(원래는 매월 1일 자동). */
        @PostMapping("/demo/close-month")
        Map<String, Object> closeMonth() {
            var closer = closerProvider.getObject();
            String month = java.time.YearMonth.now(java.time.ZoneId.of("Asia/Seoul")).toString();
            return Map.of("month", month, "created", closer.close(SITE, month));
        }

        /** 시연용 샘플 랭킹: 가상의 약국 6곳의 친구 잡기·알약 합치기·도감 기록을 이번 주·이번 달·전체에 넣는다. */
        @PostMapping("/demo/sample-ranking")
        Map<String, Object> sampleRanking() {
            String[][] pharmacies = {
                {"demo-sample-1", "행복*약국"}, {"demo-sample-2", "우리**약국"}, {"demo-sample-3", "새봄*약국"},
                {"demo-sample-4", "온누리**약국"}, {"demo-sample-5", "푸른*약국"}, {"demo-sample-6", "건강한**약국"},
            };
            int[] catchScores = {520, 470, 430, 360, 300, 240};
            int[] mergeScores = {640, 410, 380, 290, 220, 150};
            int[] collection = {14, 11, 9, 8, 6, 4};
            for (int i = 0; i < pharmacies.length; i++) {
                long id = members.upsert(SITE, pharmacies[i][0], pharmacies[i][1], false).id();
                ranking.record(SITE, id, com.saeropharm.game.ranking.RankingService.CATCH, catchScores[i]);
                ranking.record(SITE, id, com.saeropharm.game.ranking.RankingService.MERGE, mergeScores[i]);
                ranking.record(SITE, id, com.saeropharm.game.ranking.RankingService.COLLECTION, collection[i]);
            }
            return Map.of("added", pharmacies.length);
        }

        /** 이 회원의 게임 기록을 모두 지운다(출석 기회는 다음 게임 실행 때 다시 생긴다). */
        @PostMapping("/demo/reset")
        @Transactional
        Map<String, Object> reset(@RequestParam(defaultValue = "demo-pharmacy-1") String userKey) {
            long id = memberId(userKey);
            for (String table : MEMBER_TABLES) {
                jdbc.update("DELETE FROM " + table + " WHERE member_id = ?", id);
            }
            return Map.of("reset", true);
        }
    }
}
