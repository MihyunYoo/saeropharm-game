package com.saeropharm.game.ranking;

import com.saeropharm.game.play.PlayContext;
import com.saeropharm.game.site.SiteContext;
import com.saeropharm.game.token.PlayClaims;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RankingApiController {

    /** 게임 화면용: 다른 약국의 사용자 키는 감춘다. */
    public record PublicRow(int rank, String displayName, int score) {
    }

    private final RankingService ranking;

    public RankingApiController(RankingService ranking) {
        this.ranking = ranking;
    }

    @GetMapping("/v1/rankings")
    public Map<String, Object> siteRankings(@RequestParam(defaultValue = RankingService.COLLECTION) String metric,
                                            @RequestParam(defaultValue = RankingService.ALL) String period,
                                            @RequestParam(defaultValue = "100") int limit) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("metric", metric);
        body.put("period", ranking.resolve(period));
        body.put("items", ranking.top(SiteContext.current().id(), metric, period, limit));
        return body;
    }

    @GetMapping("/api/play/rankings")
    public Map<String, Object> playRankings(@RequestParam(defaultValue = RankingService.COLLECTION) String metric,
                                            @RequestParam(defaultValue = RankingService.ALL) String period) {
        PlayClaims claims = PlayContext.current();
        List<PublicRow> items = ranking.top(claims.siteId(), metric, period, 100).stream()
                .map(r -> new PublicRow(r.rank(), r.displayName(), r.score())).toList();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("metric", metric);
        body.put("period", ranking.resolve(period));
        body.put("items", items);
        body.put("me", ranking.myRank(claims.siteId(), metric, period, claims.memberId())
                .map(r -> new PublicRow(r.rank(), r.displayName(), r.score())).orElse(null));
        return body;
    }
}
