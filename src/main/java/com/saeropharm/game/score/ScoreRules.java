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

    // 새로 달리기(플랫포머 맛보기 1스테이지): 화면 frontend/src/play/run/runStage.ts 와 같은 값
    public static final int RUN_TIME_LIMIT_MS = 90_000;
    public static final int RUN_MAX_COINS = 60;
    public static final int RUN_MAX_STOMPS = 20;
    public static final int RUN_COIN = 10;
    public static final int RUN_STOMP = 30;
    public static final int RUN_CLEAR = 300;
    public static final int RUN_TIME_BONUS_PER_SEC = 5;
    /** 가장 빠른 클리어로 볼 수 있는 시간(스테이지 길이 기준) */
    public static final int RUN_MIN_CLEAR_MS = 12_000;

    public record RunSummary(int score, int coins, int stomps, int timeMs, boolean cleared) {
    }

    public static int runScore(int coins, int stomps, int timeMs, boolean cleared) {
        int s = coins * RUN_COIN + stomps * RUN_STOMP;
        if (cleared) {
            int leftSec = Math.max(0, (RUN_TIME_LIMIT_MS - timeMs) / 1000);
            s += RUN_CLEAR + leftSec * RUN_TIME_BONUS_PER_SEC;
        }
        return s;
    }

    public static String checkRun(RunSummary s, long elapsedMs) {
        if (s.coins() < 0 || s.stomps() < 0 || s.timeMs() < 0) {
            return "NEGATIVE";
        }
        if (s.coins() > RUN_MAX_COINS || s.stomps() > RUN_MAX_STOMPS) {
            return "TOO_MANY";
        }
        if (s.timeMs() > RUN_TIME_LIMIT_MS + 1_000) {
            return "TIME_OVER";
        }
        // 화면이 말한 플레이 시간이 서버가 본 시간보다 길 수 없다(카운트다운·통신 여유 2초)
        if (s.timeMs() > elapsedMs + 2_000) {
            return "TIME_MISMATCH";
        }
        if (s.cleared() && s.timeMs() < RUN_MIN_CLEAR_MS) {
            return "TOO_FAST";
        }
        if (s.score() != runScore(s.coins(), s.stomps(), s.timeMs(), s.cleared())) {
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
