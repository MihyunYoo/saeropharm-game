package com.saeropharm.game.chance;

import java.time.LocalDate;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface ChanceMapper {

    /** 같은 날 같은 사유면 DuplicateKeyException. */
    void insert(@Param("memberId") long memberId, @Param("playDate") LocalDate playDate,
                @Param("reason") String reason, @Param("amount") int amount, @Param("ref") String ref);

    int sumGranted(@Param("memberId") long memberId, @Param("playDate") LocalDate playDate);

    int countDraws(@Param("memberId") long memberId, @Param("playDate") LocalDate playDate);
}
