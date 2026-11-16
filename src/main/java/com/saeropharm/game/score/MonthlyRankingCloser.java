package com.saeropharm.game.score;

import com.saeropharm.game.ranking.RankRow;
import com.saeropharm.game.ranking.RankingService;
import com.saeropharm.game.reward.RewardDto;
import com.saeropharm.game.reward.RewardService;
import com.saeropharm.game.site.Site;
import com.saeropharm.game.site.SiteMapper;
import com.saeropharm.game.member.MemberMapper;
import java.time.Clock;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 월간 랭킹 확정(스펙 16절): 친구 잡기 월간 최고점 1~3위에 RANK_MONTHLY_1~3 리워드 이벤트를 만든다.
 * 무엇을 줄지(5,000/3,000/1,000P)는 사이트의 리워드 규칙 문구로 정하고, 규칙이 꺼져 있으면 만들지 않는다.
 * 같은 달·순위는 한 번만 만들어진다(sourceRef 중복 방지). 실제 지급과 검토는 사이트가 한다.
 */
@Component
public class MonthlyRankingCloser {

    private static final Logger log = LoggerFactory.getLogger(MonthlyRankingCloser.class);

    private final SiteMapper sites;
    private final MemberMapper members;
    private final RankingService ranking;
    private final RewardService rewards;
    private final Clock clock;

    public MonthlyRankingCloser(SiteMapper sites, MemberMapper members, RankingService ranking,
                                RewardService rewards, Clock clock) {
        this.sites = sites;
        this.members = members;
        this.ranking = ranking;
        this.rewards = rewards;
        this.clock = clock;
    }

    /** 매월 1일 0시 10분(한국시간)에 지난달을 확정한다. */
    @Scheduled(cron = "0 10 0 1 * *", zone = "Asia/Seoul")
    public void closeLastMonth() {
        String month = YearMonth.now(clock).minusMonths(1).format(DateTimeFormatter.ofPattern("yyyy-MM"));
        for (Site site : sites.findAll()) {
            if (site.active()) {
                try {
                    close(site.id(), month);
                } catch (RuntimeException e) {
                    log.error("월간 랭킹 확정 실패 site={} month={}", site.id(), month, e);
                }
            }
        }
    }

    @Transactional
    public List<RewardDto> close(String siteId, String monthKey) {
        List<RewardDto> created = new ArrayList<>();
        // top()은 랭킹 제외 회원을 이미 빼고 점수·달성 시각 순으로 정렬한다.
        for (RankRow row : ranking.top(siteId, RankingService.CATCH, monthKey, 3)) {
            long memberId = members.findBySiteAndUserKey(siteId, row.userKey()).id();
            rewards.emitOne(siteId, memberId, "RANK_MONTHLY_" + row.rank(),
                    "RANK:CATCH:" + monthKey + ":" + row.rank()).ifPresent(created::add);
        }
        return created;
    }
}
