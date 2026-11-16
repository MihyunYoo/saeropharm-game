package com.saeropharm.game.console;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestBuilders.formLogin;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.site.SiteApiKeys;
import com.saeropharm.game.support.TestSites;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ConsoleSiteControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    PasswordEncoder encoder;

    static AdminPrincipal superAdmin() {
        return new AdminPrincipal("root", "x", null, true);
    }

    static AdminPrincipal siteAdmin(String siteId) {
        return new AdminPrincipal("ops", "x", siteId, true);
    }

    @BeforeEach
    void setUp() {
        TestSites.insertDefaultSites(jdbc);
    }

    @Test
    void anonymous_redirectsToLogin() throws Exception {
        mvc.perform(get("/console/sites")).andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrlPattern("**/console/login"));
    }

    @Test
    void formLogin_withDbUser_succeeds() throws Exception {
        jdbc.update("insert into admin_user(username, password_hash, site_id, active) values ('boss', ?, null, true)",
                encoder.encode("pw-1234"));
        mvc.perform(formLogin("/console/login").user("boss").password("pw-1234"))
                .andExpect(redirectedUrl("/console/sites"));
        mvc.perform(formLogin("/console/login").user("boss").password("wrong"))
                .andExpect(redirectedUrl("/console/login?error"));
    }

    @Test
    void super_createsSite_showsKeyOnce_storesHashOnly() throws Exception {
        String html = mvc.perform(post("/console/sites").with(user(superAdmin())).with(csrf())
                        .param("id", "new-site").param("name", "새 사이트").param("allowedIps", "")
                        .param("allowedOrigins", "https://shop.example"))
                .andExpect(status().isOk())
                .andExpect(content().string(Matchers.containsString("sk_")))
                .andReturn().getResponse().getContentAsString();
        Matcher m = Pattern.compile("(sk_[A-Za-z0-9_-]{20,})").matcher(html);
        assertThat(m.find()).isTrue();
        String hash = jdbc.queryForObject("select api_key_hash from site where id='new-site'", String.class);
        assertThat(hash).isEqualTo(SiteApiKeys.hash(m.group(1)));
        assertThat(hash).doesNotStartWith("sk_");
    }

    @Test
    void siteAdmin_cannotCreateSite_403() throws Exception {
        mvc.perform(post("/console/sites").with(user(siteAdmin(TestSites.SITE))).with(csrf())
                        .param("id", "x-site").param("name", "x"))
                .andExpect(status().isForbidden());
    }

    @Test
    void siteAdmin_cannotSeeOtherSite_403() throws Exception {
        mvc.perform(get("/console/sites/" + TestSites.OTHER_SITE + "/settings").with(user(siteAdmin(TestSites.SITE))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/console/sites/" + TestSites.SITE + "/settings").with(user(siteAdmin(TestSites.SITE))))
                .andExpect(status().isOk());
    }

    @Test
    void rotateKey_changesHash() throws Exception {
        String before = jdbc.queryForObject("select api_key_hash from site where id=?", String.class, TestSites.SITE);
        mvc.perform(post("/console/sites/" + TestSites.SITE + "/rotate-key").with(user(superAdmin())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(content().string(Matchers.containsString("sk_")));
        String after = jdbc.queryForObject("select api_key_hash from site where id=?", String.class, TestSites.SITE);
        assertThat(after).isNotEqualTo(before);
    }
}
