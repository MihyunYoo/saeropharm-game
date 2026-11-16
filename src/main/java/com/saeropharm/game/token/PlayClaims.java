package com.saeropharm.game.token;

import java.time.Instant;

public record PlayClaims(String siteId, long memberId, Instant expiresAt) {
}
