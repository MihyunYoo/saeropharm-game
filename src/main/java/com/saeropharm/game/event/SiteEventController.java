package com.saeropharm.game.event;

import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberMapper;
import com.saeropharm.game.settings.SettingsService;
import com.saeropharm.game.site.SiteContext;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** 사이트에서 일어난 이벤트(예: 주문 완료)를 받아 설정에 따라 기회를 준다. */
@RestController
public class SiteEventController {

    public record EventRequest(@NotBlank @Pattern(regexp = "^[A-Za-z0-9_:-]{1,64}$") String userKey,
                               @NotBlank @Pattern(regexp = "^(ORDER_COMPLETED)$") String code,
                               @NotBlank @Size(max = 80) String ref) {
    }

    private final MemberMapper members;
    private final SiteEventMapper events;
    private final SettingsService settings;
    private final ChanceService chances;

    public SiteEventController(MemberMapper members, SiteEventMapper events, SettingsService settings,
                               ChanceService chances) {
        this.members = members;
        this.events = events;
        this.settings = settings;
        this.chances = chances;
    }

    @PostMapping("/v1/events")
    @Transactional
    public Map<String, Object> event(@Valid @RequestBody EventRequest req) {
        String siteId = SiteContext.current().id();
        Member m = members.findBySiteAndUserKey(siteId, req.userKey());
        if (m == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND", "사용자를 찾을 수 없습니다.");
        }
        try {
            events.insert(siteId, m.id(), req.code(), req.ref());
        } catch (DuplicateKeyException alreadyReceived) {
            return Map.of("granted", false);
        }
        boolean granted = settings.get(siteId).orderEventEnabled()
                && chances.grant(m.id(), siteId, ChanceService.ORDER, req.ref());
        return Map.of("granted", granted);
    }
}
