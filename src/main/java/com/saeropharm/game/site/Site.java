package com.saeropharm.game.site;

public record Site(String id, String name, String apiKeyHash, String allowedIps, String allowedOrigins,
                   boolean active) {
}
