package com.saeropharm.game.play;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.common.JsonErrors;
import com.saeropharm.game.token.PlayClaims;
import com.saeropharm.game.token.TokenService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.web.filter.OncePerRequestFilter;

/** {@code /api/play/**}를 플레이 토큰(Bearer)으로 인증한다. 세션 교환 주소는 제외. */
public class PlayAuthFilter extends OncePerRequestFilter {

    static final String SESSION_PATH = "/api/play/session";

    private final TokenService tokens;

    public PlayAuthFilter(TokenService tokens) {
        this.tokens = tokens;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return SESSION_PATH.equals(request.getRequestURI());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) {
            JsonErrors.write(response, 401, "PLAY_AUTH_REQUIRED", "플레이 토큰이 필요합니다.");
            return;
        }
        PlayClaims claims;
        try {
            claims = tokens.verifyPlay(header.substring(7).trim());
        } catch (ApiException e) {
            JsonErrors.write(response, e.status().value(), e.code(), e.getMessage());
            return;
        }
        request.setAttribute(PlayContext.ATTR, claims);
        chain.doFilter(request, response);
    }
}
