package com.saeropharm.game.console;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.settings.SettingsService;
import com.saeropharm.game.support.TestSites;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ConsoleSettingsControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    SettingsService settings;

    @BeforeEach
    void setUp() {
        TestSites.insertDefaultSites(jdbc);
    }

    @Test
    void settingsPage_showsKeysAndValues() throws Exception {
        mvc.perform(get("/console/sites/" + TestSites.SITE + "/settings")
                        .with(user(ConsoleSiteControllerTest.superAdmin())))
                .andExpect(status().isOk())
                .andExpect(content().string(Matchers.containsString("pity.newCellAfterDuplicates")))
                .andExpect(content().string(Matchers.containsString("site.open")));
    }

    @Test
    void settings_save_writesAudit() throws Exception {
        mvc.perform(post("/console/sites/" + TestSites.SITE + "/settings")
                        .with(user(ConsoleSiteControllerTest.superAdmin())).with(csrf())
                        .param("site.open", "true").param("weight.common", "70"))
                .andExpect(status().is3xxRedirection());
        assertThat(settings.get(TestSites.SITE).open()).isTrue();
        assertThat(settings.get(TestSites.SITE).weightCommon()).isEqualTo(70);
        assertThat(jdbc.queryForObject("select count(*) from setting_audit where site_id=? and changed_by='root'",
                Integer.class, TestSites.SITE)).isEqualTo(2);
    }

    @Test
    void settings_invalidValue_showsError_noChange() throws Exception {
        mvc.perform(post("/console/sites/" + TestSites.SITE + "/settings")
                        .with(user(ConsoleSiteControllerTest.superAdmin())).with(csrf())
                        .param("weight.common", "abc"))
                .andExpect(status().isOk())
                .andExpect(content().string(Matchers.containsString("설정 값이 올바르지 않습니다")));
        assertThat(settings.get(TestSites.SITE).weightCommon()).isEqualTo(75);
    }

    @Test
    void post_withoutCsrf_403() throws Exception {
        mvc.perform(post("/console/sites/" + TestSites.SITE + "/settings")
                        .with(user(ConsoleSiteControllerTest.superAdmin()))
                        .param("site.open", "true"))
                .andExpect(status().isForbidden());
    }
}
