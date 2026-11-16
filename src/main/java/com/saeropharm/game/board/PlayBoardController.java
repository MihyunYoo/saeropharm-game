package com.saeropharm.game.board;

import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberMapper;
import com.saeropharm.game.play.PlayContext;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PlayBoardController {

    public record SelectRequest(@NotNull Long boardId) {
    }

    private final BoardService boards;
    private final MemberMapper members;

    public PlayBoardController(BoardService boards, MemberMapper members) {
        this.boards = boards;
        this.members = members;
    }

    @GetMapping("/api/play/boards/{boardId}")
    public BoardView board(@PathVariable long boardId) {
        return boards.view(current(), boardId);
    }

    @PutMapping("/api/play/active-board")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void select(@Valid @RequestBody SelectRequest req) {
        boards.select(current(), req.boardId());
    }

    private Member current() {
        return members.findById(PlayContext.current().memberId());
    }
}
