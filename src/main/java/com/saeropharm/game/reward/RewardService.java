package com.saeropharm.game.reward;

import com.saeropharm.game.draw.Rarity;
import java.util.List;
import org.springframework.stereotype.Service;

/** 리워드 규칙에 맞는 리워드 이벤트 생성. Task 10에서 채운다. */
@Service
public class RewardService {

    public List<RewardDto> onDraw(long memberId, String siteId, long drawId, Rarity rarity, long boardId,
                                  List<Integer> newLines, boolean boardCompleted) {
        return List.of();
    }
}
