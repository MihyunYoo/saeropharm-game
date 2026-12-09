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
 * / run → coins, stomps, timeMs, clears, timers, pouches / bake → perfect, good, burnt, orders, raw, clocks
 * / smash → perfect, good, gold, vitamins / basket → pills, golds, hearts.
 */
@RestController
public class PlayScoreGameController {

    public record FinishRequest(@Min(-100000) @Max(1000000) int score,
                                @Min(0) @Max(100000) int hits, @Min(0) @Max(100) int specialHits,
                                @Min(0) @Max(100000) int sleepyHits,
                                @Min(0) @Max(100000) int drops, @Min(0) @Max(100000) int merges,
                                @Min(0) @Max(100) int maxTier,
                                @Min(0) @Max(1000) int coins, @Min(0) @Max(1000) int stomps,
                                @Min(0) @Max(600000) int timeMs, boolean cleared,
                                @Min(0) @Max(1000) int perfect, @Min(0) @Max(1000) int good,
                                @Min(0) @Max(1000) int burnt, @Min(0) @Max(1000) int orders,
                                @Min(0) @Max(1000) int raw, @Min(0) @Max(1000) int clocks,
                                @Min(0) @Max(1000) int clears, @Min(0) @Max(1000) int timers,
                                @Min(0) @Max(1000) int pouches,
                                @Min(0) @Max(5000) int gold, @Min(0) @Max(5000) int vitamins,
                                @Min(0) @Max(5000) int pills, @Min(0) @Max(5000) int golds,
                                @Min(0) @Max(1000) int hearts) {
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
                    r.clears(), r.timers(), r.pouches());
            case BAKE -> service.finish(memberId, g, playId, r.score(), r.perfect(), r.good(), r.burnt(), r.orders(),
                    r.raw(), r.clocks());
            case SMASH -> service.finish(memberId, g, playId, r.score(), r.perfect(), r.good(), r.gold(), r.vitamins());
            case BASKET -> service.finish(memberId, g, playId, r.score(), r.pills(), r.golds(), r.hearts());
        };
    }
}
