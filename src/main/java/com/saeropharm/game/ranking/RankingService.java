package com.saeropharm.game.ranking;

import com.saeropharm.game.common.ApiException;
import java.time.Clock;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 지표별 랭킹 기록. 기간 키 ALL과 해당 월(yyyy-MM)에 "최고 기록"을 유지한다.
 * 정렬: 점수 내림차순, 같으면 먼저 달성한 사람이 앞선다. 랭킹 제외 회원은 보이지 않는다.
 */
@Service
public class RankingService {

    public static final String COLLECTION = "COLLECTION";
    public static final Set<String> METRICS = Set.of(COLLECTION);
    public static final String ALL = "ALL";
    private static final Pattern MONTH = Pattern.compile("^\\d{4}-(0[1-9]|1[0-2])$");
    private static final DateTimeFormatter MONTH_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM");

    private final RankingMapper mapper;
    private final Clock clock;

    public RankingService(RankingMapper mapper, Clock clock) {
        this.mapper = mapper;
        this.clock = clock;
    }

    public String currentMonthKey() {
        return YearMonth.now(clock).format(MONTH_FORMAT);
    }

    public void record(String siteId, long memberId, String metric, int score) {
        recordFor(siteId, memberId, metric, ALL, score);
        recordFor(siteId, memberId, metric, currentMonthKey(), score);
    }

    private void recordFor(String siteId, long memberId, String metric, String periodKey, int score) {
        Integer existing = mapper.findScore(siteId, metric, periodKey, memberId);
        if (existing == null) {
            try {
                mapper.insert(siteId, metric, periodKey, memberId, score, clock.instant());
                return;
            } catch (DuplicateKeyException race) {
                // 동시에 들어온 기록이 먼저 만들었다면 아래에서 더 큰 값만 반영한다.
            }
        }
        mapper.raise(siteId, metric, periodKey, memberId, score, clock.instant());
    }

    public List<RankRow> top(String siteId, String metric, String periodKey, int limit) {
        validate(metric, periodKey);
        List<RankRow> rows = new ArrayList<>();
        int rank = 1;
        for (RankingMapper.ScoreRow r : mapper.top(siteId, metric, periodKey, Math.min(Math.max(limit, 1), 100))) {
            rows.add(new RankRow(rank++, r.userKey(), r.displayName(), r.score(), r.achievedAt()));
        }
        return rows;
    }

    public Optional<RankRow> myRank(String siteId, String metric, String periodKey, long memberId) {
        validate(metric, periodKey);
        RankingMapper.ScoreRow r = mapper.findRow(siteId, metric, periodKey, memberId);
        if (r == null || r.rankExcluded()) {
            return Optional.empty();
        }
        int ahead = mapper.countAhead(siteId, metric, periodKey, r.score(), r.achievedAt(), memberId);
        return Optional.of(new RankRow(ahead + 1, r.userKey(), r.displayName(), r.score(), r.achievedAt()));
    }

    public static void validate(String metric, String periodKey) {
        if (!METRICS.contains(metric)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION", "지원하지 않는 랭킹 지표입니다.");
        }
        if (!ALL.equals(periodKey) && (periodKey == null || !MONTH.matcher(periodKey).matches())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION", "기간은 ALL 또는 yyyy-MM 형식입니다.");
        }
    }
}
