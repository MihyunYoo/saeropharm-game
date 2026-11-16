package com.saeropharm.game.settings;

public record SiteSettings(
        int attendanceChances,
        int browseChances,
        int orderChances,
        boolean orderEventEnabled,
        boolean open,
        int weightCommon,
        int weightRare,
        int weightLegend,
        int pityNewCellAfterDuplicates,
        int pityRareWithin,
        double newCellProbStart,
        double newCellProbEnd) {

    /**
     * 기본값. 보장·페이싱 값은 스펙 목표(하루 2회 기준 첫 빙고 약 1주, 판 완성 약 3주)에 맞춰
     * 시뮬레이터로 정했다: 첫 빙고 중앙값 8일, 판 완성 21일.
     */
    public static SiteSettings defaults() {
        return new SiteSettings(1, 1, 1, false, false, 75, 22, 3, 10, 10, 0.30, 0.05);
    }
}
