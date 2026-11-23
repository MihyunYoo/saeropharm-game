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
        assertThat(ScoreRules.runScore(10, 2, 40_000, true)).isEqualTo(100 + 60 + 300 + 50 * 5);
        assertThat(ScoreRules.runScore(10, 2, 40_000, false)).isEqualTo(160);
        int ok = ScoreRules.runScore(12, 3, 30_000, true);
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(ok, 12, 3, 30_000, true), 33_000)).isNull();
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(ok, 12, 3, 30_000, true), 10_000)).isEqualTo("TIME_MISMATCH");
        int fast = ScoreRules.runScore(1, 0, 5_000, true);
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(fast, 1, 0, 5_000, true), 9_000)).isEqualTo("TOO_FAST");
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(9999, 12, 3, 30_000, true), 33_000)).isEqualTo("SCORE_MISMATCH");
        assertThat(ScoreRules.checkRun(new ScoreRules.RunSummary(0, 999, 0, 30_000, false), 33_000)).isEqualTo("TOO_MANY");
    }
}
