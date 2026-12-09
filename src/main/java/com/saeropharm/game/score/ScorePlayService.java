package com.saeropharm.game.score;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.saeropharm.game.ad.AdCreative;
import com.saeropharm.game.ad.AdService;
import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.draw.DrawResult;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberMapper;
import com.saeropharm.game.ranking.RankRow;
import com.saeropharm.game.ranking.RankingService;
import com.saeropharm.game.settings.SettingsService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.random.RandomGenerator;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 점수형 게임(친구 잡기, 알약 합치기)의 판 시작·종료.
 * 판 시작 때 서버가 시드와 특별한 친구 등장 계획을 정하고, 종료 때 화면이 보낸 요약으로 점수를 다시 검증한다.
 * 도중에 그만둔 판은 판수에 넣지 않는다(스펙 15절). 다만 다시 시작으로 결과를 고르지 못하게 하루 시작 횟수에 상한을 둔다.
 */
@Service
public class ScorePlayService {

    public static final String STARTED = "STARTED";
    public static final String VALID = "VALID";
    public static final String INVALID = "INVALID";
    /** 하루 판수에 더해 허용하는 "그만두고 다시 시작" 횟수 */
    static final int EXTRA_STARTS = 3;

    public record Special(int atMs, int hole) {
    }

    public record StartResult(long playId, String game, long seed, int durationMs, List<Special> specials,
                              int playsLeft) {
    }

    public record FinishResult(long playId, String game, int score, boolean valid, Integer weekBest,
                               Integer weekRank, Integer monthBest, Integer monthRank, boolean specialChanceGranted,
                               int remainingDraws, int playsLeft, DrawResult.AdCardDto adCard) {
    }

    private final GamePlayMapper plays;
    private final MemberMapper members;
    private final SettingsService settings;
    private final ChanceService chances;
    private final RankingService ranking;
    private final AdService ads;
    private final RandomGenerator random;
    private final Clock clock;
    private final ObjectMapper json = new ObjectMapper();

    public ScorePlayService(GamePlayMapper plays, MemberMapper members, SettingsService settings,
                            ChanceService chances, RankingService ranking, AdService ads, RandomGenerator random,
                            Clock clock) {
        this.plays = plays;
        this.members = members;
        this.settings = settings;
        this.chances = chances;
        this.ranking = ranking;
        this.ads = ads;
        this.random = random;
        this.clock = clock;
    }

    /**
     * 오늘 참여 요약(사이트 게임 버튼 배지용): 켜진 게임만 모아 오늘 한 판 수·남은 판 수와 게임별 값.
     */
    public java.util.Map<String, Object> todaySummary(long memberId, String siteId) {
        LocalDate today = chances.today();
        int played = 0;
        int left = 0;
        java.util.Map<String, Object> games = new java.util.LinkedHashMap<>();
        for (ScoreGame g : ScoreGame.values()) {
            if (!settings.getBool(siteId, g.enabledKey())) {
                continue;
            }
            int daily = settings.getInt(siteId, g.dailyPlaysKey);
            int done = plays.countFinished(memberId, g.name(), today);
            int l = Math.max(0, daily - done);
            played += done;
            left += l;
            games.put(g.name().toLowerCase(java.util.Locale.ROOT), java.util.Map.of("played", done, "playsLeft", l));
        }
        java.util.Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("playedToday", played);
        body.put("playsLeft", left);
        body.put("games", games);
        return body;
    }

    public int playsLeft(long memberId, String siteId, ScoreGame game) {
        int daily = settings.getInt(siteId, game.dailyPlaysKey);
        return Math.max(0, daily - plays.countFinished(memberId, game.name(), chances.today()));
    }

