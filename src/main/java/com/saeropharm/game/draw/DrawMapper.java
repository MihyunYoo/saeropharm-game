package com.saeropharm.game.draw;

import java.time.LocalDate;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface DrawMapper {

    record DrawLogRow(long id, long memberId, long boardId, long cellId, String rarity, boolean isNew,
                      Long creativeId) {
    }

    /** 뽑기 기록 입력용(생성된 id를 받기 위한 가변 객체). */
    class NewDraw {
        public Long id;
        public long memberId;
        public long boardId;
        public long cellId;
        public String rarity;
        public boolean isNew;
        public LocalDate playDate;
        public String requestId;
        public Long creativeId;
    }

    DrawLogRow findByRequest(@Param("memberId") long memberId, @Param("requestId") String requestId);

    @Options(useGeneratedKeys = true, keyProperty = "id", keyColumn = "id")
    void insertDraw(NewDraw draw);

    void setCreative(@Param("drawId") long drawId, @Param("creativeId") long creativeId);

    int incrementCell(@Param("memberId") long memberId, @Param("cellId") long cellId);

    void insertCell(@Param("memberId") long memberId, @Param("cellId") long cellId);

    PityState findPity(@Param("memberId") long memberId, @Param("boardId") long boardId);

    int updatePity(@Param("memberId") long memberId, @Param("boardId") long boardId,
                   @Param("dupStreak") int dupStreak, @Param("sinceRare") int sinceRare);

    void insertPity(@Param("memberId") long memberId, @Param("boardId") long boardId,
                    @Param("dupStreak") int dupStreak, @Param("sinceRare") int sinceRare);

    /** 뽑기 후보 입력용 */
    class NewOffer {
        public Long id;
        public long memberId;
        public long boardId;
        public String cells;
        public java.time.Instant createdAt;
    }

    record OfferRow(long id, long memberId, long boardId, String cells, java.time.Instant createdAt, boolean used) {
    }

    @Options(useGeneratedKeys = true, keyProperty = "id", keyColumn = "id")
    void insertOffer(NewOffer offer);

    OfferRow findOffer(@Param("id") long id);

    /** 아직 안 쓴 후보만 사용 처리. 1이면 성공 */
    int useOffer(@Param("id") long id);

    java.time.Instant lastDrawAt(@Param("memberId") long memberId);
}
