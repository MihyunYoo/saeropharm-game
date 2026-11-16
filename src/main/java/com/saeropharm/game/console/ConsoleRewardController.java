package com.saeropharm.game.console;

import com.saeropharm.game.reward.RewardMapper;
import com.saeropharm.game.reward.RewardRule;
import com.saeropharm.game.reward.RewardService;
import com.saeropharm.game.site.Site;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;

@Controller
public class ConsoleRewardController {

    static final Map<String, String> DESCRIPTIONS = new LinkedHashMap<>();

    static {
        DESCRIPTIONS.put("CLAW_COMMON", "뽑기 결과: 일반 등급");
        DESCRIPTIONS.put("CLAW_RARE", "뽑기 결과: 희귀 등급");
        DESCRIPTIONS.put("CLAW_LEGEND", "뽑기 결과: 전설 등급");
        DESCRIPTIONS.put("BINGO_LINE", "도감판 빙고 한 줄 완성");
        DESCRIPTIONS.put("BOARD_COMPLETE", "도감판 9칸 모두 완성");
    }

    private final ConsoleAccess access;
    private final RewardMapper rewards;
    private final RewardService rewardService;

    public ConsoleRewardController(ConsoleAccess access, RewardMapper rewards, RewardService rewardService) {
        this.access = access;
        this.rewards = rewards;
        this.rewardService = rewardService;
    }

    @GetMapping("/console/sites/{id}/rewards")
    public String rules(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id, Model model) {
        Site site = access.requireSite(admin, id);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (String code : RewardRule.CODES) {
            RewardRule rule = rewards.findRule(id, code);
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("code", code);
            row.put("description", DESCRIPTIONS.get(code));
            row.put("label", rule == null ? "" : rule.label());
            row.put("active", rule != null && rule.active());
            rows.add(row);
        }
        model.addAttribute("site", site);
        model.addAttribute("rows", rows);
        return "console/rewards";
    }

    @PostMapping("/console/sites/{id}/rewards")
    @Transactional
    public String save(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id,
                       @RequestParam String code, @RequestParam String label,
                       @RequestParam(defaultValue = "false") boolean active) {
        access.requireSite(admin, id);
        if (!RewardRule.CODES.contains(code) || label.isBlank() || label.length() > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (rewards.findRule(id, code) == null) {
            rewards.insertRule(id, code, label.trim(), active);
        } else {
            rewards.updateRule(id, code, label.trim(), active);
        }
        return "redirect:/console/sites/" + id + "/rewards?saved";
    }

    @GetMapping("/console/sites/{id}/reward-events")
    public String events(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id,
                         @RequestParam(defaultValue = "ALL") String status, Model model) {
        Site site = access.requireSite(admin, id);
        String filter = List.of("PENDING", "PAID", "REJECTED").contains(status) ? status : null;
        model.addAttribute("site", site);
        model.addAttribute("status", filter == null ? "ALL" : filter);
        model.addAttribute("events", rewardService.list(id, filter, 0, 500));
        return "console/reward-events";
    }
}
