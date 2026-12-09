package com.saeropharm.game.score;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.ranking.RankingService;
import java.util.Locale;
import org.springframework.http.HttpStatus;

/** 점수형 게임 종류. 판수 설정 키와 랭킹 지표를 함께 가진다. */
public enum ScoreGame {
    CATCH("game.catch.dailyPlays", RankingService.CATCH),
    MERGE("game.merge.dailyPlays", RankingService.MERGE),
    RUN("game.run.dailyPlays", RankingService.RUN),
    BAKE("game.bake.dailyPlays", RankingService.BAKE),
    SMASH("game.smash.dailyPlays", RankingService.SMASH),
    BASKET("game.basket.dailyPlays", RankingService.BASKET);

    /** 적용 여부 설정 키 */
    public String enabledKey() {
        return "game." + name().toLowerCase(Locale.ROOT) + ".enabled";
    }

    public final String dailyPlaysKey;
    public final String metric;

    ScoreGame(String dailyPlaysKey, String metric) {
        this.dailyPlaysKey = dailyPlaysKey;
        this.metric = metric;
    }

    /** 주소의 게임 이름(catch, merge)을 해석한다. */
    public static ScoreGame of(String path) {
        try {
            return valueOf(path.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new ApiException(HttpStatus.NOT_FOUND, "GAME_NOT_FOUND", "없는 게임입니다.");
        }
    }
}
