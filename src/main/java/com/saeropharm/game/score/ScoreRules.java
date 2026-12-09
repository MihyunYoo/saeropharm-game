package com.saeropharm.game.score;

import java.util.List;

/**
 * 점수 규칙과 서버 검증. 화면(frontend/src/play/catch, merge)의 같은 상수와 맞춰야 한다.
 * 서버는 화면이 보낸 판 요약으로 점수를 다시 계산하고, 물리적으로 불가능한 값이면 무효로 본다.
 */
public final class ScoreRules {

    private ScoreRules() {
    }

    // 친구 잡기
    public static final int CATCH_DURATION_MS = 30_000;
    public static final int CATCH_NORMAL = 10;
    public static final int CATCH_SPECIAL = 50;
    public static final int CATCH_SLEEPY_PENALTY = 5;
    /** 30초 동안 나올 수 있는 친구 수의 상한(가장 빠른 등장 간격 기준) */
    public static final int CATCH_MAX_HITS = 80;
    public static final int CATCH_SPECIAL_VISIBLE_MS = 600;

    // 알약 합치기: 합쳐서 만들어진 단계별 점수(인덱스 = 새로 만들어진 단계). 마지막 단계 둘이 만나면 MERGE_TOP_BONUS.
    public static final List<Integer> MERGE_POINTS = List.of(0, 2, 5, 9, 14, 22, 32, 45, 62, 85);
    public static final int MERGE_TOP_TIER = MERGE_POINTS.size() - 1;
    public static final int MERGE_TOP_BONUS = 150;
    /** 1초에 떨어뜨릴 수 있는 알약 수 상한(낙하 대기시간 0.5초 기준 + 여유) */
    public static final int MERGE_MAX_DROPS_PER_SEC = 3;

    // 새로빵 굽기: 화면 frontend/src/play/bake/bakeEngine.ts 와 같은 값
    public static final int BAKE_START_MS = 120_000;
    /** 시계 아이템 하나에 늘어나는 시간 / 탄 빵·덜 익은 빵 하나에 줄어드는 시간 */
    public static final int BAKE_CLOCK_BONUS_MS = 10_000;
    public static final int BAKE_MISS_PENALTY_MS = 3_000;
    /** 시계는 아무리 빨라도 이 간격보다 자주 나오지 않는다 */
    public static final int BAKE_CLOCK_MIN_GAP_MS = 12_000;
    public static final int BAKE_PERFECT = 30;
    public static final int BAKE_GOOD = 15;
    public static final int BAKE_BURNT_PENALTY = 10;
    public static final int BAKE_ORDER_BONUS = 50;
    /** 1초에 꺼낼 수 있는 빵 수 상한(틀 6개, 한 면 최소 1.5초 기준 + 여유) */
    public static final int BAKE_MAX_BREADS_PER_SEC = 2;

    public record BakeSummary(int score, int perfect, int good, int burnt, int orders, int raw, int clocks) {
    }

    public static int bakeScore(int perfect, int good, int burnt, int orders) {
        return Math.max(0, perfect * BAKE_PERFECT + good * BAKE_GOOD + orders * BAKE_ORDER_BONUS
                - burnt * BAKE_BURNT_PENALTY);
    }

    /** 한 판의 실제 길이: 기본 120초 + 시계 × 10초 − (탄·덜 익은 빵) × 3초 */
    public static long bakePlayMs(int clocks, int misses) {
        return Math.max(0L, (long) BAKE_START_MS + (long) clocks * BAKE_CLOCK_BONUS_MS
                - (long) misses * BAKE_MISS_PENALTY_MS);
    }

    public static String checkBake(BakeSummary s, long elapsedMs) {
        if (s.perfect() < 0 || s.good() < 0 || s.burnt() < 0 || s.orders() < 0 || s.raw() < 0 || s.clocks() < 0) {
            return "NEGATIVE";
        }
        // 판이 끝나는 시점은 남은 시간이 0이 될 때다. 서버가 본 시간이 그보다 짧으면 일찍 끝낸 것
        if (elapsedMs < bakePlayMs(s.clocks(), s.burnt() + s.raw()) - 2_000) {
            return "TOO_FAST";
        }
        if (s.clocks() > elapsedMs / BAKE_CLOCK_MIN_GAP_MS + 1) {
            return "TOO_MANY_CLOCKS";
        }
        long breads = (long) s.perfect() + s.good() + s.burnt() + s.raw();
        if (breads > elapsedMs / 1000 * BAKE_MAX_BREADS_PER_SEC + 10) {
            return "TOO_MANY";
        }
        // 주문 하나에는 잘 구운 빵이 최소 1개 들어간다
        if (s.orders() > s.perfect() + s.good()) {
            return "ORDERS_MISMATCH";
        }
        if (s.score() != bakeScore(s.perfect(), s.good(), s.burnt(), s.orders())) {
            return "SCORE_MISMATCH";
        }
        return null;
    }

