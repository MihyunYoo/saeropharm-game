package com.saeropharm.game.settings;

import com.saeropharm.game.common.ApiException;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Predicate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 사이트별 운영 설정. 알려진 키만 허용하고 변경 이력을 남긴다. */
@Service
public class SettingsService {

    /** 키 → 기본값. 순서는 콘솔 화면 표시 순서. */
    public static final Map<String, String> DEFAULTS = new LinkedHashMap<>();
    private static final Map<String, Predicate<String>> VALIDATORS = new HashMap<>();

    static {
        def("site.open", "false", SettingsService::isBool);
        def("chance.attendance", "1", v -> isIntIn(v, 0, 10));
        def("chance.browse", "1", v -> isIntIn(v, 0, 10));
        def("chance.order", "1", v -> isIntIn(v, 0, 10));
        def("event.orderCompleted.enabled", "false", SettingsService::isBool);
        def("weight.common", "75", v -> isIntIn(v, 0, 1000));
        def("weight.rare", "22", v -> isIntIn(v, 0, 1000));
        def("weight.legend", "3", v -> isIntIn(v, 0, 1000));
        def("pity.newCellAfterDuplicates", "10", v -> isIntIn(v, 1, 100));
        def("pity.rareWithin", "10", v -> isIntIn(v, 1, 1000));
        def("pacing.newCellProbStart", "0.30", v -> isProb(v));
        def("pacing.newCellProbEnd", "0.05", v -> isProb(v));
        def("chance.special", "1", v -> isIntIn(v, 0, 5));
        def("game.catch.dailyPlays", "3", v -> isIntIn(v, 0, 20));
        def("game.merge.dailyPlays", "3", v -> isIntIn(v, 0, 20));
        def("game.run.dailyPlays", "3", v -> isIntIn(v, 0, 20));
        def("game.bake.dailyPlays", "3", v -> isIntIn(v, 0, 20));
        def("game.smash.dailyPlays", "3", v -> isIntIn(v, 0, 20));
        def("game.basket.dailyPlays", "3", v -> isIntIn(v, 0, 20));
        // 게임별 적용 여부(사이트마다 골라서 붙인다). 새 게임은 기본 꺼짐.
        def("game.claw.enabled", "true", SettingsService::isBool);
        def("game.catch.enabled", "true", SettingsService::isBool);
        def("game.merge.enabled", "true", SettingsService::isBool);
        def("game.run.enabled", "false", SettingsService::isBool);
        def("game.bake.enabled", "false", SettingsService::isBool);
        def("game.smash.enabled", "false", SettingsService::isBool);
        def("game.basket.enabled", "false", SettingsService::isBool);
        // 뽑기 화면: 켜면 3D 인형뽑기(십자 버튼으로 집게 이동 → 내리기), 끄면 2D 타이밍 뽑기
        def("game.claw.view3d", "false", SettingsService::isBool);
    }

    public boolean getBool(String siteId, String key) {
        return Boolean.parseBoolean(raw(siteId).get(key));
    }

    /** 정수 설정 하나(SiteSettings에 없는 게임별 값). */
    public int getInt(String siteId, String key) {
        return Integer.parseInt(raw(siteId).get(key));
    }

    private static void def(String key, String value, Predicate<String> validator) {
        DEFAULTS.put(key, value);
        VALIDATORS.put(key, validator);
    }

    private final SettingsMapper mapper;

    public SettingsService(SettingsMapper mapper) {
        this.mapper = mapper;
    }

    public java.util.List<Map<String, Object>> recentAudit(String siteId, int limit) {
        return mapper.recentAudit(siteId, limit);
    }

    public Map<String, String> raw(String siteId) {
        Map<String, String> values = new LinkedHashMap<>(DEFAULTS);
        for (Map<String, Object> row : mapper.findAll(siteId)) {
            String key = String.valueOf(row.get("k"));
            if (DEFAULTS.containsKey(key)) {
                values.put(key, String.valueOf(row.get("v")));
            }
        }
        return values;
    }

    public SiteSettings get(String siteId) {
        Map<String, String> v = raw(siteId);
        return new SiteSettings(
                Integer.parseInt(v.get("chance.attendance")),
                Integer.parseInt(v.get("chance.browse")),
                Integer.parseInt(v.get("chance.order")),
                Boolean.parseBoolean(v.get("event.orderCompleted.enabled")),
                Boolean.parseBoolean(v.get("site.open")),
                Integer.parseInt(v.get("weight.common")),
                Integer.parseInt(v.get("weight.rare")),
                Integer.parseInt(v.get("weight.legend")),
                Integer.parseInt(v.get("pity.newCellAfterDuplicates")),
                Integer.parseInt(v.get("pity.rareWithin")),
                Double.parseDouble(v.get("pacing.newCellProbStart")),
                Double.parseDouble(v.get("pacing.newCellProbEnd")));
    }

    public static boolean isValid(String key, String value) {
        Predicate<String> validator = VALIDATORS.get(key);
        return validator != null && value != null && validator.test(value.trim());
    }

    @Transactional
    public void update(String siteId, String key, String value, String changedBy) {
        String trimmed = value == null ? "" : value.trim();
        if (!isValid(key, trimmed)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SETTING_INVALID", "설정 값이 올바르지 않습니다: " + key);
        }
        String old = mapper.findValue(siteId, key);
        if (old == null) {
            mapper.insert(siteId, key, trimmed);
        } else if (old.equals(trimmed)) {
            return;
        } else {
            mapper.update(siteId, key, trimmed);
        }
        mapper.insertAudit(siteId, key, old, trimmed, changedBy);
    }

    private static boolean isBool(String v) {
        return "true".equals(v) || "false".equals(v);
    }

    private static boolean isIntIn(String v, int min, int max) {
        try {
            int n = Integer.parseInt(v);
            return n >= min && n <= max;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    private static boolean isProb(String v) {
        try {
            double d = Double.parseDouble(v);
            return d >= 0.0 && d <= 1.0;
        } catch (NumberFormatException e) {
            return false;
        }
    }
}
