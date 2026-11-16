package com.saeropharm.game.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** 실행 토큰 발급 → 플레이 세션 교환까지의 공통 흐름. */
public final class PlayFlow {

    private static final ObjectMapper JSON = new ObjectMapper();

    private PlayFlow() {
    }

    public static String launchToken(MockMvc mvc, String siteKey, String userKey) throws Exception {
        String body = mvc.perform(post("/v1/launch").header("Authorization", "Bearer " + siteKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userKey\":\"" + userKey + "\",\"displayName\":\"테스트약국\"}"))
                .andReturn().getResponse().getContentAsString();
        return JSON.readTree(body).get("token").asText();
    }

    public static String playToken(MockMvc mvc, String siteKey, String userKey) throws Exception {
        String launch = launchToken(mvc, siteKey, userKey);
        String body = mvc.perform(post("/api/play/session").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"launchToken\":\"" + launch + "\"}"))
                .andReturn().getResponse().getContentAsString();
        JsonNode node = JSON.readTree(body);
        return node.get("playToken").asText();
    }
}
