package com.saeropharm.game.support;

import com.saeropharm.game.site.SiteApiKeys;
import org.springframework.jdbc.core.JdbcTemplate;

/** 테스트용 사이트·회원 준비 도우미. */
public final class TestSites {

    public static final String SITE = "site-a";
    public static final String KEY = "sk_test_site_a_key_000000000000000000000000";
    public static final String OTHER_SITE = "site-b";
    public static final String OTHER_KEY = "sk_test_site_b_key_000000000000000000000000";

    private TestSites() {
    }

    public static void insertSite(JdbcTemplate jdbc, String id, String key, String allowedIps, boolean active) {
        jdbc.update("insert into site(id, name, api_key_hash, allowed_ips, active) values (?,?,?,?,?)",
                id, id, SiteApiKeys.hash(key), allowedIps, active);
    }

    public static void insertDefaultSites(JdbcTemplate jdbc) {
        insertSite(jdbc, SITE, KEY, null, true);
        insertSite(jdbc, OTHER_SITE, OTHER_KEY, null, true);
    }

    public static String bearer(String key) {
        return "Bearer " + key;
    }
}
