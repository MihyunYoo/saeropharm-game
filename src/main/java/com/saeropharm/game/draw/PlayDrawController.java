package com.saeropharm.game.draw;

import com.saeropharm.game.play.PlayContext;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PlayDrawController {

    /** offerId·pick: 보이는 캡슐 중 고른 것. 없으면 서버가 바로 고른다(예전 방식). */
    public record DrawRequest(@NotBlank @Pattern(regexp = "^[A-Za-z0-9_-]{8,64}$") String requestId,
                              Long offerId, @jakarta.validation.constraints.Min(0)
                              @jakarta.validation.constraints.Max(20) Integer pick) {
    }

    private final DrawService draws;

    public PlayDrawController(DrawService draws) {
        this.draws = draws;
    }

    @PostMapping("/api/play/draw")
    public DrawResult draw(@Valid @RequestBody DrawRequest req) {
        return draws.draw(PlayContext.current().memberId(), req.requestId(), req.offerId(), req.pick());
    }

    @PostMapping("/api/play/draw/offer")
    public DrawService.OfferView offer() {
        return draws.offer(PlayContext.current().memberId());
    }
}
