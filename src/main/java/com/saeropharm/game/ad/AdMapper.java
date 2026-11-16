package com.saeropharm.game.ad;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface AdMapper {

    AdCreative findActiveForSlot(@Param("siteId") String siteId, @Param("slot") String slot,
                                 @Param("now") Instant now);

    AdCreative findById(@Param("id") long id);

    List<AdCreative> findAllBySite(@Param("siteId") String siteId);

    void insert(AdCreative creative);

    void update(AdCreative creative);

    int incrementImpression(@Param("creativeId") long creativeId, @Param("day") LocalDate day);

    int incrementClick(@Param("creativeId") long creativeId, @Param("day") LocalDate day);

    void insertStat(@Param("creativeId") long creativeId, @Param("day") LocalDate day,
                    @Param("impressions") int impressions, @Param("clicks") int clicks);

    /** 소재별 노출·클릭 합계: creativeId, impressions, clicks. */
    List<Map<String, Object>> totals(@Param("siteId") String siteId);
}
