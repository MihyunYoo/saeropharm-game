package com.saeropharm.game.console;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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
class ConsoleAdControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    static final AdminPrincipal ADMIN = new AdminPrincipal("ops", "x", TestSites.SITE, true);

    @BeforeEach
    void setUp() {
        TestSites.insertDefaultSites(jdbc);
    }

    @Test
    void ad_createAndList_showsStats_andRxWarning() throws Exception {
        mvc.perform(multipart("/console/sites/" + TestSites.SITE + "/ads")
                        .file(new MockMultipartFile("image", "p.png", "image/png", new byte[] {1}))
                        .param("title", "오늘의 상품").param("subtitle", "○○정").param("linkUrl", "https://shop/p/1")
                        .param("category", "RX").param("startAt", "2026-11-01T00:00").param("endAt", "2026-12-31T23:59")
                        .param("priority", "1").param("active", "true")
                        .with(user(ADMIN)).with(csrf()))
                .andExpect(status().is3xxRedirection());
        long id = jdbc.queryForObject("select id from ad_creative where site_id=?", Long.class, TestSites.SITE);
        jdbc.update("insert into ad_stat(creative_id, stat_date, impressions, clicks) values (?, date '2026-11-11', 12, 3)",
                id);
        mvc.perform(get("/console/sites/" + TestSites.SITE + "/ads").with(user(ADMIN)))
                .andExpect(status().isOk())
                .andExpect(content().string(Matchers.containsString("오늘의 상품")))
                .andExpect(content().string(Matchers.containsString("12")))
                .andExpect(content().string(Matchers.containsString("전문의약품 노출은 법무 확인 후")));
    }

    @Test
    void ad_invalidLink_rejected() throws Exception {
        mvc.perform(multipart("/console/sites/" + TestSites.SITE + "/ads")
                        .param("title", "x").param("imageUrl", "/i.png").param("linkUrl", "javascript:alert(1)")
                        .param("category", "OTC").param("startAt", "2026-11-01T00:00").param("endAt", "2026-12-31T23:59")
                        .param("priority", "1").param("active", "true")
                        .with(user(ADMIN)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(content().string(Matchers.containsString("이동 주소는 http(s)")));
        assertThat(jdbc.queryForObject("select count(*) from ad_creative where site_id=?", Integer.class,
                TestSites.SITE)).isZero();
    }

    @Test
    void rewardEvents_listRenders() throws Exception {
        mvc.perform(get("/console/sites/" + TestSites.SITE + "/reward-events").with(user(ADMIN)))
                .andExpect(status().isOk())
                .andExpect(content().string(Matchers.containsString("리워드 이벤트")));
    }
}
