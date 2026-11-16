package com.saeropharm.game.play;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberMapper;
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

    public PlaySessionController(TokenService tokens, MemberMapper members) {
        this.tokens = tokens;
        this.members = members;
    }

    @PostMapping("/api/play/session")
    @Transactional
    public Map<String, Object> session(@Valid @RequestBody SessionRequest req) {
        LaunchClaims launch = tokens.consumeLaunch(req.launchToken());
        Member member = members.findBySiteAndUserKey(launch.siteId(), launch.userKey());
        if (member == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "MEMBER_NOT_FOUND", "사용자를 찾을 수 없습니다.");
        }
        return Map.of("playToken", tokens.issuePlay(launch.siteId(), member.id()),
                "expiresIn", tokens.playTtlSeconds(),
                "game", launch.game());
    }
}
