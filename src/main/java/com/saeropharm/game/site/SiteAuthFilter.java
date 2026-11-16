package com.saeropharm.game.site;

import com.saeropharm.game.common.JsonErrors;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Arrays;
import org.springframework.web.filter.OncePerRequestFilter;

/** {@code /v1/**} 요청을 사이트 API 키로 인증한다. 스프링 빈으로 등록하지 않는다(보안 체인 전용). */
public class SiteAuthFilter extends OncePerRequestFilter {

    private final SiteMapper siteMapper;

    public SiteAuthFilter(SiteMapper siteMapper) {
        this.siteMapper = siteMapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) {
            JsonErrors.write(response, 401, "SITE_AUTH_REQUIRED", "사이트 API 키가 필요합니다.");
            return;
        }
        Site site = siteMapper.findByApiKeyHash(SiteApiKeys.hash(header.substring(7).trim()));
        if (site == null) {
            JsonErrors.write(response, 401, "SITE_AUTH_INVALID", "사이트 API 키가 올바르지 않습니다.");
            return;
        }
        if (!site.active()) {
            JsonErrors.write(response, 403, "SITE_INACTIVE", "비활성화된 사이트입니다.");
            return;
        }
        if (!ipAllowed(site.allowedIps(), request.getRemoteAddr())) {
            JsonErrors.write(response, 403, "SITE_IP_DENIED", "허용되지 않은 IP입니다.");
            return;
        }
        request.setAttribute(SiteContext.ATTR, site);
        chain.doFilter(request, response);
    }

    static boolean ipAllowed(String allowedIps, String remote) {
        if (allowedIps == null || allowedIps.isBlank()) {
            return true;
        }
        return Arrays.stream(allowedIps.split(",")).map(String::trim).anyMatch(ip -> ip.equals(remote));
    }
}
