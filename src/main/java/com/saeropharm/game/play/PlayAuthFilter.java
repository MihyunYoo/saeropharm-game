package com.saeropharm.game.play;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.common.JsonErrors;
import com.saeropharm.game.site.Site;
import com.saeropharm.game.site.SiteMapper;
import com.saeropharm.game.token.PlayClaims;
import com.saeropharm.game.token.TokenService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * {@code /api/play/**}를 플레이 토큰(Bearer)으로 인증한다. 세션 교환 주소는 제외.
 * 사이트가 비활성화되면 이미 발급된 플레이 토큰도 즉시 막는다(긴급 차단).
 */
public class PlayAuthFilter extends OncePerRequestFilter {

    static final String SESSION_PATH = "/api/play/session";

    private final TokenService tokens;
    private final SiteMapper sites;

    public PlayAuthFilter(TokenService tokens, SiteMapper sites) {
        this.tokens = tokens;
        this.sites = sites;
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
        Site site = sites.findById(claims.siteId());
        if (site == null || !site.active()) {
            JsonErrors.write(response, 403, "SITE_INACTIVE", "비활성화된 사이트입니다.");
            return;
        }
        request.setAttribute(PlayContext.ATTR, claims);
        chain.doFilter(request, response);
    }
}
