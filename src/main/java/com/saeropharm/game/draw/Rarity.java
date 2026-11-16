package com.saeropharm.game.draw;

public enum Rarity {
    COMMON, RARE, LEGEND;

    public boolean isRareOrAbove() {
        return this != COMMON;
    }
}
