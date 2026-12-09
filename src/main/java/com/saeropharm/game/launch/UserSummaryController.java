package com.saeropharm.game.launch;

import com.saeropharm.game.board.Bingo;
import com.saeropharm.game.board.Board;
import com.saeropharm.game.board.BoardMapper;
import com.saeropharm.game.board.BoardService;
import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.draw.DrawMapper;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberMapper;
import com.saeropharm.game.score.ScorePlayService;
import com.saeropharm.game.settings.SettingsService;
import com.saeropharm.game.site.SiteContext;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** 사이트 서버용 사용자 요약(예: 쇼핑몰 캐릭터 버튼 배지). 사이트는 게임 기록을 저장하지 않고 이 API로 조회한다. */
@RestController
public class UserSummaryController {

    private final MemberMapper members;
    private final ChanceService chances;
    private final SettingsService settings;
    private final BoardService boardService;
    private final BoardMapper boards;
    private final DrawMapper draws;
    private final ScorePlayService scoreGames;

    public UserSummaryController(MemberMapper members, ChanceService chances, SettingsService settings,
                                 BoardService boardService, BoardMapper boards, DrawMapper draws,
                                 ScorePlayService scoreGames) {
        this.members = members;
        this.chances = chances;
        this.settings = settings;
        this.boardService = boardService;
        this.boards = boards;
        this.draws = draws;
        this.scoreGames = scoreGames;
    }

    @GetMapping("/v1/users/{userKey}")
    public Map<String, Object> summary(@PathVariable String userKey) {
        String siteId = SiteContext.current().id();
        Member m = members.findBySiteAndUserKey(siteId, userKey);
        if (m == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND", "사용자를 찾을 수 없습니다.");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("userKey", m.userKey());
        body.put("remaining", chances.remaining(m.id()));
        body.put("open", settings.get(siteId).open());
        List<Board> active = boards.findActiveBySite(siteId);
        if (!active.isEmpty()) {
            Board b = boardService.activeBoard(m);
            List<Integer> owned = boards.ownedPositions(m.id(), b.id());
            Map<String, Object> board = new LinkedHashMap<>();
            board.put("id", b.id());
            board.put("name", b.name());
            board.put("owned", owned.size());
            board.put("bingoLines", Bingo.completedLines(new HashSet<>(owned)));
            body.put("activeBoard", board);
        }
        body.put("lastDrawAt", draws.lastDrawAt(m.id()));
        // 오늘 참여 횟수(점수형 게임): 버튼 배지에 '오늘 N판 · 남은 M판'을 보여 줄 때 쓴다
        body.put("plays", scoreGames.todaySummary(m.id(), siteId));
        return body;
    }
}
