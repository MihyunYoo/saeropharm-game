package com.saeropharm.game.play;

import com.saeropharm.game.board.BoardService;
import com.saeropharm.game.board.BoardSummary;
import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberMapper;
import com.saeropharm.game.score.ScoreGame;
import com.saeropharm.game.score.ScorePlayService;
import com.saeropharm.game.settings.SettingsService;
import com.saeropharm.game.settings.SiteSettings;
import com.saeropharm.game.token.PlayClaims;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PlayMeController {

    private final MemberMapper members;
    private final ChanceService chances;
    private final SettingsService settings;
    private final BoardService boardService;
    private final ScorePlayService scoreGames;

    public PlayMeController(MemberMapper members, ChanceService chances, SettingsService settings,
                            BoardService boardService, ScorePlayService scoreGames) {
        this.scoreGames = scoreGames;
        this.members = members;
        this.chances = chances;
        this.settings = settings;
        this.boardService = boardService;
    }

    @GetMapping("/api/play/me")
    public Map<String, Object> me() {
        PlayClaims claims = PlayContext.current();
        Member m = members.findById(claims.memberId());
        if (m == null) {
            throw new com.saeropharm.game.common.ApiException(org.springframework.http.HttpStatus.NOT_FOUND,
                    "MEMBER_NOT_FOUND", "사용자를 찾을 수 없습니다.");
        }
        SiteSettings s = settings.get(claims.siteId());
        List<BoardSummary> list = boardService.summaries(m);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("displayName", m.displayName());
        body.put("remaining", chances.remaining(m.id()));
        body.put("open", s.open());
        body.put("activeBoardId", m.activeBoardId());
        body.put("boards", list);
        Map<String, Object> games = new LinkedHashMap<>();
        for (ScoreGame g : ScoreGame.values()) {
            games.put(g.name().toLowerCase(), Map.of(
                    "enabled", settings.getBool(m.siteId(), g.enabledKey()),
                    "playsLeft", scoreGames.playsLeft(m.id(), m.siteId(), g),
                    "dailyPlays", settings.getInt(m.siteId(), g.dailyPlaysKey)));
        }
        body.put("games", games);
        body.put("clawEnabled", settings.getBool(m.siteId(), "game.claw.enabled"));
        body.put("claw3d", settings.getBool(m.siteId(), "game.claw.view3d"));
        body.put("guide", Map.of(
                "rates", Map.of("common", s.weightCommon(), "rare", s.weightRare(), "legend", s.weightLegend()),
                "noCarryOver", true));
        return body;
    }
}
