package com.saeropharm.game.board;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** 3×3 도감판 빙고 판정. 칸 위치는 0~8(왼쪽 위부터 가로 순). */
public final class Bingo {

    /** 가로 3, 세로 3, 대각 2. 인덱스 0~7이 줄 번호. */
    public static final int[][] LINES = {
            {0, 1, 2}, {3, 4, 5}, {6, 7, 8},
            {0, 3, 6}, {1, 4, 7}, {2, 5, 8},
            {0, 4, 8}, {2, 4, 6}};

    private Bingo() {
    }

    public static List<Integer> completedLines(Set<Integer> positions) {
        List<Integer> done = new ArrayList<>();
        for (int i = 0; i < LINES.length; i++) {
            if (containsAll(positions, LINES[i], -1)) {
                done.add(i);
            }
        }
        return done;
    }

    /** {@code before}에 {@code added}를 더했을 때 새로 완성되는 줄. 이미 있던 칸이면 빈 목록. */
    public static List<Integer> newlyCompleted(Set<Integer> before, int added) {
        List<Integer> lines = new ArrayList<>();
        if (before.contains(added)) {
            return lines;
        }
        for (int i = 0; i < LINES.length; i++) {
            int[] line = LINES[i];
            boolean includesAdded = line[0] == added || line[1] == added || line[2] == added;
            if (includesAdded && containsAll(before, line, added)) {
                lines.add(i);
            }
        }
        return lines;
    }

    private static boolean containsAll(Set<Integer> positions, int[] line, int except) {
        for (int p : line) {
            if (p != except && !positions.contains(p)) {
                return false;
            }
        }
        return true;
    }
}
