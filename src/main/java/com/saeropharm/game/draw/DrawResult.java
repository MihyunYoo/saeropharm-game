package com.saeropharm.game.draw;

import com.saeropharm.game.reward.RewardDto;
import java.util.List;

public record DrawResult(long drawId, long boardId, CellDto cell, boolean isNew, int ownedCount,
                         List<Integer> newBingoLines, boolean boardCompleted, int remaining, AdCardDto adCard,
                         List<RewardDto> rewards) {

    public record CellDto(int position, String name, String rarity, String imageUrl, String tint) {
    }

    public record AdCardDto(long id, String title, String subtitle, String imageUrl, String linkUrl) {
    }
}
