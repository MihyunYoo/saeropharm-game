package com.saeropharm.game.draw;

/** 밸런스 시뮬레이터 결과(일수 중앙값). 기간 안에 도달하지 못한 경우는 기간+1일로 센다. */
public record SimulationResult(double medianDaysToFirstBingo, double medianDaysToComplete) {
}
