package com.saeropharm.game.ad;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

/** 광고 소재 선택과 노출·클릭 집계. */
@Service
public class AdService {

    public static final String RESULT_CARD = "RESULT_CARD";

    private final AdMapper mapper;
    private final Clock clock;

    public AdService(AdMapper mapper, Clock clock) {
        this.mapper = mapper;
        this.clock = clock;
    }

    /** 활성·기간 내·우선순위가 가장 높은(숫자가 작은) 결과 카드. 선택되면 노출 +1. */
    public Optional<AdCreative> pickResultCard(String siteId, Instant now) {
        AdCreative c = mapper.findActiveForSlot(siteId, RESULT_CARD, now);
        if (c == null) {
            return Optional.empty();
        }
        countImpression(c.id());
        return Optional.of(c);
    }

    public AdCreative findById(long id) {
        return mapper.findById(id);
    }

    public void countImpression(long creativeId) {
        LocalDate day = LocalDate.now(clock);
        if (mapper.incrementImpression(creativeId, day) == 0) {
            try {
                mapper.insertStat(creativeId, day, 1, 0);
            } catch (DuplicateKeyException race) {
                mapper.incrementImpression(creativeId, day);
            }
        }
    }

    public void countClick(long creativeId) {
        LocalDate day = LocalDate.now(clock);
        if (mapper.incrementClick(creativeId, day) == 0) {
            try {
                mapper.insertStat(creativeId, day, 0, 1);
            } catch (DuplicateKeyException race) {
                mapper.incrementClick(creativeId, day);
            }
        }
    }
}
