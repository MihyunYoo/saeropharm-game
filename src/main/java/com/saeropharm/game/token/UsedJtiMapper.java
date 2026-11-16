package com.saeropharm.game.token;

import java.time.Instant;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface UsedJtiMapper {

    /** 이미 사용된 jti면 DuplicateKeyException. */
    void insert(@Param("jti") String jti, @Param("expiresAt") Instant expiresAt);

    int deleteExpired(@Param("now") Instant now);
}
