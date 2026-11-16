package com.saeropharm.game.draw;

public record DrawOutcome(CellView cell, boolean isNew, PityState nextPity) {
}
