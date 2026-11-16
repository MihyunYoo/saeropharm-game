package com.saeropharm.game.board;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.support.MutableClock;
import com.saeropharm.game.support.PlayFlow;
import com.saeropharm.game.support.TestBoards;
import com.saeropharm.game.support.TestClockConfig;
import com.saeropharm.game.support.TestSites;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@Import(TestClockConfig.class)
class PlayBoardControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MutableClock clock;

    long boardA;
    long boardB;
    long otherSiteBoard;
    String play;
    long memberId;

    @BeforeEach
    void setUp() throws Exception {
        clock.set("2026-11-11T10:00:00+09:00");
        TestSites.insertDefaultSites(jdbc);
        TestBoards.openSite(jdbc, TestSites.SITE);
        boardA = TestBoards.insertStandardBoard(jdbc, TestSites.SITE, "a", 1);
        boardB = TestBoards.insertStandardBoard(jdbc, TestSites.SITE, "b", 2);
        otherSiteBoard = TestBoards.insertStandardBoard(jdbc, TestSites.OTHER_SITE, "x", 1);
        play = PlayFlow.playToken(mvc, TestSites.KEY, "u-board");
        memberId = jdbc.queryForObject("select id from member where user_key='u-board'", Long.class);
    }

    private String bearer() {
        return "Bearer " + play;
    }

    @Test
    void unownedCell_hidesInfo() throws Exception {
        mvc.perform(get("/api/play/boards/" + boardA).header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cells.length()").value(9))
                .andExpect(jsonPath("$.cells[0].owned").value(false))
                .andExpect(jsonPath("$.cells[0].info").doesNotExist());
    }

    @Test
    void ownedCell_showsInfo_andBingoLines() throws Exception {
        TestBoards.own(jdbc, memberId, boardA, 0, 1, 2);
        mvc.perform(get("/api/play/boards/" + boardA).header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cells[0].owned").value(true))
                .andExpect(jsonPath("$.cells[0].count").value(1))
                .andExpect(jsonPath("$.cells[0].info.title").value("정보0"))
                .andExpect(jsonPath("$.bingoLines[0]").value(0))
                .andExpect(jsonPath("$.completed").value(false));
        mvc.perform(get("/api/play/me").header("Authorization", bearer()))
                .andExpect(jsonPath("$.boards[0].owned").value(3))
                .andExpect(jsonPath("$.boards[0].bingoLines[0]").value(0));
    }

    @Test
    void otherSitesBoard_404() throws Exception {
        mvc.perform(get("/api/play/boards/" + otherSiteBoard).header("Authorization", bearer()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("BOARD_NOT_FOUND"));
        mvc.perform(put("/api/play/active-board").header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"boardId\":" + otherSiteBoard + "}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void selectActiveBoard_thenDrawUsesIt() throws Exception {
        mvc.perform(put("/api/play/active-board").header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"boardId\":" + boardB + "}"))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/play/draw").header("Authorization", bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"requestId\":\"req-board-0001\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.boardId").value(boardB));
        assertThat(jdbc.queryForObject("select active_board_id from member where id=?", Long.class, memberId))
                .isEqualTo(boardB);
    }
}
