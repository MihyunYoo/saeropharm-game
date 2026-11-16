package com.saeropharm.game.launch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.saeropharm.game.support.TestSites;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class LaunchControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        TestSites.insertDefaultSites(jdbc);
    }

    private org.springframework.test.web.servlet.ResultActions launch(String body) throws Exception {
        return mvc.perform(post("/v1/launch").header("Authorization", TestSites.bearer(TestSites.KEY))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @Test
    void launch_createsMemberAndReturnsToken() throws Exception {
        launch("{\"userKey\":\"m-1001\",\"displayName\":\"새로*약국\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isString())
                .andExpect(jsonPath("$.expiresIn").value(120));
        assertThat(jdbc.queryForObject("select count(*) from member where site_id=? and user_key='m-1001'",
                Integer.class, TestSites.SITE)).isEqualTo(1);
    }

    @Test
    void launch_sameUserKeyTwice_updatesDisplayName_singleRow() throws Exception {
        launch("{\"userKey\":\"m-1001\",\"displayName\":\"처음\"}").andExpect(status().isOk());
        launch("{\"userKey\":\"m-1001\",\"displayName\":\"바뀜\",\"rankExcluded\":true}").andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select count(*) from member where user_key='m-1001'", Integer.class))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("select display_name from member where user_key='m-1001'", String.class))
                .isEqualTo("바뀜");
        assertThat(jdbc.queryForObject("select rank_excluded from member where user_key='m-1001'", Boolean.class))
                .isTrue();
    }

    @Test
    void launch_invalidUserKey_400() throws Exception {
        launch("{\"userKey\":\"a b\",\"displayName\":\"x\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION"));
    }

    @Test
    void launch_sameUserKeyOnOtherSite_isSeparateMember() throws Exception {
        launch("{\"userKey\":\"m-1001\",\"displayName\":\"A\"}").andExpect(status().isOk());
        mvc.perform(post("/v1/launch").header("Authorization", TestSites.bearer(TestSites.OTHER_KEY))
                .contentType(MediaType.APPLICATION_JSON).content("{\"userKey\":\"m-1001\",\"displayName\":\"B\"}"))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select count(*) from member where user_key='m-1001'", Integer.class))
                .isEqualTo(2);
    }
}
