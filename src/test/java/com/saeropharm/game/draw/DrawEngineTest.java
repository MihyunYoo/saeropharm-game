package com.saeropharm.game.draw;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import com.saeropharm.game.settings.SiteSettings;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.SplittableRandom;
import org.junit.jupiter.api.Test;

class DrawEngineTest {

    static final SiteSettings DEFAULTS = SiteSettings.defaults();

    /** 표준 판: 4=LEGEND, 1·7=RARE, 나머지 COMMON. */
    static List<CellView> board(boolean... owned) {
        List<CellView> cells = new ArrayList<>();
        for (int pos = 0; pos < 9; pos++) {
            Rarity r = pos == 4 ? Rarity.LEGEND : (pos == 1 || pos == 7) ? Rarity.RARE : Rarity.COMMON;
            cells.add(new CellView(100 + pos, pos, r, owned.length > pos && owned[pos]));
        }
        return cells;
    }

    static SiteSettings withRareWithin(int n) {
        SiteSettings d = DEFAULTS;
        return new SiteSettings(d.attendanceChances(), d.browseChances(), d.orderChances(), d.orderEventEnabled(),
                d.open(), d.weightCommon(), d.weightRare(), d.weightLegend(), d.pityNewCellAfterDuplicates(), n,
                d.newCellProbStart(), d.newCellProbEnd());
    }

    static final int DUP_PITY = DEFAULTS.pityNewCellAfterDuplicates();

    @Test
    void forcesNewCell_afterDuplicatePity() {
        List<CellView> cells = board(true, true, true, true, true, true, true, true, false);
        for (long seed = 0; seed < 200; seed++) {
            DrawOutcome out = new DrawEngine(new SplittableRandom(seed))
                    .draw(new DrawInput(cells, new PityState(DUP_PITY, 0), DEFAULTS));
            assertThat(out.isNew()).isTrue();
            assertThat(out.cell().position()).isEqualTo(8);
        }
    }

    @Test
    void forcesRare_atRareWithinMinusOne() {
        for (long seed = 0; seed < 200; seed++) {
            DrawOutcome out = new DrawEngine(new SplittableRandom(seed))
                    .draw(new DrawInput(board(), new PityState(0, 9), DEFAULTS));
            assertThat(out.cell().rarity()).isIn(Rarity.RARE, Rarity.LEGEND);
            assertThat(out.nextPity().sinceRare()).isZero();
        }
    }

    @Test
    void completeBoard_returnsDuplicate_noError() {
        boolean[] all = {true, true, true, true, true, true, true, true, true};
        DrawOutcome out = new DrawEngine(new SplittableRandom(1)).draw(new DrawInput(board(all), new PityState(5, 0), DEFAULTS));
        assertThat(out.isNew()).isFalse();
        assertThat(out.nextPity().dupStreak()).isEqualTo(6);
    }

    @Test
    void noOwnedCells_alwaysNew() {
        for (long seed = 0; seed < 100; seed++) {
            DrawOutcome out = new DrawEngine(new SplittableRandom(seed)).draw(new DrawInput(board(), PityState.ZERO, DEFAULTS));
            assertThat(out.isNew()).isTrue();
            assertThat(out.nextPity().dupStreak()).isZero();
        }
    }

    @Test
    void newCellProbability_linear() {
        assertThat(DrawEngine.newCellProbability(0, 9, DEFAULTS)).isCloseTo(0.30, within(1e-9));
        assertThat(DrawEngine.newCellProbability(9, 9, DEFAULTS)).isCloseTo(0.05, within(1e-9));
        assertThat(DrawEngine.newCellProbability(3, 9, DEFAULTS)).isCloseTo(0.30 - 0.25 / 3, within(1e-9));
    }

    @Test
    void rarityFallback_whenGroupLacksRarity() {
        // 빈 칸은 0번(COMMON) 하나뿐이고 새 칸 보장이 걸린 상태: 어떤 등급이 뽑혀도 0번이 나와야 한다.
        boolean[] owned = {false, true, true, true, true, true, true, true, true};
        for (long seed = 0; seed < 300; seed++) {
            DrawOutcome out = new DrawEngine(new SplittableRandom(seed))
                    .draw(new DrawInput(board(owned), new PityState(DUP_PITY, 0), DEFAULTS));
            assertThat(out.cell().position()).isZero();
        }
    }

    @Test
    void rarePity_switchesGroup_whenChosenGroupHasNoRare() {
        // 빈 칸은 COMMON(0번)뿐, 보유 칸에 RARE·LEGEND가 있다. 희귀 보장이면 보유 그룹의 희귀가 나와야 한다.
        boolean[] owned = {false, true, true, true, true, true, true, true, true};
        for (long seed = 0; seed < 300; seed++) {
            DrawOutcome out = new DrawEngine(new SplittableRandom(seed))
                    .draw(new DrawInput(board(owned), new PityState(0, 9), DEFAULTS));
            assertThat(out.cell().rarity()).isIn(Rarity.RARE, Rarity.LEGEND);
        }
    }

    @Test
    void distribution_roughlyMatchesWeights() {
        DrawEngine engine = new DrawEngine(new SplittableRandom(42));
        SiteSettings noPity = withRareWithin(1000);
        Map<Rarity, Integer> counts = new EnumMap<>(Rarity.class);
        int n = 100_000;
        for (int i = 0; i < n; i++) {
            DrawOutcome out = engine.draw(new DrawInput(board(), PityState.ZERO, noPity));
            counts.merge(out.cell().rarity(), 1, Integer::sum);
        }
        assertThat(counts.get(Rarity.COMMON) / (double) n).isCloseTo(0.75, within(0.01));
        assertThat(counts.get(Rarity.RARE) / (double) n).isCloseTo(0.22, within(0.01));
        assertThat(counts.get(Rarity.LEGEND) / (double) n).isCloseTo(0.03, within(0.01));
    }

    @Test
    void simulate_defaultsLandInTargetRange() {
        // 스펙 목표: 하루 2회 참여 시 첫 빙고 약 1주, 판 완성 약 3주.
        SimulationResult r = DrawEngine.simulate(DEFAULTS, 2, 60, 2000, 7L);
        assertThat(r.medianDaysToFirstBingo()).isBetween(5.0, 10.0);
        assertThat(r.medianDaysToComplete()).isBetween(17.0, 25.0);
    }
}
