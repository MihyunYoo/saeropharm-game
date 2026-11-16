package com.saeropharm.game.member;

public record Member(long id, String siteId, String userKey, String displayName, boolean rankExcluded,
                     Long activeBoardId) {
}
