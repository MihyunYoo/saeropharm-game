package com.saeropharm.game.board;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.member.Member;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class BoardService {

    private final BoardMapper mapper;

    public BoardService(BoardMapper mapper) {
        this.mapper = mapper;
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
}
