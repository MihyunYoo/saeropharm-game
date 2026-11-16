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

    /** 계획서 Global Constraints의 기본값. */
    public static SiteSettings defaults() {
        return new SiteSettings(1, 1, 1, false, false, 75, 22, 3, 3, 10, 0.60, 0.30);
    }
}
