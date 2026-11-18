package com.saeropharm.game.draw;

import com.saeropharm.game.board.Bingo;
import com.saeropharm.game.settings.SiteSettings;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.SplittableRandom;
import java.util.random.RandomGenerator;

/**
 * 뽑기 결과 결정(순수 로직).
 * <ol>
 *   <li>그룹 결정: 빈 칸/보유 칸. 연속 중복이 기준 이상이면 빈 칸 확정, 아니면 보유 비율에 따른 새 칸 확률.</li>
 *   <li>등급 결정: 희귀 보장 시 RARE 이상만. 선택한 그룹에 없는 등급은 제외하고 가중치를 재정규화.</li>
 *   <li>칸 선택: 그룹·등급이 맞는 칸 중 균등.</li>
 * </ol>
 */
public class DrawEngine {

    private final RandomGenerator rng;

    public DrawEngine(RandomGenerator rng) {
        this.rng = rng;
    }

    public DrawOutcome draw(DrawInput in) {
        SiteSettings s = in.settings();
        PityState pity = in.pity();
        List<CellView> owned = in.cells().stream().filter(CellView::owned).toList();
        List<CellView> unowned = in.cells().stream().filter(c -> !c.owned()).toList();
        if (owned.isEmpty() && unowned.isEmpty()) {
            throw new IllegalArgumentException("도감판에 칸이 없습니다.");
        }

        List<CellView> group;
        if (unowned.isEmpty()) {
            group = owned;
        } else if (owned.isEmpty() || pity.dupStreak() >= s.pityNewCellAfterDuplicates()) {
            group = unowned;
        } else {
            double p = newCellProbability(owned.size(), in.cells().size(), s);
            group = rng.nextDouble() < p ? unowned : owned;
        }

        boolean forceRare = pity.sinceRare() >= s.pityRareWithin() - 1;
        if (forceRare && !hasRareOrAbove(group)) {
            List<CellView> other = group == owned ? unowned : owned;
            if (hasRareOrAbove(other)) {
                group = other;
            } else {
                forceRare = false;
            }
        }

        Rarity rarity = pickRarity(group, s, forceRare);
        List<CellView> candidates = group.stream().filter(c -> c.rarity() == rarity).toList();
        CellView cell = candidates.get(rng.nextInt(candidates.size()));

        boolean isNew = !cell.owned();
        PityState next = new PityState(isNew ? 0 : pity.dupStreak() + 1,
                cell.rarity().isRareOrAbove() ? 0 : pity.sinceRare() + 1);
        return new DrawOutcome(cell, isNew, next);
    }

    /**
     * 보이는 캡슐 후보 {@code size}개. 하나는 {@link #draw}가 확률표·보장 규칙으로 고른 "최선의 결과"이고,
     * 나머지는 이미 가진 칸 중 그보다 높지 않은 등급(없으면 최선의 결과를 한 번 더)으로 채운다.
     * 그래서 후보에 새 칸이 있을 확률·최고 등급의 확률은 예전 뽑기와 같고(밸런스 유지),
     * 회원은 타이밍을 맞춰 그 하나를 집을 수 있다. 순서는 섞는다.
     */
    public List<CellView> offer(DrawInput in, int size) {
        CellView best = draw(in).cell();
        boolean noneOwned = in.cells().stream().noneMatch(CellView::owned);
        // 미끼: 가진 칸 중 최선의 결과보다 높지 않은 등급. 아직 하나도 없을 때(첫 뽑기는 어차피 새 칸)는 다른 빈 칸도 미끼로 쓴다.
        List<CellView> decoyPool = in.cells().stream()
                .filter(c -> (c.owned() || noneOwned) && c.cellId() != best.cellId()
                        && c.rarity().ordinal() <= best.rarity().ordinal())
                .toList();
        List<CellView> out = new ArrayList<>(size);
        out.add(best);
        while (out.size() < size) {
            out.add(decoyPool.isEmpty() ? best : decoyPool.get(rng.nextInt(decoyPool.size())));
        }
        for (int i = out.size() - 1; i > 0; i--) {
            int j = rng.nextInt(i + 1);
            CellView t = out.get(i);
            out.set(i, out.get(j));
            out.set(j, t);
        }
        return out;
    }

