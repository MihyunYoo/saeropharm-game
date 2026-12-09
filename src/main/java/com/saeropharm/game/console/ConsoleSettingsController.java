package com.saeropharm.game.console;

import com.saeropharm.game.draw.DrawEngine;
import com.saeropharm.game.settings.SettingsService;
import com.saeropharm.game.site.Site;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Controller
public class ConsoleSettingsController {

    /** 화면 표시용 설명. */
    static final Map<String, String> LABELS = new LinkedHashMap<>();

    static {
        LABELS.put("site.open", "게임 오픈 (사이트 버튼 노출) — 법무 승인 후 켜기");
        LABELS.put("chance.attendance", "출석 기회 (하루)");
        LABELS.put("chance.browse", "둘러보기 미션 기회 (하루)");
        LABELS.put("chance.order", "주문 완료 기회 (하루)");
        LABELS.put("event.orderCompleted.enabled", "구매 연동 기회 — 법무 승인 후 켜기");
        LABELS.put("weight.common", "등급 가중치: 일반");
        LABELS.put("weight.rare", "등급 가중치: 희귀");
        LABELS.put("weight.legend", "등급 가중치: 전설");
        LABELS.put("pity.newCellAfterDuplicates", "새 칸 보장: 연속 중복 몇 번 뒤");
        LABELS.put("pity.rareWithin", "희귀 보장: 몇 번 안에");
        LABELS.put("pacing.newCellProbStart", "새 칸 확률: 시작 (0~1)");
        LABELS.put("pacing.newCellProbEnd", "새 칸 확률: 판이 거의 찼을 때 (0~1)");
        LABELS.put("chance.special", "특별한 친구를 잡으면 주는 뽑기 기회 (하루 첫 번째만)");
        LABELS.put("game.catch.dailyPlays", "세균 잡기 하루 판수");
        LABELS.put("game.merge.dailyPlays", "알약 합치기 하루 판수");
        LABELS.put("game.run.dailyPlays", "새로 달리기 하루 판수");
        LABELS.put("game.bake.dailyPlays", "새로빵 굽기 하루 판수");
        LABELS.put("game.smash.dailyPlays", "세균 팡팡 하루 판수");
        LABELS.put("game.basket.dailyPlays", "약 바구니 하루 판수");
        LABELS.put("game.claw.enabled", "게임 적용: 새로팜 뽑기");
        LABELS.put("game.catch.enabled", "게임 적용: 세균 잡기");
        LABELS.put("game.merge.enabled", "게임 적용: 알약 합치기");
        LABELS.put("game.run.enabled", "게임 적용: 새로 달리기");
        LABELS.put("game.bake.enabled", "게임 적용: 새로빵 굽기");
        LABELS.put("game.smash.enabled", "게임 적용: 세균 팡팡");
        LABELS.put("game.basket.enabled", "게임 적용: 약 바구니");
        LABELS.put("game.claw.view3d", "뽑기 화면: 3D 인형뽑기 (켜짐 = 3D · 꺼짐 = 2D)");
    }

    private final SettingsService settings;
    private final ConsoleAccess access;

    public ConsoleSettingsController(SettingsService settings, ConsoleAccess access) {
        this.settings = settings;
        this.access = access;
    }

    @GetMapping("/console/sites/{id}/settings")
    public String page(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id,
                       @RequestParam(required = false) Boolean simulate, Model model) {
        Site site = access.requireSite(admin, id);
        fill(model, admin, site, settings.raw(id));
        if (Boolean.TRUE.equals(simulate)) {
            model.addAttribute("simulation", DrawEngine.simulate(settings.get(id), 2, 60, 2000, 1L));
        }
        return "console/settings";
    }

    @PostMapping("/console/sites/{id}/settings")
    @Transactional
    public String save(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id,
                       @RequestParam Map<String, String> params, Model model) {
        Site site = access.requireSite(admin, id);
        List<String> errors = new ArrayList<>();
        for (String key : SettingsService.DEFAULTS.keySet()) {
            String value = params.get(key);
            if (value != null && !SettingsService.isValid(key, value)) {
                errors.add("설정 값이 올바르지 않습니다: " + LABELS.getOrDefault(key, key));
            }
        }
        if (!errors.isEmpty()) {
            Map<String, String> shown = new LinkedHashMap<>(settings.raw(id));
            params.forEach((k, v) -> {
                if (shown.containsKey(k)) {
                    shown.put(k, v);
                }
            });
            fill(model, admin, site, shown);
            model.addAttribute("errors", errors);
            return "console/settings";
        }
        for (String key : SettingsService.DEFAULTS.keySet()) {
            String value = params.get(key);
            if (value != null) {
                settings.update(id, key, value, admin.getUsername());
            }
        }
        return "redirect:/console/sites/" + id + "/settings?saved";
    }

    private void fill(Model model, AdminPrincipal admin, Site site, Map<String, String> values) {
        model.addAttribute("admin", admin);
        model.addAttribute("site", site);
        model.addAttribute("values", values);
        model.addAttribute("labels", LABELS);
        model.addAttribute("audit", settings.recentAudit(site.id(), 20));
    }
}
