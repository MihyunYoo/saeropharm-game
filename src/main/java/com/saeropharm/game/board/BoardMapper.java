package com.saeropharm.game.board;

import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface BoardMapper {

    List<Board> findActiveBySite(@Param("siteId") String siteId);

    List<Board> findAllBySite(@Param("siteId") String siteId);

    Board findById(@Param("id") long id);

    List<BoardCell> findCells(@Param("boardId") long boardId);

    BoardCell findCell(@Param("id") long id);

    /** 회원이 보유한 칸의 위치(0~8) 목록. */
    List<Integer> ownedPositions(@Param("memberId") long memberId, @Param("boardId") long boardId);

    /** 회원이 보유한 칸 id 목록. */
    List<Long> ownedCellIds(@Param("memberId") long memberId, @Param("boardId") long boardId);

    record OwnedCell(long cellId, int cnt) {
    }

    List<OwnedCell> ownedCells(@Param("memberId") long memberId, @Param("boardId") long boardId);

    /** 사이트 전체 도감판에서 회원이 보유한 칸 수. */
    int countOwnedInSite(@Param("memberId") long memberId, @Param("siteId") String siteId);
}
