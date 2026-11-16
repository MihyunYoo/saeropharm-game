package com.saeropharm.game.board;

import java.util.List;

/** 게임 홈에 보이는 도감판 요약. */
public record BoardSummary(long id, String code, String name, int owned, List<Integer> bingoLines) {
}
