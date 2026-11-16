package com.saeropharm.game.event;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface SiteEventMapper {

    /** 같은 사이트·코드·ref면 DuplicateKeyException. */
    void insert(@Param("siteId") String siteId, @Param("memberId") long memberId, @Param("code") String code,
                @Param("ref") String ref);
}
