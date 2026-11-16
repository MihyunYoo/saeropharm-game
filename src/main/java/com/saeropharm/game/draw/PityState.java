package com.saeropharm.game.draw;

/** 보장 규칙 카운터: 연속 중복 횟수, 마지막 희귀 이후 뽑기 횟수. */
public record PityState(int dupStreak, int sinceRare) {

    public static final PityState ZERO = new PityState(0, 0);
}
