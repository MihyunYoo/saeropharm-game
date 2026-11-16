package com.saeropharm.game.console;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.support.TestBoards;
import com.saeropharm.game.support.TestSites;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ConsoleBoardControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    static final AdminPrincipal ADMIN = new AdminPrincipal("ops", "x", TestSites.SITE, true);

    @BeforeEach
    void setUp() {
        TestSites.insertDefaultSites(jdbc);
    }

    private long createBoard(String code) throws Exception {
        mvc.perform(post("/console/sites/" + TestSites.SITE + "/boards").with(user(ADMIN)).with(csrf())
                        .param("code", code).param("name", "새 판").param("sortOrder", "5"))
                .andExpect(status().is3xxRedirection());
        return jdbc.queryForObject("select id from board where site_id=? and code=?", Long.class, TestSites.SITE, code);
    }

    @Test
    void board_createIsInactive_andActivateWithEmptyCell_rejected() throws Exception {
        long id = createBoard("winter");
        assertThat(jdbc.queryForObject("select active from board where id=?", Boolean.class, id)).isFalse();
        mvc.perform(post("/console/sites/" + TestSites.SITE + "/boards/" + id + "/active").with(user(ADMIN))
                        .with(csrf()).param("active", "true"))
                .andExpect(status().isOk())
                .andExpect(content().string(Matchers.containsString("9칸을 모두 채워야")));
        assertThat(jdbc.queryForObject("select active from board where id=?", Boolean.class, id)).isFalse();
    }

    @Test
    void board_saveCellWithImage_storesUrl_andInfo() throws Exception {
        long id = createBoard("spring");
        mvc.perform(multipart("/console/sites/" + TestSites.SITE + "/boards/" + id + "/cells/4")
                        .file(new MockMultipartFile("image", "c.png", "image/png", new byte[] {9, 9}))
                        .param("name", "황금 새로").param("rarity", "LEGEND").param("tint", "#F2B705")
                        .param("infoTitle", "제목").param("infoBody", "본문")
                        .with(user(ADMIN)).with(csrf()))
                .andExpect(status().is3xxRedirection());
        assertThat(jdbc.queryForObject("select image_url from board_cell where board_id=? and pos=4", String.class, id))
                .contains("/media/");
        assertThat(jdbc.queryForObject("select info_title from board_cell where board_id=? and pos=4", String.class, id))
                .isEqualTo("제목");
    }

    @Test
    void board_fullBoard_canActivate() throws Exception {
        long id = TestBoards.insertStandardBoard(jdbc, TestSites.SITE, "full", 3);
        jdbc.update("update board set active=false where id=?", id);
        mvc.perform(post("/console/sites/" + TestSites.SITE + "/boards/" + id + "/active").with(user(ADMIN))
                        .with(csrf()).param("active", "true"))
                .andExpect(status().is3xxRedirection());
        assertThat(jdbc.queryForObject("select active from board where id=?", Boolean.class, id)).isTrue();
    }

    @Test
    void board_otherSitesBoard_403() throws Exception {
        long other = TestBoards.insertStandardBoard(jdbc, TestSites.OTHER_SITE, "o", 1);
        mvc.perform(get("/console/sites/" + TestSites.OTHER_SITE + "/boards/" + other).with(user(ADMIN)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/console/sites/" + TestSites.SITE + "/boards/" + other).with(user(ADMIN)))
                .andExpect(status().isNotFound());
    }

    @Test
    void rewards_saveRule_upserts() throws Exception {
        mvc.perform(post("/console/sites/" + TestSites.SITE + "/rewards").with(user(ADMIN)).with(csrf())
                        .param("code", "BINGO_LINE").param("label", "반품무료배송쿠폰 1장").param("active", "true"))
                .andExpect(status().is3xxRedirection());
        mvc.perform(post("/console/sites/" + TestSites.SITE + "/rewards").with(user(ADMIN)).with(csrf())
                        .param("code", "BINGO_LINE").param("label", "쿠폰 2장").param("active", "false"))
                .andExpect(status().is3xxRedirection());
        assertThat(jdbc.queryForObject("select label from reward_rule where site_id=? and reward_code='BINGO_LINE'",
                String.class, TestSites.SITE)).isEqualTo("쿠폰 2장");
        mvc.perform(get("/console/sites/" + TestSites.SITE + "/rewards").with(user(ADMIN)))
                .andExpect(status().isOk())
                .andExpect(content().string(Matchers.containsString("CLAW_LEGEND")));
    }

    @Test
    void simulator_rendersMedianDays() throws Exception {
        mvc.perform(get("/console/sites/" + TestSites.SITE + "/settings?simulate=true").with(user(ADMIN)))
                .andExpect(status().isOk())
                .andExpect(content().string(Matchers.containsString("판 완성까지 중앙값")));
    }
}
