package com.saeropharm.game.score;

import java.time.Instant;
import java.time.LocalDate;

public record GamePlay(long id, String siteId, long memberId, String game, LocalDate playDate, String status,
                       long seed, String specials, Instant startedAt, Instant finishedAt, Integer score,
                       String detail, String invalidReason) {
}
