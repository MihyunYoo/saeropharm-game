package com.saeropharm.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class SchemaTest {

    static final List<String> TABLES = List.of(
            "site", "site_setting", "setting_audit", "member", "used_jti", "board", "board_cell",
            "member_cell", "pity_counter", "daily_chance", "draw_log", "reward_rule", "reward_event",
            "ad_creative", "ad_stat", "site_event", "admin_user", "ranking_score");

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void allTablesExist() {
        List<String> found = jdbc.queryForList(
                "select lower(table_name) from information_schema.tables where lower(table_schema) in ('public','gametest')",
                String.class);
        assertThat(found).containsAll(TABLES);
    }

    @Test
    void member_siteAndUserKey_unique() {
        String sql = "insert into member(site_id, user_key, display_name, rank_excluded, created_at, last_seen_at) "
                + "values ('s1','u1','약국',false,current_timestamp,current_timestamp)";
        jdbc.update(sql);
        assertThatThrownBy(() -> jdbc.update(sql)).isInstanceOf(DuplicateKeyException.class);
    }
}
