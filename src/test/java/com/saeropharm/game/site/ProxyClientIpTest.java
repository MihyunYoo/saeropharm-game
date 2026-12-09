package com.saeropharm.game.site;

import static org.assertj.core.api.Assertions.assertThat;

import com.saeropharm.game.support.TestSites;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** 실제 톰캣으로 띄워, 프록시가 붙인 X-Forwarded-For가 사이트 IP 허용 목록에 쓰이는지 본다. */
class ProxyClientIpTest {

    static final String SITE = "site-proxy";
    static final String KEY = "sk_test_site_proxy_key_00000000000000000000";
    static final String CLIENT = "203.0.113.7";

    @TestConfiguration
    static class PingConfig {
        @RestController
        static class ProxyPing {
            @GetMapping("/v1/proxy-ping")
            String ping() {
                return SiteContext.current().id();
            }
        }
    }

    abstract static class Base {
        @Autowired
        TestRestTemplate rest;

        @Autowired
        JdbcTemplate jdbc;

        @BeforeEach
        void site() {
            TestSites.insertSite(jdbc, SITE, KEY, CLIENT, true);
        }

        @AfterEach
        void clean() {
            jdbc.update("delete from site where id = ?", SITE);
        }

        int call(String forwardedFor) {
            HttpHeaders h = new HttpHeaders();
            h.set("Authorization", TestSites.bearer(KEY));
            if (forwardedFor != null) h.set("X-Forwarded-For", forwardedFor);
            return rest.exchange("/v1/proxy-ping", HttpMethod.GET, new HttpEntity<>(h), String.class)
                    .getStatusCode().value();
        }
    }

    @Nested
    @SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
    @ActiveProfiles("test")
    @Import(PingConfig.class)
    class 믿을수있는_프록시_뒤 extends Base {
        @Test
        void 프록시가_알려준_방문자_IP로_허용목록을_본다() {
            assertThat(call(CLIENT)).isEqualTo(200);
            // 방문자가 앞에 가짜 IP를 끼워 넣어도, 프록시가 맨 뒤에 붙인 실제 IP를 쓴다
            assertThat(call("198.51.100.1, " + CLIENT)).isEqualTo(200);
            assertThat(call(CLIENT + ", 198.51.100.1")).isEqualTo(403);
            assertThat(call(null)).isEqualTo(403);
        }
    }

    @Nested
    @SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
            properties = "server.tomcat.remoteip.internal-proxies=10\\.9\\.9\\.9")
    @ActiveProfiles("test")
    @Import(PingConfig.class)
    class 믿지않는_곳에서_온_헤더 extends Base {
        @Test
        void 프록시가_아닌_곳이_보낸_X_Forwarded_For는_무시한다() {
            assertThat(call(CLIENT)).isEqualTo(403);
        }
    }
}