    @Transactional
    public StartResult start(long memberId, ScoreGame game) {
        Member m = lock(memberId);
        if (!settings.get(m.siteId()).open() && !m.rankExcluded()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "SITE_CLOSED", "아직 오픈 전이에요.");
        }
        if (!settings.getBool(m.siteId(), game.enabledKey())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "GAME_DISABLED", "이 사이트에서는 쓰지 않는 게임이에요.");
        }
        LocalDate today = chances.today();
        int daily = settings.getInt(m.siteId(), game.dailyPlaysKey);
        int finished = plays.countFinished(memberId, game.name(), today);
        if (finished >= daily) {
            throw new ApiException(HttpStatus.CONFLICT, "NO_PLAYS", "오늘 판수를 다 썼어요.");
        }
        if (plays.countStarted(memberId, game.name(), today) >= daily + EXTRA_STARTS) {
            throw new ApiException(HttpStatus.CONFLICT, "TOO_MANY_RESTARTS", "오늘은 다시 시작할 수 없어요.");
        }
        plays.abandonOpen(memberId, game.name());

        List<Special> specials = game == ScoreGame.CATCH
                ? planSpecials(finished == daily - 1 && plays.countWithSpecials(memberId, game.name(), today) == 0)
                : List.of();
        GamePlayMapper.NewPlay row = new GamePlayMapper.NewPlay();
        row.siteId = m.siteId();
        row.memberId = memberId;
        row.game = game.name();
        row.playDate = today;
        row.seed = random.nextLong() & Long.MAX_VALUE;
        row.specials = encode(specials);
        row.startedAt = clock.instant();
        plays.insert(row);
        int duration = game == ScoreGame.CATCH ? ScoreRules.CATCH_DURATION_MS
                : game == ScoreGame.RUN ? ScoreRules.RUN_START_MS
                : game == ScoreGame.BAKE ? ScoreRules.BAKE_START_MS : 0;
        return new StartResult(row.id, game.name().toLowerCase(), row.seed, duration, specials, daily - finished);
    }

    /** 한 판에 0~2번. 오늘 마지막 판인데 아직 한 번도 안 나왔으면 최소 1번(하루 최소 1번 등장). */
    List<Special> planSpecials(boolean mustAppear) {
        int roll = random.nextInt(100);
        int count = roll < 40 ? 0 : roll < 85 ? 1 : 2;
        if (mustAppear && count == 0) {
            count = 1;
        }
        List<Special> list = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            // 2개면 앞·뒤 절반에 하나씩 두어 겹치지 않게 한다.
            int lo = count == 2 && i == 1 ? 16_000 : 4_000;
            int hi = count == 2 && i == 0 ? 14_000 : 26_000;
            list.add(new Special(lo + random.nextInt(hi - lo), random.nextInt(9)));
        }
        return list;
    }

    /**
     * 판 종료. v는 게임마다 순서가 정해진 요약 값:
     * CATCH(hits, specialHits, sleepyHits) / MERGE(drops, merges, maxTier)
     * / RUN(coins, stomps, timeMs, clears, timers, pouches) / BAKE(perfect, good, burnt, orders, raw, clocks)
     * / SMASH(perfect, good, gold, vitamins) / BASKET(pills, golds, hearts)
     */
    @Transactional
    public FinishResult finish(long memberId, ScoreGame game, long playId, int score, int... v) {
        int[] x = java.util.Arrays.copyOf(v, 6);
        int a = x[0];
        int b = x[1];
        int c = x[2];
        Member m = lock(memberId);
        GamePlay p = plays.findById(playId);
        if (p == null || p.memberId() != memberId || !p.game().equals(game.name())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "PLAY_NOT_FOUND", "판을 찾을 수 없습니다.");
        }
        if (!STARTED.equals(p.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "PLAY_CLOSED", "이미 끝났거나 그만둔 판입니다.");
        }
        Instant now = clock.instant();
        long elapsed = Duration.between(p.startedAt(), now).toMillis();
        String reason;
        String detail;
        if (game == ScoreGame.CATCH) {
            ScoreRules.CatchSummary s = new ScoreRules.CatchSummary(score, a, b, c);
            reason = ScoreRules.checkCatch(s, elapsed, decode(p.specials()).size());
            detail = toJson(s);
        } else if (game == ScoreGame.SMASH) {
            ScoreRules.SmashSummary s = new ScoreRules.SmashSummary(score, a, b, c, x[3]);
            reason = ScoreRules.checkSmash(s, elapsed);
            detail = toJson(s);
        } else if (game == ScoreGame.BASKET) {
            ScoreRules.BasketSummary s = new ScoreRules.BasketSummary(score, a, b, c);
            reason = ScoreRules.checkBasket(s, elapsed);
            detail = toJson(s);
        } else if (game == ScoreGame.BAKE) {
            ScoreRules.BakeSummary s = new ScoreRules.BakeSummary(score, a, b, c, x[3], x[4], x[5]);
            reason = ScoreRules.checkBake(s, elapsed);
            detail = toJson(s);
        } else if (game == ScoreGame.RUN) {
            ScoreRules.RunSummary s = new ScoreRules.RunSummary(score, a, b, c, x[3], x[4], x[5]);
            reason = ScoreRules.checkRun(s, elapsed);
            detail = toJson(s);
        } else {
            ScoreRules.MergeSummary s = new ScoreRules.MergeSummary(score, a, b, c);
            reason = ScoreRules.checkMerge(s, elapsed);
            detail = toJson(s);
        }
        boolean valid = reason == null;
        int stored = Math.max(0, score);
        plays.finish(playId, valid ? VALID : INVALID, stored, detail, reason, now);

        boolean specialChance = false;
        if (valid) {
            ranking.record(m.siteId(), memberId, game.metric, stored);
            if (game == ScoreGame.CATCH && b > 0) {
                // 그날 첫 번째로 잡은 경우에만 뽑기 기회 +1 (같은 날 두 번째부터는 grant가 false)
                specialChance = chances.grant(memberId, m.siteId(), ChanceService.SPECIAL, "PLAY:" + playId);
            }
        }
        Optional<RankRow> week = ranking.myRank(m.siteId(), game.metric, RankingService.THIS_WEEK, memberId);
        Optional<RankRow> month = ranking.myRank(m.siteId(), game.metric, RankingService.THIS_MONTH, memberId);
        Optional<AdCreative> ad = ads.pickResultCard(m.siteId(), now);
        return new FinishResult(playId, game.name().toLowerCase(), stored, valid,
                week.map(RankRow::score).orElse(null), week.map(RankRow::rank).orElse(null),
                month.map(RankRow::score).orElse(null), month.map(RankRow::rank).orElse(null), specialChance,
                chances.remaining(memberId), playsLeft(memberId, m.siteId(), game),
                ad.map(ac -> new DrawResult.AdCardDto(ac.id(), ac.title(), ac.subtitle(), ac.imageUrl(), ac.linkUrl()))
                        .orElse(null));
    }

    private Member lock(long memberId) {
        Member m = members.lockById(memberId);
        if (m == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND", "사용자를 찾을 수 없습니다.");
        }
        return m;
    }

    static String encode(List<Special> specials) {
        if (specials.isEmpty()) {
            return null;
        }
        StringBuilder sb = new StringBuilder();
        for (Special s : specials) {
            if (!sb.isEmpty()) {
                sb.append(',');
            }
            sb.append(s.atMs()).append(':').append(s.hole());
        }
        return sb.toString();
    }

    static List<Special> decode(String text) {
        List<Special> list = new ArrayList<>();
        if (text == null || text.isBlank()) {
            return list;
        }
        for (String part : text.split(",")) {
            String[] kv = part.split(":");
            list.add(new Special(Integer.parseInt(kv[0]), Integer.parseInt(kv[1])));
        }
        return list;
    }

    private String toJson(Object o) {
        try {
            return json.writeValueAsString(o);
        } catch (JsonProcessingException e) {
            return null;
        }
    }
}
