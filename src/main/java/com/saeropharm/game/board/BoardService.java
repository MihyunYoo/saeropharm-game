package com.saeropharm.game.board;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberMapper;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class BoardService {

    private final BoardMapper mapper;
    private final MemberMapper members;

    public BoardService(BoardMapper mapper, MemberMapper members) {
        this.mapper = mapper;
        this.members = members;
    }

    /** 회원이 고른 판(활성·같은 사이트일 때). 없으면 정렬 순서가 가장 앞선 활성 판. */
    public Board activeBoard(Member m) {
        if (m.activeBoardId() != null) {
            Board chosen = mapper.findById(m.activeBoardId());
            if (chosen != null && chosen.active() && chosen.siteId().equals(m.siteId())) {
                return chosen;
            }
        }
        List<Board> boards = mapper.findActiveBySite(m.siteId());
        if (boards.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "NO_BOARD", "활성화된 도감판이 없습니다.");
        }
        return boards.get(0);
    }

    public List<BoardSummary> summaries(Member m) {
        List<BoardSummary> list = new ArrayList<>();
        for (Board b : mapper.findActiveBySite(m.siteId())) {
            List<Integer> owned = mapper.ownedPositions(m.id(), b.id());
            list.add(new BoardSummary(b.id(), b.code(), b.name(), owned.size(),
                    Bingo.completedLines(new HashSet<>(owned))));
        }
        return list;
    }

    public BoardView view(Member m, long boardId) {
        Board b = requireOwnSiteBoard(m, boardId);
        List<BoardCell> cells = mapper.findCells(b.id());
        Map<Long, Integer> counts = mapper.ownedCells(m.id(), b.id()).stream()
                .collect(Collectors.toMap(BoardMapper.OwnedCell::cellId, BoardMapper.OwnedCell::cnt));
        List<BoardView.CellView> views = new ArrayList<>();
        HashSet<Integer> ownedPositions = new HashSet<>();
        for (BoardCell c : cells) {
            int count = counts.getOrDefault(c.id(), 0);
            boolean owned = count > 0;
            if (owned) {
                ownedPositions.add(c.position());
            }
            BoardView.Info info = owned ? new BoardView.Info(c.infoTitle(), c.infoBody()) : null;
            views.add(new BoardView.CellView(c.position(), c.name(), c.rarity().name(), c.imageUrl(), c.tint(),
                    owned, count, info));
        }
        return new BoardView(b.id(), b.code(), b.name(), views, Bingo.completedLines(ownedPositions),
                !cells.isEmpty() && ownedPositions.size() == cells.size());
    }

    public void select(Member m, long boardId) {
        Board b = requireOwnSiteBoard(m, boardId);
        members.updateActiveBoard(m.id(), b.id());
    }

    private Board requireOwnSiteBoard(Member m, long boardId) {
        Board b = mapper.findById(boardId);
        if (b == null || !b.active() || !b.siteId().equals(m.siteId())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "BOARD_NOT_FOUND", "도감판을 찾을 수 없습니다.");
        }
        return b;
    }
}
