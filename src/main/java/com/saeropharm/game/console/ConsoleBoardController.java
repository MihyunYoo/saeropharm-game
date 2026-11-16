package com.saeropharm.game.console;

import com.saeropharm.game.board.Board;
import com.saeropharm.game.board.BoardCell;
import com.saeropharm.game.board.BoardMapper;
import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.draw.Rarity;
import com.saeropharm.game.site.Site;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.dao.DuplicateKeyException;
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
public class ConsoleBoardController {

    private static final Pattern CODE = Pattern.compile("^[a-z0-9-]{2,40}$");
    private static final Pattern TINT = Pattern.compile("^#[0-9A-Fa-f]{6}$");

    private final ConsoleAccess access;
    private final BoardMapper boards;
    private final ConsoleBoardMapper editor;
    private final MediaStorage media;

    public ConsoleBoardController(ConsoleAccess access, BoardMapper boards, ConsoleBoardMapper editor,
                                  MediaStorage media) {
        this.access = access;
        this.boards = boards;
        this.editor = editor;
        this.media = media;
    }

    @GetMapping("/console/sites/{id}/boards")
    public String list(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id, Model model) {
        Site site = access.requireSite(admin, id);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (Board b : boards.findAllBySite(id)) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("board", b);
            row.put("cells", editor.countCells(b.id()));
            rows.add(row);
        }
        model.addAttribute("site", site);
        model.addAttribute("rows", rows);
        return "console/boards";
    }

    @PostMapping("/console/sites/{id}/boards")
    @Transactional
    public String create(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id,
                         @RequestParam String code, @RequestParam String name,
                         @RequestParam(defaultValue = "10") int sortOrder, Model model) {
        Site site = access.requireSite(admin, id);
        if (!CODE.matcher(code).matches() || name.isBlank()) {
            model.addAttribute("error", "코드는 영문 소문자·숫자·하이픈 2~40자, 이름은 필수예요.");
            return list(admin, site.id(), model);
        }
        try {
            editor.insertBoard(id, code, name.trim(), sortOrder);
        } catch (DuplicateKeyException e) {
            model.addAttribute("error", "이미 있는 코드예요.");
            return list(admin, site.id(), model);
        }
        long boardId = boards.findAllBySite(id).stream().filter(b -> b.code().equals(code)).findFirst()
                .orElseThrow().id();
        return "redirect:/console/sites/" + id + "/boards/" + boardId;
    }

    @GetMapping("/console/sites/{id}/boards/{boardId}")
    public String edit(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id,
                       @PathVariable long boardId, Model model) {
        Site site = access.requireSite(admin, id);
        Board board = requireBoard(id, boardId);
        Map<Integer, BoardCell> byPos = new LinkedHashMap<>();
        boards.findCells(boardId).forEach(c -> byPos.put(c.position(), c));
        List<Map<String, Object>> cells = new ArrayList<>();
        for (int pos = 0; pos < 9; pos++) {
            Map<String, Object> cell = new LinkedHashMap<>();
            cell.put("pos", pos);
            cell.put("cell", byPos.get(pos));
            cells.add(cell);
        }
        model.addAttribute("site", site);
        model.addAttribute("board", board);
        model.addAttribute("cells", cells);
        model.addAttribute("rarities", Rarity.values());
        return "console/board-edit";
    }

    @PostMapping("/console/sites/{id}/boards/{boardId}/cells/{pos}")
    @Transactional
    public String saveCell(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id,
                           @PathVariable long boardId, @PathVariable int pos, @RequestParam String name,
                           @RequestParam String rarity, @RequestParam(required = false) String tint,
                           @RequestParam(required = false) String infoTitle,
                           @RequestParam(required = false) String infoBody,
                           @RequestParam(required = false) MultipartFile image, Model model) {
        access.requireSite(admin, id);
        requireBoard(id, boardId);
        if (pos < 0 || pos > 8 || name.isBlank() || !isRarity(rarity)
                || (tint != null && !tint.isBlank() && !TINT.matcher(tint).matches())) {
            model.addAttribute("error", "칸 이름·등급·색상(#RRGGBB) 값을 확인해 주세요.");
            return edit(admin, id, boardId, model);
        }
        String imageUrl = null;
        if (image != null && !image.isEmpty()) {
            try {
                imageUrl = media.store(image);
            } catch (ApiException e) {
                model.addAttribute("error", e.getMessage());
                return edit(admin, id, boardId, model);
            }
        }
        String t = blankToNull(tint);
        if (editor.updateCell(boardId, pos, name.trim(), rarity, imageUrl, t, blankToNull(infoTitle),
                blankToNull(infoBody)) == 0) {
            editor.insertCell(boardId, pos, name.trim(), rarity, imageUrl, t, blankToNull(infoTitle),
                    blankToNull(infoBody));
        }
        return "redirect:/console/sites/" + id + "/boards/" + boardId + "?saved";
    }

    @PostMapping("/console/sites/{id}/boards/{boardId}/active")
    @Transactional
    public String setActive(@AuthenticationPrincipal AdminPrincipal admin, @PathVariable String id,
                            @PathVariable long boardId, @RequestParam boolean active, Model model) {
        access.requireSite(admin, id);
        requireBoard(id, boardId);
        if (active && editor.countCells(boardId) < 9) {
            model.addAttribute("error", "도감판을 켜려면 9칸을 모두 채워야 해요.");
            return edit(admin, id, boardId, model);
        }
        editor.setActive(boardId, active);
        return "redirect:/console/sites/" + id + "/boards/" + boardId;
    }

    private Board requireBoard(String siteId, long boardId) {
        Board b = boards.findById(boardId);
        if (b == null || !b.siteId().equals(siteId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        return b;
    }

    private static boolean isRarity(String r) {
        for (Rarity x : Rarity.values()) {
            if (x.name().equals(r)) {
                return true;
            }
        }
        return false;
    }

    private static String blankToNull(String v) {
        return v == null || v.isBlank() ? null : v.trim();
    }
}
