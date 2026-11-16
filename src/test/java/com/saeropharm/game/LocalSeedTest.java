package com.saeropharm.game;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:seedtest;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "spring.flyway.locations=classpath:db/migration,classpath:db/seed"})
@ActiveProfiles("test")
class LocalSeedTest {

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void seed_createsSiteBoardsCellsRules() {
        assertThat(jdbc.queryForObject("select count(*) from board where site_id='saeropharm'", Integer.class)).isEqualTo(4);
        assertThat(jdbc.queryForObject("select count(*) from board_cell", Integer.class)).isEqualTo(36);
        assertThat(jdbc.queryForObject("select count(*) from reward_rule where active=true", Integer.class)).isEqualTo(8);
        assertThat(jdbc.queryForObject(
                "select count(*) from board_cell where rarity='LEGEND' and pos=4", Integer.class)).isEqualTo(4);
    }
}
