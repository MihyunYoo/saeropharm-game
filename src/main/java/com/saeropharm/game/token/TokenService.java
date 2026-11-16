package com.saeropharm.game.token;

import com.saeropharm.game.common.ApiException;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/** 실행 토큰(120초, 1회용)과 플레이 토큰(8시간) 발급·검증. */
@Service
public class TokenService {

    static final Duration LAUNCH_TTL = Duration.ofSeconds(120);
    static final Duration PLAY_TTL = Duration.ofHours(8);
    private static final String TYP = "typ";

    private final SecretKey key;
    private final Clock clock;
    private final UsedJtiMapper usedJti;

    public TokenService(@Value("${game.jwt.secret}") String secret, Clock clock, UsedJtiMapper usedJti) {
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("game.jwt.secret(GAME_JWT_SECRET)은 32바이트 이상이어야 합니다.");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.clock = clock;
        this.usedJti = usedJti;
    }

    public String issueLaunch(String siteId, String userKey, String game) {
        Instant now = clock.instant();
        return Jwts.builder()
                .id(UUID.randomUUID().toString())
                .subject(userKey)
                .claim(TYP, "launch")
                .claim("site", siteId)
                .claim("game", game)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(LAUNCH_TTL)))
                .signWith(key)
                .compact();
    }

    public LaunchClaims consumeLaunch(String token) {
        Claims c = parse(token, "launch");
        Instant exp = c.getExpiration().toInstant();
        try {
            usedJti.insert(c.getId(), exp);
        } catch (DuplicateKeyException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "TOKEN_REUSED", "이미 사용된 실행 토큰입니다.");
        }
        return new LaunchClaims(c.get("site", String.class), c.getSubject(), c.get("game", String.class),
                c.getId(), exp);
    }

    public String issuePlay(String siteId, long memberId) {
        Instant now = clock.instant();
        return Jwts.builder()
                .subject(Long.toString(memberId))
                .claim(TYP, "play")
                .claim("site", siteId)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(PLAY_TTL)))
                .signWith(key)
                .compact();
    }

    public PlayClaims verifyPlay(String token) {
        Claims c = parse(token, "play");
        return new PlayClaims(c.get("site", String.class), Long.parseLong(c.getSubject()),
                c.getExpiration().toInstant());
    }

    public long playTtlSeconds() {
        return PLAY_TTL.toSeconds();
    }

    public long launchTtlSeconds() {
        return LAUNCH_TTL.toSeconds();
    }

    private Claims parse(String token, String expectedType) {
        Claims c;
        try {
            c = Jwts.parser().verifyWith(key).clock(() -> Date.from(clock.instant())).build()
                    .parseSignedClaims(token).getPayload();
        } catch (ExpiredJwtException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "TOKEN_EXPIRED", "토큰이 만료되었습니다.");
        } catch (JwtException | IllegalArgumentException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "TOKEN_INVALID", "토큰이 올바르지 않습니다.");
        }
        if (!expectedType.equals(c.get(TYP, String.class))) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "TOKEN_INVALID", "토큰 종류가 올바르지 않습니다.");
        }
        return c;
    }
}
