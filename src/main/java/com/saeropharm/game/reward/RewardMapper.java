package com.saeropharm.game.reward;

import java.time.Instant;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface RewardMapper {

    RewardRule findActiveRule(@Param("siteId") String siteId, @Param("code") String code);

    List<RewardRule> findRules(@Param("siteId") String siteId);

    RewardRule findRule(@Param("siteId") String siteId, @Param("code") String code);

    void insertRule(@Param("siteId") String siteId, @Param("code") String code, @Param("label") String label,
                    @Param("active") boolean active);

    void updateRule(@Param("siteId") String siteId, @Param("code") String code, @Param("label") String label,
                    @Param("active") boolean active);

    /** 같은 사이트·source_ref면 DuplicateKeyException. */
    void insertEvent(@Param("siteId") String siteId, @Param("memberId") long memberId, @Param("code") String code,
                     @Param("label") String label, @Param("sourceRef") String sourceRef, @Param("now") Instant now);

    RewardEvent findBySourceRef(@Param("siteId") String siteId, @Param("sourceRef") String sourceRef);

    RewardEvent findById(@Param("id") long id);

    List<RewardEvent> findBySite(@Param("siteId") String siteId, @Param("status") String status,
                                 @Param("afterId") long afterId, @Param("limit") int limit);

    List<RewardEvent> findByMember(@Param("memberId") long memberId, @Param("limit") int limit);

    int ack(@Param("id") long id, @Param("status") String status, @Param("reason") String reason,
            @Param("now") Instant now);
}
