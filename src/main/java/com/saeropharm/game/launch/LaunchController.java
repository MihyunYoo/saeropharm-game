package com.saeropharm.game.launch;

import com.saeropharm.game.member.MemberService;
import com.saeropharm.game.site.SiteContext;
import com.saeropharm.game.token.TokenService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class LaunchController {

    public record LaunchRequest(
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9_:-]{1,64}$") String userKey,
            @NotBlank @Size(max = 40) String displayName,
            Boolean rankExcluded,
            @Pattern(regexp = "^(claw)$") String game) {
    }

    private final MemberService members;
    private final TokenService tokens;

    public LaunchController(MemberService members, TokenService tokens) {
        this.members = members;
        this.tokens = tokens;
    }

    @PostMapping("/v1/launch")
    public Map<String, Object> launch(@Valid @RequestBody LaunchRequest req) {
        String siteId = SiteContext.current().id();
        members.upsert(siteId, req.userKey(), req.displayName(), Boolean.TRUE.equals(req.rankExcluded()));
        String game = req.game() == null ? "claw" : req.game();
        return Map.of("token", tokens.issueLaunch(siteId, req.userKey(), game),
                "expiresIn", tokens.launchTtlSeconds());
    }
}