    /** 고른 칸에 따른 다음 보장 카운터(뽑기와 같은 규칙). */
    public static PityState nextPity(PityState pity, CellView picked) {
        return new PityState(!picked.owned() ? 0 : pity.dupStreak() + 1,
                picked.rarity().isRareOrAbove() ? 0 : pity.sinceRare() + 1);
    }

    public static double newCellProbability(int owned, int total, SiteSettings s) {
        if (total <= 0) {
            return s.newCellProbStart();
        }
        return s.newCellProbStart() - (s.newCellProbStart() - s.newCellProbEnd()) * owned / total;
    }

    private Rarity pickRarity(List<CellView> group, SiteSettings s, boolean forceRare) {
        Set<Rarity> available = EnumSet.noneOf(Rarity.class);
        group.forEach(c -> available.add(c.rarity()));
        if (forceRare) {
            available.remove(Rarity.COMMON);
        }
        Map<Rarity, Integer> weights = new EnumMap<>(Rarity.class);
        weights.put(Rarity.COMMON, s.weightCommon());
        weights.put(Rarity.RARE, s.weightRare());
        weights.put(Rarity.LEGEND, s.weightLegend());

        int total = 0;
        for (Rarity r : available) {
            total += Math.max(0, weights.get(r));
        }
        List<Rarity> ordered = new ArrayList<>(available);
        if (total == 0) {
            return ordered.get(rng.nextInt(ordered.size()));
        }
        int roll = rng.nextInt(total);
        for (Rarity r : ordered) {
            roll -= Math.max(0, weights.get(r));
            if (roll < 0) {
                return r;
            }
        }
        return ordered.get(ordered.size() - 1);
    }

    private static boolean hasRareOrAbove(List<CellView> cells) {
        return cells.stream().anyMatch(c -> c.rarity().isRareOrAbove());
    }

    /** 표준 9칸 판(4=LEGEND, 1·7=RARE)으로 하루 {@code drawsPerDay}회 뽑을 때의 중앙값 일수. */
    public static SimulationResult simulate(SiteSettings s, int drawsPerDay, int days, int runs, long seed) {
        SplittableRandom root = new SplittableRandom(seed);
        double[] firstBingo = new double[runs];
        double[] complete = new double[runs];
        for (int run = 0; run < runs; run++) {
            DrawEngine engine = new DrawEngine(root.split());
            Set<Integer> owned = new HashSet<>();
            PityState pity = PityState.ZERO;
            int bingoDay = days + 1;
            int completeDay = days + 1;
            for (int day = 1; day <= days && completeDay > days; day++) {
                for (int d = 0; d < drawsPerDay; d++) {
                    List<CellView> cells = new ArrayList<>(9);
                    for (int pos = 0; pos < 9; pos++) {
                        Rarity r = pos == 4 ? Rarity.LEGEND : (pos == 1 || pos == 7) ? Rarity.RARE : Rarity.COMMON;
                        cells.add(new CellView(pos, pos, r, owned.contains(pos)));
                    }
                    DrawOutcome out = engine.draw(new DrawInput(cells, pity, s));
                    pity = out.nextPity();
                    owned.add(out.cell().position());
                }
                if (bingoDay > days && !Bingo.completedLines(owned).isEmpty()) {
                    bingoDay = day;
                }
                if (owned.size() == 9) {
                    completeDay = day;
                }
            }
            firstBingo[run] = bingoDay;
            complete[run] = completeDay;
        }
        return new SimulationResult(median(firstBingo), median(complete));
    }

    private static double median(double[] values) {
        double[] sorted = values.clone();
        Arrays.sort(sorted);
        int n = sorted.length;
        return n % 2 == 1 ? sorted[n / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2.0;
    }
}
