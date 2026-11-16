package com.saeropharm.game.board;

import com.saeropharm.game.draw.Rarity;

public record BoardCell(long id, long boardId, int position, String name, Rarity rarity, String imageUrl,
                        String tint, String infoTitle, String infoBody) {
}
