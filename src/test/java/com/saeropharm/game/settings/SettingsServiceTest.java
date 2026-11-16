package com.saeropharm.game.settings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.support.TestSites;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class SettingsServiceTest {

    @Autowired
    SettingsService settings;

    @Autowired
    JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        TestSites.insertDefaultSites(jdbc);
    }

    @Test
    void defaults_whenNoRows() {
        SiteSettings s = settings.get(TestSites.SITE);
        assertThat(s.attendanceChances()).isEqualTo(1);
        assertThat(s.browseChances()).isEqualTo(1);
        assertThat(s.orderChances()).isEqualTo(1);
        assertThat(s.orderEventEnabled()).isFalse();
        assertThat(s.open()).isFalse();
        assertThat(s.weightCommon()).isEqualTo(75);
        assertThat(s.weightRare()).isEqualTo(22);
        assertThat(s.weightLegend()).isEqualTo(3);
        assertThat(s.pityNewCellAfterDuplicates()).isEqualTo(10);
        assertThat(s.pityRareWithin()).isEqualTo(10);
        assertThat(s.newCellProbStart()).isEqualTo(0.30);
        assertThat(s.newCellProbEnd()).isEqualTo(0.05);
    }

    @Test
    void update_changesValue_andWritesAudit() {
        settings.update(TestSites.SITE, "weight.common", "70", "admin");
        assertThat(settings.get(TestSites.SITE).weightCommon()).isEqualTo(70);
        assertThat(jdbc.queryForObject(
                "select count(*) from setting_audit where site_id=? and setting_key='weight.common' and new_value='70'",
                Integer.class, TestSites.SITE)).isEqualTo(1);
    }

    @Test
    void update_unknownKey_400() {
        assertThatThrownBy(() -> settings.update(TestSites.SITE, "nope", "1", "admin"))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("SETTING_INVALID");
    }

    @Test
    void update_weightNotInteger_400() {
        assertThatThrownBy(() -> settings.update(TestSites.SITE, "weight.rare", "abc", "admin"))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("SETTING_INVALID");
    }

    @Test
    void update_probabilityOutOfRange_400() {
        assertThatThrownBy(() -> settings.update(TestSites.SITE, "pacing.newCellProbStart", "1.5", "admin"))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("SETTING_INVALID");
    }
}
