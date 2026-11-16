package com.saeropharm.game.ranking;

import java.time.Instant;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface RankingMapper {

    record ScoreRow(long memberId, String userKey, String displayName, boolean rankExcluded, int score,
                    Instant achievedAt) {
    }

    Integer findScore(@Param("siteId") String siteId, @Param("metric") String metric,
                      @Param("periodKey") String periodKey, @Param("memberId") long memberId);

    void insert(@Param("siteId") String siteId, @Param("metric") String metric, @Param("periodKey") String periodKey,
                @Param("memberId") long memberId, @Param("score") int score, @Param("at") Instant at);

    int raise(@Param("siteId") String siteId, @Param("metric") String metric, @Param("periodKey") String periodKey,
              @Param("memberId") long memberId, @Param("score") int score, @Param("at") Instant at);

    List<ScoreRow> top(@Param("siteId") String siteId, @Param("metric") String metric,
                       @Param("periodKey") String periodKey, @Param("limit") int limit);

    ScoreRow findRow(@Param("siteId") String siteId, @Param("metric") String metric,
                     @Param("periodKey") String periodKey, @Param("memberId") long memberId);

    int countAhead(@Param("siteId") String siteId, @Param("metric") String metric,
                   @Param("periodKey") String periodKey, @Param("score") int score, @Param("at") Instant at,
                   @Param("memberId") long memberId);
}
