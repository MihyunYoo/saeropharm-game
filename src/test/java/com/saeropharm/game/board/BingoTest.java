package com.saeropharm.game.board;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;
import org.junit.jupiter.api.Test;

class BingoTest {

    @Test
    void newlyCompleted_topRow() {
        assertThat(Bingo.newlyCompleted(Set.of(0, 1), 2)).containsExactly(0);
    }

    @Test
    void center_completesFourLines() {
        assertThat(Bingo.newlyCompleted(Set.of(0, 8, 2, 6, 1, 7, 3, 5), 4)).hasSize(4);
    }

    @Test
    void alreadyOwnedPosition_completesNothingNew() {
        assertThat(Bingo.newlyCompleted(Set.of(0, 1, 2), 2)).isEmpty();
    }

    @Test
    void completedLines_fullBoard_isEight() {
        assertThat(Bingo.completedLines(Set.of(0, 1, 2, 3, 4, 5, 6, 7, 8))).hasSize(8);
    }
}
