package com.saeropharm.game.site;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.support.TestSites;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@Import(SiteAuthFilterTest.PingConfig.class)
class SiteAuthFilterTest {

    @TestConfiguration
    static class PingConfig {
        @RestController
        static class PingController {
            @GetMapping("/v1/ping")
            String ping() {
                return SiteContext.current().id();
            }
        }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        TestSites.insertDefaultSites(jdbc);
        TestSites.insertSite(jdbc, "inactive", "sk_inactive_key_00000000000000000000000000", null, false);
        TestSites.insertSite(jdbc, "iplocked", "sk_iplocked_key_00000000000000000000000000", "10.0.0.1", true);
    }

    @Test
    void noHeader_401() throws Exception {
        mvc.perform(get("/v1/ping")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("SITE_AUTH_REQUIRED"));
    }

    @Test
    void wrongKey_401() throws Exception {
        mvc.perform(get("/v1/ping").header("Authorization", "Bearer sk_nope"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("SITE_AUTH_INVALID"));
    }

    @Test
    void inactiveSite_403() throws Exception {
        mvc.perform(get("/v1/ping").header("Authorization", "Bearer sk_inactive_key_00000000000000000000000000"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SITE_INACTIVE"));
    }

    @Test
    void ipNotAllowed_403() throws Exception {
        mvc.perform(get("/v1/ping").header("Authorization", "Bearer sk_iplocked_key_00000000000000000000000000"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SITE_IP_DENIED"));
    }

    @Test
    void validKey_200_withSiteId() throws Exception {
        mvc.perform(get("/v1/ping").header("Authorization", TestSites.bearer(TestSites.KEY)))
                .andExpect(status().isOk())
                .andExpect(content().string(TestSites.SITE));
    }
}
