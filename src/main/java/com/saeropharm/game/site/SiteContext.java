package com.saeropharm.game.site;

import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

/** 현재 요청의 인증된 사이트. {@link SiteAuthFilter}가 설정한다. */
public final class SiteContext {

    static final String ATTR = SiteContext.class.getName();

    private SiteContext() {
    }

    public static Site current() {
        RequestAttributes attrs = RequestContextHolder.currentRequestAttributes();
        Site site = (Site) attrs.getAttribute(ATTR, RequestAttributes.SCOPE_REQUEST);
        if (site == null) {
            throw new IllegalStateException("인증된 사이트가 없습니다.");
        }
        return site;
    }
}
