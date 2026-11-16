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

    public record DrawRequest(@NotBlank @Pattern(regexp = "^[A-Za-z0-9_-]{8,64}$") String requestId) {
    }

    private final DrawService draws;

    public PlayDrawController(DrawService draws) {
        this.draws = draws;
    }

    @PostMapping("/api/play/draw")
    public DrawResult draw(@Valid @RequestBody DrawRequest req) {
        return draws.draw(PlayContext.current().memberId(), req.requestId());
    }
}