    // 세균 팡팡: 화면 frontend/src/play/smash/smashEngine.ts 와 같은 값.
    // 두 줄로 떨어지는 세균을 ← →로 때린다(목숨 3개, 갈수록 빨라짐). 비타민은 때리지 않고 받으면 점수.
    public static final int SMASH_PERFECT = 20;
    public static final int SMASH_GOOD = 10;
    public static final int SMASH_GOLD = 50;
    public static final int SMASH_VITAMIN = 5;
    /** 떨어지는 것들의 가장 짧은 간격(두 줄 동시 포함 여유) */
    public static final int SMASH_MIN_GAP_MS = 150;
    /** 황금 세균은 나오는 것 중 많아야 이 비율(여유 포함) */
    public static final int SMASH_GOLD_ONE_IN = 8;

    public record SmashSummary(int score, int perfect, int good, int gold, int vitamins) {
    }

    public static int smashScore(int perfect, int good, int gold, int vitamins) {
        return perfect * SMASH_PERFECT + good * SMASH_GOOD + gold * SMASH_GOLD + vitamins * SMASH_VITAMIN;
    }

    public static String checkSmash(SmashSummary s, long elapsedMs) {
        if (s.perfect() < 0 || s.good() < 0 || s.gold() < 0 || s.vitamins() < 0) {
            return "NEGATIVE";
        }
        long events = (long) s.perfect() + s.good() + s.gold() + s.vitamins();
        if (events > elapsedMs / SMASH_MIN_GAP_MS + 5) {
            return "TOO_MANY";
        }
        if (s.gold() > events / SMASH_GOLD_ONE_IN + 2) {
            return "TOO_MANY_GOLD";
        }
        if (s.score() != smashScore(s.perfect(), s.good(), s.gold(), s.vitamins())) {
            return "SCORE_MISMATCH";
        }
        return null;
    }

    // 약 바구니: 화면 frontend/src/play/basket/basketEngine.ts 와 같은 값.
    // 떨어지는 약을 바구니로 받고 세균은 피한다. 하트는 목숨 +1(점수 없음).
    public static final int BASKET_PILL = 10;
    public static final int BASKET_GOLD = 30;
    /** 떨어지는 것들은 평균 200ms보다 촘촘하게 나오지 않는다 */
    public static final int BASKET_MIN_GAP_MS = 200;
    /** 황금 약은 받은 약 6개 중 1개 남짓까지 */
    public static final int BASKET_GOLD_ONE_IN = 6;
    /** 하트는 15초에 하나보다 자주 나오지 않는다 */
    public static final int BASKET_HEART_GAP_MS = 15_000;

    public record BasketSummary(int score, int pills, int golds, int hearts) {
    }

    public static int basketScore(int pills, int golds) {
        return pills * BASKET_PILL + golds * BASKET_GOLD;
    }

    public static String checkBasket(BasketSummary s, long elapsedMs) {
        if (s.pills() < 0 || s.golds() < 0 || s.hearts() < 0) {
            return "NEGATIVE";
        }
        long events = (long) s.pills() + s.golds() + s.hearts();
        if (events > elapsedMs / BASKET_MIN_GAP_MS + 5) {
            return "TOO_MANY";
        }
        if (s.golds() > ((long) s.pills() + s.golds()) / BASKET_GOLD_ONE_IN + 2) {
            return "TOO_MANY_GOLD";
        }
        if (s.hearts() > elapsedMs / BASKET_HEART_GAP_MS + 1) {
            return "TOO_MANY_HEARTS";
        }
        if (s.score() != basketScore(s.pills(), s.golds())) {
            return "SCORE_MISMATCH";
        }
        return null;
    }

    // 새로 달리기: 화면 frontend/src/play/run/runStage.ts 와 같은 값.
    // 목숨 3개로 스테이지를 계속 이어 가며 점수를 더한다. 시계 아이템 +10초, 약봉투 목숨 +1.
    public static final int RUN_START_MS = 120_000;
    public static final int RUN_TIMER_BONUS_MS = 10_000;
    public static final int RUN_START_LIVES = 3;
    public static final int RUN_COIN = 10;
    public static final int RUN_STOMP = 30;
    public static final int RUN_CLEAR = 300;
    /** 스테이지 하나에 놓이는 개수의 상한(지도 생성기와 맞춘 값 + 여유) */
    public static final int RUN_MAX_COINS_PER_STAGE = 70;
    public static final int RUN_MAX_STOMPS_PER_STAGE = 25;
    public static final int RUN_MAX_TIMERS_PER_STAGE = 2;
    public static final int RUN_MAX_POUCHES_PER_STAGE = 1;
    /** 스테이지 하나를 가장 빨리 깰 수 있는 시간(가장 빠른 달리기 속도 + 대시 기준, 여유 포함) */
    public static final int RUN_MIN_CLEAR_MS = 8_000;

