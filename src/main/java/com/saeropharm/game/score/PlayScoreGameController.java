package com.saeropharm.game.score;

import com.saeropharm.game.play.PlayContext;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * 점수형 게임 API. game = catch(친구 잡기) | merge(알약 합치기).
 * 종료 요약: catch → hits, specialHits, sleepyHits / merge → drops, merges, maxTier
 * / run → coins, stomps, timeMs, cleared.
 */
@RestController
public class PlayScoreGameController {

    public record FinishRequest(@Min(-100000) @Max(1000000) int score,
                                @Min(0) @Max(100000) int hits, @Min(0) @Max(100) int specialHits,
                                @Min(0) @Max(100000) int sleepyHits,
                                @Min(0) @Max(100000) int drops, @Min(0) @Max(100000) int merges,
                                @Min(0) @Max(100) int maxTier,
                                @Min(0) @Max(1000) int coins, @Min(0) @Max(1000) int stomps,
                                @Min(0) @Max(600000) int timeMs, boolean cleared) {
    }

    private final ScorePlayService service;

    public PlayScoreGameController(ScorePlayService service) {
        this.service = service;
    }

    @PostMapping("/api/play/games/{game}/start")
    public ScorePlayService.StartResult start(@PathVariable String game) {
        return service.start(PlayContext.current().memberId(), ScoreGame.of(game));
    }

    @PostMapping("/api/play/games/{game}/plays/{playId}/finish")
    public ScorePlayService.FinishResult finish(@PathVariable String game, @PathVariable long playId,
                                                @Valid @RequestBody FinishRequest r) {
        ScoreGame g = ScoreGame.of(game);
        long memberId = PlayContext.current().memberId();
        return switch (g) {
            case CATCH -> service.finish(memberId, g, playId, r.score(), r.hits(), r.specialHits(), r.sleepyHits());
            case MERGE -> service.finish(memberId, g, playId, r.score(), r.drops(), r.merges(), r.maxTier());
            case RUN -> service.finish(memberId, g, playId, r.score(), r.coins(), r.stomps(), r.timeMs(),
                    r.cleared() ? 1 : 0);
        };
    }
}
