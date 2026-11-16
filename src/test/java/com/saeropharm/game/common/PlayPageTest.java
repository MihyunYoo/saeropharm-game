package com.saeropharm.game.common;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PlayPageTest {

    @Autowired
    MockMvc mvc;

    @Test
    void playRoot_forwardsToIndex_andCanBeFramed() throws Exception {
        mvc.perform(get("/play/"))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/play/index.html"))
                .andExpect(header().doesNotExist("X-Frame-Options"));
    }
}