    /** timeMs = 실제로 달린 시간(스테이지 사이 쉬는 시간 제외), clears = 깬 스테이지 수 */
    public record RunSummary(int score, int coins, int stomps, int timeMs, int clears, int timers, int pouches) {
    }

    public static int runScore(int coins, int stomps, int clears) {
        return coins * RUN_COIN + stomps * RUN_STOMP + clears * RUN_CLEAR;
    }

    public static String checkRun(RunSummary s, long elapsedMs) {
        if (s.coins() < 0 || s.stomps() < 0 || s.timeMs() < 0 || s.clears() < 0 || s.timers() < 0 || s.pouches() < 0) {
            return "NEGATIVE";
        }
        long stages = (long) s.clears() + 1;
        if (s.coins() > stages * RUN_MAX_COINS_PER_STAGE || s.stomps() > stages * RUN_MAX_STOMPS_PER_STAGE
                || s.timers() > stages * RUN_MAX_TIMERS_PER_STAGE || s.pouches() > stages * RUN_MAX_POUCHES_PER_STAGE) {
            return "TOO_MANY";
        }
        if (s.timeMs() > (long) RUN_START_MS + (long) s.timers() * RUN_TIMER_BONUS_MS + 1_000) {
            return "TIME_OVER";
        }
        // 화면이 말한 플레이 시간이 서버가 본 시간보다 길 수 없다(카운트다운·통신 여유 2초)
        if (s.timeMs() > elapsedMs + 2_000) {
            return "TIME_MISMATCH";
        }
        if ((long) s.clears() * RUN_MIN_CLEAR_MS > s.timeMs() + 1_000L) {
            return "TOO_FAST";
        }
        if (s.score() != runScore(s.coins(), s.stomps(), s.clears())) {
            return "SCORE_MISMATCH";
        }
        return null;
    }

    public record CatchSummary(int score, int hits, int specialHits, int sleepyHits) {
    }

    public record MergeSummary(int score, int drops, int merges, int maxTier) {
    }

    public static int catchScore(int hits, int specialHits, int sleepyHits) {
        return Math.max(0, hits * CATCH_NORMAL + specialHits * CATCH_SPECIAL - sleepyHits * CATCH_SLEEPY_PENALTY);
    }

    /** 무효 사유. 정상이면 null. */
    public static String checkCatch(CatchSummary s, long elapsedMs, int specialsPlanned) {
        if (s.hits() < 0 || s.specialHits() < 0 || s.sleepyHits() < 0) {
            return "NEGATIVE";
        }
        if (elapsedMs < CATCH_DURATION_MS - 2_000) {
            return "TOO_FAST";
        }
        if (s.hits() > CATCH_MAX_HITS) {
            return "TOO_MANY_HITS";
        }
        if (s.specialHits() > specialsPlanned) {
            return "SPECIAL_NOT_PLANNED";
        }
        if (s.score() != catchScore(s.hits(), s.specialHits(), s.sleepyHits())) {
            return "SCORE_MISMATCH";
        }
        return null;
    }

    public static String checkMerge(MergeSummary s, long elapsedMs) {
        if (s.drops() < 0 || s.merges() < 0 || s.score() < 0 || s.maxTier() < 0) {
            return "NEGATIVE";
        }
        if (s.maxTier() > MERGE_TOP_TIER) {
            return "TIER_OUT_OF_RANGE";
        }
        // 합칠 때마다 알약이 하나씩 줄어드므로 합친 횟수는 떨어뜨린 수를 넘을 수 없다.
        if (s.merges() > s.drops()) {
            return "TOO_MANY_MERGES";
        }
        if (s.drops() > (elapsedMs / 1000 + 1) * MERGE_MAX_DROPS_PER_SEC) {
            return "TOO_FAST";
        }
        if (s.score() > s.merges() * MERGE_TOP_BONUS) {
            return "SCORE_TOO_HIGH";
        }
        if (s.merges() > 0 && s.score() < s.merges() * MERGE_POINTS.get(1)) {
            return "SCORE_TOO_LOW";
        }
        return null;
    }
}
