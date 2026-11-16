package com.saeropharm.game.board;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/** 게임 화면의 도감판 상세. 정보 카드는 보유한 칸에만 담는다. */
public record BoardView(long id, String code, String name, List<CellView> cells, List<Integer> bingoLines,
                        boolean completed) {

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record CellView(int position, String name, String rarity, String imageUrl, String tint, boolean owned,
                           int count, Info info) {
    }

    public record Info(String title, String body) {
    }
}
