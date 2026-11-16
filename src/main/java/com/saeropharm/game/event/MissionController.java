package com.saeropharm.game.event;

import com.saeropharm.game.ad.AdCreative;
import com.saeropharm.game.ad.AdService;
import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.play.PlayContext;
import com.saeropharm.game.token.PlayClaims;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** 둘러보기 미션: 게임 안 상품 카드를 누르면 하루 한 번 기회를 준다. 클릭은 매번 집계한다. */
@RestController
public class MissionController {

    public record BrowseRequest(@NotNull Long creativeId) {
    }

    private final AdService ads;
    private final ChanceService chances;

    public MissionController(AdService ads, ChanceService chances) {
        this.ads = ads;
        this.chances = chances;
    }

    @PostMapping("/api/play/mission/browse")
    @Transactional
    public Map<String, Object> browse(@Valid @RequestBody BrowseRequest req) {
        PlayClaims claims = PlayContext.current();
        AdCreative c = ads.findById(req.creativeId());
        if (c == null || !c.siteId().equals(claims.siteId()) || !c.active()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "CREATIVE_NOT_FOUND", "상품 카드를 찾을 수 없습니다.");
        }
        ads.countClick(c.id());
        boolean granted = chances.grant(claims.memberId(), claims.siteId(), ChanceService.BROWSE,
                "creative:" + c.id());
        return Map.of("granted", granted, "remaining", chances.remaining(claims.memberId()),
                "linkUrl", c.linkUrl());
    }
}
