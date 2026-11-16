package com.saeropharm.game.ad;

import java.time.Instant;

public record AdCreative(long id, String siteId, String slot, String title, String subtitle, String imageUrl,
                         String linkUrl, String category, Instant startAt, Instant endAt, int priority,
                         boolean active) {
}
