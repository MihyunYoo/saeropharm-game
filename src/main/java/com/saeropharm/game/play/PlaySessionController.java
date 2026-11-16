package com.saeropharm.game.play;

import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberMapper;
import com.saeropharm.game.site.Site;
import com.saeropharm.game.site.SiteMapper;
import com.saeropharm.game.token.LaunchClaims;
import com.saeropharm.game.token.TokenService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PlaySessionController {

    public record SessionRequest(@NotBlank String launchToken) {
    }

    private final TokenService tokens;
    private final MemberMapper members;
    private final ChanceService chances;
    private final SiteMapper sites;

    public PlaySessionController(TokenService tokens, MemberMapper members, ChanceService chances, SiteMapper sites) {
        this.tokens = tokens;
        this.members = members;
        this.chances = chances;
        this.sites = sites;
    }

    @PostMapping("/api/play/session")
    @Transactional
    public Map<String, Object> session(@Valid @RequestBody SessionRequest req) {
        LaunchClaims launch = tokens.consumeLaunch(req.launchToken());
        Site site = sites.findById(launch.siteId());
        if (site == null || !site.active()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "SITE_INACTIVE", "비활성화된 사이트입니다.");
        }
        Member member = members.findBySiteAndUserKey(launch.siteId(), launch.userKey());
        if (member == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "MEMBER_NOT_FOUND", "사용자를 찾을 수 없습니다.");
        }
        chances.grantAttendanceIfFirst(member.id(), launch.siteId());
        return Map.of("playToken", tokens.issuePlay(launch.siteId(), member.id()),
                "expiresIn", tokens.playTtlSeconds(),
                "game", launch.game());
    }
}
