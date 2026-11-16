package com.saeropharm.game.reward;

public record RewardRule(long id, String siteId, String rewardCode, String label, boolean active) {

    /** 플랫폼이 알리는 리워드 코드(무엇을 달성했는지). 무엇을 줄지는 사이트가 정한다. */
    public static final java.util.List<String> CODES = java.util.List.of(
            "CLAW_COMMON", "CLAW_RARE", "CLAW_LEGEND", "BINGO_LINE", "BOARD_COMPLETE",
            "RANK_MONTHLY_1", "RANK_MONTHLY_2", "RANK_MONTHLY_3");
}
