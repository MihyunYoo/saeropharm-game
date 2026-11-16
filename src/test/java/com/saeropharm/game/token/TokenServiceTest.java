package com.saeropharm.game.token;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.support.MutableClock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;

class TokenServiceTest {

    static class FakeJtiMapper implements UsedJtiMapper {
        final Set<String> used = new HashSet<>();

        @Override
        public void insert(String jti, Instant expiresAt) {
            if (!used.add(jti)) {
                throw new DuplicateKeyException(jti);
            }
        }

        @Override
        public int deleteExpired(Instant now) {
            return 0;
        }
    }

    MutableClock clock;
    TokenService tokens;

    @BeforeEach
    void setUp() {
        clock = MutableClock.seoul("2026-11-11T10:00:00+09:00");
        tokens = new TokenService("test-secret-0123456789abcdef0123456789abcdef", clock, new FakeJtiMapper());
    }

    @Test
    void launch_roundTrip() {
        String t = tokens.issueLaunch("site-a", "user-1", "claw");
        LaunchClaims c = tokens.consumeLaunch(t);
        assertThat(c.siteId()).isEqualTo("site-a");
        assertThat(c.userKey()).isEqualTo("user-1");
        assertThat(c.game()).isEqualTo("claw");
    }

    @Test
    void launch_reuse_throwsTokenReused() {
        String t = tokens.issueLaunch("site-a", "user-1", "claw");
        tokens.consumeLaunch(t);
        assertThatThrownBy(() -> tokens.consumeLaunch(t))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("TOKEN_REUSED");
    }

    @Test
    void launch_expired_throwsTokenExpired() {
        String t = tokens.issueLaunch("site-a", "user-1", "claw");
        clock.advance(Duration.ofSeconds(121));
        assertThatThrownBy(() -> tokens.consumeLaunch(t))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("TOKEN_EXPIRED");
    }

    @Test
    void launch_tampered_throwsTokenInvalid() {
        String t = tokens.issueLaunch("site-a", "user-1", "claw");
        String tampered = t.substring(0, t.length() - 2) + (t.endsWith("A") ? "BB" : "AA");
        assertThatThrownBy(() -> tokens.consumeLaunch(tampered))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("TOKEN_INVALID");
    }

    @Test
    void playToken_cannotBeUsedAsLaunchToken() {
        String play = tokens.issuePlay("site-a", 7L);
        assertThatThrownBy(() -> tokens.consumeLaunch(play))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("TOKEN_INVALID");
    }

    @Test
    void play_roundTrip_andExpiresAfter8h() {
        String play = tokens.issuePlay("site-a", 7L);
        assertThat(tokens.verifyPlay(play).memberId()).isEqualTo(7L);
        clock.advance(Duration.ofHours(8).plusSeconds(1));
        assertThatThrownBy(() -> tokens.verifyPlay(play))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("TOKEN_EXPIRED");
    }
}
