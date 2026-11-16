package com.saeropharm.game.support;

import org.springframework.jdbc.core.JdbcTemplate;

/** 테스트용 도감판·칸 준비. */
public final class TestBoards {

    private TestBoards() {
    }

    /** 표준 9칸 판(4=LEGEND, 1·7=RARE)을 만들고 판 id를 돌려준다. */
    public static long insertStandardBoard(JdbcTemplate jdbc, String siteId, String code, int sortOrder) {
        return insertBoard(jdbc, siteId, code, sortOrder, new int[] {0, 1, 2, 3, 4, 5, 6, 7, 8});
    }

    public static long insertBoard(JdbcTemplate jdbc, String siteId, String code, int sortOrder, int[] positions) {
        jdbc.update("insert into board(site_id, code, name, sort_order, active) values (?,?,?,?,true)",
                siteId, code, code + " 판", sortOrder);
        long boardId = jdbc.queryForObject("select id from board where site_id=? and code=?", Long.class,
                siteId, code);
        for (int pos : positions) {
            String rarity = pos == 4 ? "LEGEND" : (pos == 1 || pos == 7) ? "RARE" : "COMMON";
            jdbc.update("insert into board_cell(board_id, pos, name, rarity, tint, info_title, info_body) "
                            + "values (?,?,?,?,?,?,?)",
                    boardId, pos, "칸" + pos, rarity, "#FFCF4A", "정보" + pos, "본문" + pos);
        }
        return boardId;
    }

    public static long cellId(JdbcTemplate jdbc, long boardId, int pos) {
        return jdbc.queryForObject("select id from board_cell where board_id=? and pos=?", Long.class, boardId, pos);
    }

    public static void own(JdbcTemplate jdbc, long memberId, long boardId, int... positions) {
        for (int pos : positions) {
            jdbc.update("insert into member_cell(member_id, cell_id, cnt) values (?,?,1)", memberId,
                    cellId(jdbc, boardId, pos));
        }
    }

    public static void openSite(JdbcTemplate jdbc, String siteId) {
        jdbc.update("insert into site_setting(site_id, setting_key, setting_value) values (?, 'site.open', 'true')",
                siteId);
    }
}
