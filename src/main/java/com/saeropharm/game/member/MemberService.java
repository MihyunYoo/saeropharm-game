package com.saeropharm.game.member;

import java.time.Clock;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

@Service
public class MemberService {

    private final MemberMapper mapper;
    private final Clock clock;

    public MemberService(MemberMapper mapper, Clock clock) {
        this.mapper = mapper;
        this.clock = clock;
    }

    /** 없으면 만들고, 있으면 표시명·제외 여부·최근 접속을 갱신한다. */
    public Member upsert(String siteId, String userKey, String displayName, boolean rankExcluded) {
        Member existing = mapper.findBySiteAndUserKey(siteId, userKey);
        if (existing == null) {
            try {
                mapper.insert(siteId, userKey, displayName, rankExcluded, clock.instant());
                return mapper.findBySiteAndUserKey(siteId, userKey);
            } catch (DuplicateKeyException race) {
                existing = mapper.findBySiteAndUserKey(siteId, userKey);
            }
        }
        mapper.updateProfile(existing.id(), displayName, rankExcluded, clock.instant());
        return mapper.findById(existing.id());
    }
}
