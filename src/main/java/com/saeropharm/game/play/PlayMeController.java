package com.saeropharm.game.play;

import com.saeropharm.game.board.Board;
import com.saeropharm.game.board.BoardMapper;
import com.saeropharm.game.board.BoardSummary;
import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberMapper;
import com.saeropharm.game.settings.SettingsService;
import com.saeropharm.game.settings.SiteSettings;
import com.saeropharm.game.token.PlayClaims;
import java.util.ArrayList;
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
    private final BoardMapper boards;

    public PlayMeController(MemberMapper members, ChanceService chances, SettingsService settings,
                            BoardMapper boards) {
        this.members = members;
        this.chances = chances;
        this.settings = settings;
        this.boards = boards;
    }

    @GetMapping("/api/play/me")
    public Map<String, Object> me() {
        PlayClaims claims = PlayContext.current();
        Member m = members.findById(claims.memberId());
        SiteSettings s = settings.get(claims.siteId());
        List<BoardSummary> list = new ArrayList<>();
        for (Board b : boards.findActiveBySite(claims.siteId())) {
            List<Integer> owned = boards.ownedPositions(m.id(), b.id());
            list.add(new BoardSummary(b.id(), b.code(), b.name(), owned.size(), List.of()));
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("displayName", m.displayName());
        body.put("remaining", chances.remaining(m.id()));
        body.put("open", s.open());
        body.put("activeBoardId", m.activeBoardId());
        body.put("boards", list);
        body.put("guide", Map.of(
                "rates", Map.of("common", s.weightCommon(), "rare", s.weightRare(), "legend", s.weightLegend()),
                "noCarryOver", true));
        return body;
    }
}
