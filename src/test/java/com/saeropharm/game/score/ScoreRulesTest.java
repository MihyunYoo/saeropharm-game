package com.saeropharm.game.score;

import static org.assertj.core.api.Assertions.assertThat;

import com.saeropharm.game.score.ScoreRules.CatchSummary;
import com.saeropharm.game.score.ScoreRules.MergeSummary;
import org.junit.jupiter.api.Test;

class ScoreRulesTest {

    @Test
    void catchScore_formula_neverNegative() {
        assertThat(ScoreRules.catchScore(10, 1, 2)).isEqualTo(10 * 10 + 50 - 10);
        assertThat(ScoreRules.catchScore(0, 0, 5)).isZero();
    }

    @Test
    void checkCatch_acceptsHonestPlay() {
        assertThat(ScoreRules.checkCatch(new CatchSummary(140, 10, 1, 2), 30_100, 1)).isNull();
    }

    @Test
    void checkCatch_rejectsCheats() {
        assertThat(ScoreRules.checkCatch(new CatchSummary(100, 10, 0, 0), 10_000, 0)).isEqualTo("TOO_FAST");
        assertThat(ScoreRules.checkCatch(new CatchSummary(900, 90, 0, 0), 30_000, 0)).isEqualTo("TOO_MANY_HITS");
        assertThat(ScoreRules.checkCatch(new CatchSummary(50, 0, 1, 0), 30_000, 0)).isEqualTo("SPECIAL_NOT_PLANNED");
        assertThat(ScoreRules.checkCatch(new CatchSummary(999, 10, 0, 0), 30_000, 0)).isEqualTo("SCORE_MISMATCH");
    }

    @Test
    void checkMerge_bounds() {
        assertThat(ScoreRules.checkMerge(new MergeSummary(60, 20, 10, 4), 40_000)).isNull();
        assertThat(ScoreRules.checkMerge(new MergeSummary(60, 5, 10, 4), 40_000)).isEqualTo("TOO_MANY_MERGES");
        assertThat(ScoreRules.checkMerge(new MergeSummary(60, 200, 10, 4), 10_000)).isEqualTo("TOO_FAST");
        assertThat(ScoreRules.checkMerge(new MergeSummary(99_999, 20, 10, 4), 40_000)).isEqualTo("SCORE_TOO_HIGH");
        assertThat(ScoreRules.checkMerge(new MergeSummary(1, 20, 10, 4), 40_000)).isEqualTo("SCORE_TOO_LOW");
        assertThat(ScoreRules.checkMerge(new MergeSummary(60, 20, 10, 12), 40_000)).isEqualTo("TIER_OUT_OF_RANGE");
    }

    @Test
    void specials_encodeDecode_roundTrip() {
        var list = java.util.List.of(new ScorePlayService.Special(5000, 3), new ScorePlayService.Special(20000, 7));
        assertThat(ScorePlayService.decode(ScorePlayService.encode(list))).isEqualTo(list);
        assertThat(ScorePlayService.encode(java.util.List.of())).isNull();
        assertThat(ScorePlayService.decode(null)).isEmpty();
    }

