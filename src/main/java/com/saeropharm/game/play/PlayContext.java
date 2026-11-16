package com.saeropharm.game.play;

import com.saeropharm.game.token.PlayClaims;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

/** 현재 요청의 플레이 사용자. {@link PlayAuthFilter}가 설정한다. */
public final class PlayContext {

    static final String ATTR = PlayContext.class.getName();

    private PlayContext() {
    }

    public static PlayClaims current() {
        RequestAttributes attrs = RequestContextHolder.currentRequestAttributes();
        PlayClaims claims = (PlayClaims) attrs.getAttribute(ATTR, RequestAttributes.SCOPE_REQUEST);
        if (claims == null) {
            throw new IllegalStateException("인증된 플레이 사용자가 없습니다.");
        }
        return claims;
    }
}
