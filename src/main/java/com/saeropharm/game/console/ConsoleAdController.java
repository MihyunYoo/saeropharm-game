package com.saeropharm.game.console;

import com.saeropharm.game.ad.AdCreative;
import com.saeropharm.game.ad.AdMapper;
import com.saeropharm.game.ad.AdService;
import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.common.ClockConfig;
import com.saeropharm.game.site.Site;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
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
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Controller
public class ConsoleAdController {

    static final Map<String, String> CATEGORIES = new java.util.LinkedHashMap<>();

    static {
        CATEGORIES.put("OTC", "일반의약품");
        CATEGORIES.put("RX", "전문의약품");
        CATEGORIES.put("HFOOD", "건강기능식품");
        CATEGORIES.put("QUASI", "의약외품");
        CATEGORIES.put("ETC", "기타·기획전");
    }

    private final ConsoleAccess access;
    private final AdMapper ads;
    private final MediaStorage media;

    public ConsoleAdController(ConsoleAccess access, AdMapper ads, MediaStorage media) {
        this.access = access;
        this.ads = ads;
        this.media = media;
    }

    @GetMapping("/console/sites/{id}/ads")
    public String list(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id, Model model) {
        Site site = access.requireSite(admin, id);
        Map<Long, Map<String, Object>> totals = new HashMap<>();
        for (Map<String, Object> row : ads.totals(id)) {
            totals.put(((Number) row.get("creativeId")).longValue(), row);
        }
        model.addAttribute("site", site);
        model.addAttribute("ads", ads.findAllBySite(id));
        model.addAttribute("totals", totals);
        model.addAttribute("categories", CATEGORIES);
        return "console/ads";
    }

    @GetMapping("/console/sites/{id}/ads/new")
    public String newForm(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id, Model model) {
        Site site = access.requireSite(admin, id);
        fillForm(model, site, null);
        return "console/ad-edit";
    }

    @GetMapping("/console/sites/{id}/ads/{adId}")
    public String editForm(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id,
                           @PathVariable long adId, Model model) {
        Site site = access.requireSite(admin, id);
        fillForm(model, site, requireAd(id, adId));
        return "console/ad-edit";
    }

    @PostMapping({"/console/sites/{id}/ads", "/console/sites/{id}/ads/{adId}"})
    @Transactional
    public String save(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id,
                       @PathVariable(required = false) Long adId, @RequestParam String title,
                       @RequestParam(required = false) String subtitle,
                       @RequestParam(required = false) String imageUrl,
                       @RequestParam(required = false) MultipartFile image, @RequestParam String linkUrl,
                       @RequestParam String category, @RequestParam String startAt, @RequestParam String endAt,
                       @RequestParam(defaultValue = "100") int priority,
                       @RequestParam(defaultValue = "false") boolean active, Model model) {
        Site site = access.requireSite(admin, id);
        AdCreative existing = adId == null ? null : requireAd(id, adId);
        String error = null;
        Instant start = null;
        Instant end = null;
        try {
            start = LocalDateTime.parse(startAt).atZone(ClockConfig.ZONE).toInstant();
            end = LocalDateTime.parse(endAt).atZone(ClockConfig.ZONE).toInstant();
        } catch (DateTimeParseException e) {
            error = "노출 기간 형식이 올바르지 않습니다.";
        }
        if (title.isBlank()) {
            error = "제목은 필수예요.";
        } else if (!linkUrl.startsWith("https://") && !linkUrl.startsWith("http://")) {
            error = "이동 주소는 http(s):// 로 시작해야 해요.";
        } else if (!CATEGORIES.containsKey(category)) {
            error = "구분 값이 올바르지 않습니다.";
        } else if (start != null && end != null && end.isBefore(start)) {
            error = "종료일이 시작일보다 빠릅니다.";
        }
        String finalImage = blankToNull(imageUrl);
        if (error == null && image != null && !image.isEmpty()) {
            try {
                finalImage = media.store(image);
            } catch (ApiException e) {
                error = e.getMessage();
            }
        }
        if (error == null && finalImage == null && existing != null) {
            finalImage = existing.imageUrl();
        }
        if (error == null && finalImage == null) {
            error = "이미지를 올리거나 이미지 주소를 넣어 주세요.";
        }
        if (error != null) {
            fillForm(model, site, existing);
            model.addAttribute("error", error);
            return "console/ad-edit";
        }
        AdCreative c = new AdCreative(adId == null ? 0 : adId, id, AdService.RESULT_CARD, title.trim(),
                blankToNull(subtitle), finalImage, linkUrl.trim(), category, start, end, priority, active);
        if (adId == null) {
            ads.insert(c);
        } else {
            ads.update(c);
        }
        return "redirect:/console/sites/" + id + "/ads?saved";
    }

    private AdCreative requireAd(String siteId, long adId) {
        AdCreative c = ads.findById(adId);
        if (c == null || !c.siteId().equals(siteId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        return c;
    }

    private void fillForm(Model model, Site site, AdCreative ad) {
        model.addAttribute("site", site);
        model.addAttribute("ad", ad);
        model.addAttribute("categories", CATEGORIES);
        model.addAttribute("startAt", ad == null ? "" : LocalDateTime.ofInstant(ad.startAt(), ClockConfig.ZONE)
                .toString().substring(0, 16));
        model.addAttribute("endAt", ad == null ? "" : LocalDateTime.ofInstant(ad.endAt(), ClockConfig.ZONE)
                .toString().substring(0, 16));
    }

    private static String blankToNull(String v) {
        return v == null || v.isBlank() ? null : v.trim();
    }
}
