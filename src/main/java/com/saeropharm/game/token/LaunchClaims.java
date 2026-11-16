package com.saeropharm.game.token;

import java.time.Instant;

public record LaunchClaims(String siteId, String userKey, String game, String jti, Instant expiresAt) {
}
