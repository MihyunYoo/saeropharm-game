package com.saeropharm.game.console;

import com.saeropharm.game.site.Site;
import com.saeropharm.game.site.SiteMapper;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

/** 콘솔 권한 확인: 사이트 관리자는 자기 사이트만. */
@Component
public class ConsoleAccess {

    private final SiteMapper sites;

    public ConsoleAccess(SiteMapper sites) {
        this.sites = sites;
    }

    public Site requireSite(AdminPrincipal admin, String siteId) {
        if (admin == null || !admin.canAccess(siteId)) {
            throw new AccessDeniedException("이 사이트에 접근할 수 없습니다.");
        }
        Site site = sites.findById(siteId);
        if (site == null) {
            throw new AccessDeniedException("사이트가 없습니다.");
        }
        return site;
    }

    public void requireSuper(AdminPrincipal admin) {
        if (admin == null || !admin.isSuper()) {
            throw new AccessDeniedException("전체 관리자만 할 수 있습니다.");
        }
    }
}
