package com.saeropharm.game.console;

import com.saeropharm.game.site.Site;
import com.saeropharm.game.site.SiteApiKeys;
import com.saeropharm.game.site.SiteMapper;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Controller
public class ConsoleSiteController {

    private static final Pattern SITE_ID = Pattern.compile("^[a-z0-9-]{2,40}$");

    private final SiteMapper sites;
    private final ConsoleAccess access;

    public ConsoleSiteController(SiteMapper sites, ConsoleAccess access) {
        this.sites = sites;
        this.access = access;
    }

    @GetMapping("/console/login")
    public String login() {
        return "console/login";
    }

    @GetMapping("/console")
    public String home() {
        return "redirect:/console/sites";
    }

    @GetMapping("/console/sites")
    public String list(@AuthenticationPrincipal AdminPrincipal admin, Model model) {
        List<Site> visible = sites.findAll().stream().filter(s -> admin.canAccess(s.id())).toList();
        model.addAttribute("sites", visible);
        model.addAttribute("admin", admin);
        return "console/sites";
    }

    @PostMapping("/console/sites")
    @Transactional
    public String create(@AuthenticationPrincipal AdminPrincipal admin, @RequestParam String id,
                         @RequestParam String name, @RequestParam(required = false) String allowedIps,
                         @RequestParam(required = false) String allowedOrigins, Model model) {
        access.requireSuper(admin);
        model.addAttribute("admin", admin);
        if (!SITE_ID.matcher(id).matches() || name.isBlank() || sites.findById(id) != null) {
            model.addAttribute("error", "사이트 ID는 영문 소문자·숫자·하이픈 2~40자이고, 이미 있는 ID는 쓸 수 없어요.");
            model.addAttribute("sites", sites.findAll());
            return "console/sites";
        }
        String key = SiteApiKeys.generate();
        sites.insert(new Site(id, name.trim(), SiteApiKeys.hash(key), blankToNull(allowedIps),
                blankToNull(allowedOrigins), true));
        model.addAttribute("siteId", id);
        model.addAttribute("apiKey", key);
        return "console/site-key";
    }

    @PostMapping("/console/sites/{id}/rotate-key")
    @Transactional
    public String rotate(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id, Model model) {
        access.requireSuper(admin);
        access.requireSite(admin, id);
        String key = SiteApiKeys.generate();
        sites.updateApiKeyHash(id, SiteApiKeys.hash(key));
        model.addAttribute("admin", admin);
        model.addAttribute("siteId", id);
        model.addAttribute("apiKey", key);
        return "console/site-key";
    }

    private static String blankToNull(String v) {
        return v == null || v.isBlank() ? null : v.trim();
    }
}
