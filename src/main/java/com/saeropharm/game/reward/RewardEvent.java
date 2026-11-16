package com.saeropharm.game.reward;

import java.time.Instant;

public record RewardEvent(long id, String siteId, long memberId, String userKey, String rewardCode, String label,
                          String sourceRef, String status, String reason, Instant createdAt, Instant ackedAt) {
}
