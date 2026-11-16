package com.saeropharm.game.reward;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.play.PlayContext;
import com.saeropharm.game.site.SiteContext;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RewardApiController {

    public record AckRequest(@NotBlank @Pattern(regexp = "^(PAID|REJECTED)$") String status,
                             @Size(max = 200) String reason) {
    }

    public record RewardItem(long id, String code, String label, String userKey, String status,
                             Instant createdAt, String sourceRef) {
    }

    private final RewardService rewards;

    public RewardApiController(RewardService rewards) {
        this.rewards = rewards;
    }

    @GetMapping("/v1/rewards")
    public Map<String, Object> list(@RequestParam(defaultValue = "PENDING") String status,
                                    @RequestParam(defaultValue = "0") long afterId,
                                    @RequestParam(defaultValue = "100") int limit) {
        if (!List.of("PENDING", "PAID", "REJECTED", "ALL").contains(status)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION", "status 값이 올바르지 않습니다.");
        }
        List<RewardItem> items = rewards.list(SiteContext.current().id(), "ALL".equals(status) ? null : status,
                        afterId, limit).stream()
                .map(e -> new RewardItem(e.id(), e.rewardCode(), e.label(), e.userKey(), e.status(), e.createdAt(),
                        e.sourceRef()))
                .toList();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("items", items);
        body.put("nextAfterId", items.isEmpty() ? afterId : items.get(items.size() - 1).id());
        return body;
    }

    @PostMapping("/v1/rewards/{id}/ack")
    public Map<String, Object> ack(@PathVariable long id, @Valid @RequestBody AckRequest req) {
        RewardEvent e = rewards.ack(SiteContext.current().id(), id, req.status(), req.reason());
        return Map.of("id", e.id(), "status", e.status());
    }

    @GetMapping("/api/play/rewards")
    public Map<String, Object> mine(@RequestParam(defaultValue = "20") int limit) {
        return Map.of("items", rewards.forMember(PlayContext.current().memberId(), limit));
    }
}
