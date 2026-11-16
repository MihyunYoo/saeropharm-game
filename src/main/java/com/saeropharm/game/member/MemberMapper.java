package com.saeropharm.game.member;

import java.time.Instant;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface MemberMapper {

    Member findBySiteAndUserKey(@Param("siteId") String siteId, @Param("userKey") String userKey);

    Member findById(@Param("id") long id);

    /** 동시성 제어용: 회원 행 잠금 후 조회. */
    Member lockById(@Param("id") long id);

    void insert(@Param("siteId") String siteId, @Param("userKey") String userKey,
                @Param("displayName") String displayName, @Param("rankExcluded") boolean rankExcluded,
                @Param("now") Instant now);

    void updateProfile(@Param("id") long id, @Param("displayName") String displayName,
                       @Param("rankExcluded") boolean rankExcluded, @Param("now") Instant now);

    void updateActiveBoard(@Param("id") long id, @Param("boardId") long boardId);
}
