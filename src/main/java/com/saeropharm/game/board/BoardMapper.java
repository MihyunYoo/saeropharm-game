package com.saeropharm.game.board;

import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface BoardMapper {

    List<Board> findActiveBySite(@Param("siteId") String siteId);

    Board findById(@Param("id") long id);

    /** 회원이 보유한 칸의 위치(0~8) 목록. */
    List<Integer> ownedPositions(@Param("memberId") long memberId, @Param("boardId") long boardId);
}
