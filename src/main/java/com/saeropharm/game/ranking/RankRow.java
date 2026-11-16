package com.saeropharm.game.ranking;

import java.time.Instant;

public record RankRow(int rank, String userKey, String displayName, int score, Instant achievedAt) {
}
