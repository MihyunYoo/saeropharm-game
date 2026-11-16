package com.saeropharm.game.score;

import java.time.Instant;
import java.time.LocalDate;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface GamePlayMapper {

    class NewPlay {
        public long id;
        public String siteId;
        public long memberId;
        public String game;
        public LocalDate playDate;
        public long seed;
        public String specials;
        public Instant startedAt;
    }

    void insert(NewPlay play);

    GamePlay findById(@Param("id") long id);

    /** 오늘 끝낸 판 수(유효·무효 모두). 도중에 그만둔 판은 세지 않는다. */
    int countFinished(@Param("memberId") long memberId, @Param("game") String game, @Param("day") LocalDate day);

    /** 오늘 특별한 친구가 계획된 판이 있었는지(시작한 판 기준). */
    int countWithSpecials(@Param("memberId") long memberId, @Param("game") String game,
                          @Param("day") LocalDate day);

    /** 오늘 시작한 판 수(그만둔 판 포함). 다시 시작으로 특별한 친구를 고르는 것을 막는 데 쓴다. */
    int countStarted(@Param("memberId") long memberId, @Param("game") String game, @Param("day") LocalDate day);

    int abandonOpen(@Param("memberId") long memberId, @Param("game") String game);

    int finish(@Param("id") long id, @Param("status") String status, @Param("score") int score,
               @Param("detail") String detail, @Param("invalidReason") String invalidReason,
               @Param("at") Instant at);
}