    @Test
    void run_scoreFormula_andChecks() {
        assertThat(ScoreRules.runScore(10, 2, 3)).isEqualTo(100 + 60 + 900);
        int ok = ScoreRules.runScore(40, 6, 2);
        // 2스테이지를 깨고 3스테이지에서 끝, 시계 2개(+20초)
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(ok, 40, 6, 130_000, 2, 2, 1), 140_000)).isNull();
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(ok, 40, 6, 130_000, 2, 0, 1), 140_000)).isEqualTo("TIME_OVER");
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(ok, 40, 6, 130_000, 2, 2, 1), 100_000)).isEqualTo("TIME_MISMATCH");
        int fast = ScoreRules.runScore(0, 0, 5);
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(fast, 0, 0, 30_000, 5, 0, 0), 40_000)).isEqualTo("TOO_FAST");
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(ScoreRules.runScore(0, 0, 3), 0, 0, 25_000, 3, 0, 0), 30_000)).isNull();
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(9999, 40, 6, 130_000, 2, 2, 1), 140_000)).isEqualTo("SCORE_MISMATCH");
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(0, 999, 0, 30_000, 0, 0, 0), 33_000)).isEqualTo("TOO_MANY");
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(0, 0, 0, 30_000, 0, 0, 2), 33_000)).isEqualTo("TOO_MANY");
    }

    @Test
    void bake_scoreFormula_andChecks() {
        assertThat(ScoreRules.bakeScore(4, 3, 1, 2)).isEqualTo(4 * 30 + 3 * 15 + 2 * 50 - 10);
        assertThat(ScoreRules.bakeScore(0, 0, 5, 0)).isZero();
        // 기본 120초 + 시계 2개(+20초) − 실수 3개(−9초) = 131초
        assertThat(ScoreRules.bakePlayMs(2, 3)).isEqualTo(131_000);
        int ok = ScoreRules.bakeScore(10, 6, 2, 4);
        assertThat(ScoreRules.checkBake(new ScoreRules.BakeSummary(ok, 10, 6, 2, 4, 1, 2), 133_000)).isNull();
        assertThat(ScoreRules.checkBake(new ScoreRules.BakeSummary(ok, 10, 6, 2, 4, 1, 2), 100_000)).isEqualTo("TOO_FAST");
        assertThat(ScoreRules.checkBake(new ScoreRules.BakeSummary(ok, 10, 6, 2, 4, 1, 80), 912_000)).isEqualTo("TOO_MANY_CLOCKS");
        assertThat(ScoreRules.checkBake(new ScoreRules.BakeSummary(9999, 10, 6, 2, 4, 1, 2), 133_000)).isEqualTo("SCORE_MISMATCH");
        int tooMany = ScoreRules.bakeScore(400, 0, 0, 0);
        assertThat(ScoreRules.checkBake(new ScoreRules.BakeSummary(tooMany, 400, 0, 0, 0, 0, 0), 122_000)).isEqualTo("TOO_MANY");
        int orders = ScoreRules.bakeScore(1, 0, 0, 3);
        assertThat(ScoreRules.checkBake(new ScoreRules.BakeSummary(orders, 1, 0, 0, 3, 0, 0), 122_000)).isEqualTo("ORDERS_MISMATCH");
    }

    @Test
    void basket_scoreFormula_andChecks() {
        assertThat(ScoreRules.basketScore(12, 3)).isEqualTo(120 + 90);
        int ok = ScoreRules.basketScore(60, 8);
        assertThat(ScoreRules.checkBasket(new ScoreRules.BasketSummary(ok, 60, 8, 3), 60_000)).isNull();
        assertThat(ScoreRules.checkBasket(new ScoreRules.BasketSummary(ok, 60, 8, 3), 5_000)).isEqualTo("TOO_MANY");
        int gold = ScoreRules.basketScore(10, 9);
        assertThat(ScoreRules.checkBasket(new ScoreRules.BasketSummary(gold, 10, 9, 0), 60_000)).isEqualTo("TOO_MANY_GOLD");
        assertThat(ScoreRules.checkBasket(new ScoreRules.BasketSummary(ok, 60, 8, 9), 60_000)).isEqualTo("TOO_MANY_HEARTS");
        assertThat(ScoreRules.checkBasket(new ScoreRules.BasketSummary(9999, 60, 8, 3), 60_000)).isEqualTo("SCORE_MISMATCH");
    }

    @Test
    void smash_scoreFormula_andChecks() {
        assertThat(ScoreRules.smashScore(10, 5, 2, 3)).isEqualTo(200 + 50 + 100 + 15);
        int ok = ScoreRules.smashScore(40, 20, 4, 6);
        assertThat(ScoreRules.checkSmash(new ScoreRules.SmashSummary(ok, 40, 20, 4, 6), 60_000)).isNull();
        assertThat(ScoreRules.checkSmash(new ScoreRules.SmashSummary(ok, 40, 20, 4, 6), 5_000)).isEqualTo("TOO_MANY");
        int gold = ScoreRules.smashScore(10, 0, 9, 0);
        assertThat(ScoreRules.checkSmash(new ScoreRules.SmashSummary(gold, 10, 0, 9, 0), 60_000)).isEqualTo("TOO_MANY_GOLD");
        assertThat(ScoreRules.checkSmash(new ScoreRules.SmashSummary(9999, 40, 20, 4, 6), 60_000)).isEqualTo("SCORE_MISMATCH");
    }
}
