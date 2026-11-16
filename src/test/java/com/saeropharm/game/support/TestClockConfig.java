package com.saeropharm.game.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** 통합 테스트에서 시간을 고정·이동하기 위한 Clock. */
@TestConfiguration
public class TestClockConfig {

    @Bean
    @Primary
    public MutableClock testClock() {
        return MutableClock.seoul("2026-11-11T10:00:00+09:00");
    }
}
