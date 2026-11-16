package com.saeropharm.game.board;

public record Board(long id, String siteId, String code, String name, int sortOrder, boolean active) {
}
