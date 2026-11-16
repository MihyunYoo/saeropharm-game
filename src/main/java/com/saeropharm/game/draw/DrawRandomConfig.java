package com.saeropharm.game.draw;

import java.security.SecureRandom;
import java.util.random.RandomGenerator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class DrawRandomConfig {

    /** 뽑기 결과용 난수. SecureRandom은 스레드 안전하고 예측이 어렵다. */
    @Bean
    public RandomGenerator drawRandom() {
        return new SecureRandom();
    }
}
