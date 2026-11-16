package com.saeropharm.game.chance;

import com.saeropharm.game.settings.SettingsService;
import com.saeropharm.game.settings.SiteSettings;
import java.time.Clock;
import java.time.LocalDate;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

/** 하루 기회(한국시간 기준). 남은 기회는 이월하지 않는다. */
@Service
public class ChanceService {

    public static final String ATTENDANCE = "ATTENDANCE";
    public static final String BROWSE = "BROWSE";
    public static final String ORDER = "ORDER";
    public static final String SPECIAL = "SPECIAL";

    private final ChanceMapper mapper;
    private final SettingsService settings;
    private final Clock clock;

    public ChanceService(ChanceMapper mapper, SettingsService settings, Clock clock) {
        this.mapper = mapper;
        this.settings = settings;
        this.clock = clock;
    }

    public LocalDate today() {
        return LocalDate.now(clock);
    }

    public boolean grantAttendanceIfFirst(long memberId, String siteId) {
        return grant(memberId, siteId, ATTENDANCE, null);
    }

    /** 오늘 같은 사유로 이미 받았으면 false. 유니크 키 위반은 트랜잭션을 깨뜨리지 않도록 여기서 처리한다. */
    public boolean grant(long memberId, String siteId, String reason, String ref) {
        SiteSettings s = settings.get(siteId);
        int amount = switch (reason) {
            case ATTENDANCE -> s.attendanceChances();
            case BROWSE -> s.browseChances();
            case ORDER -> s.orderChances();
            case SPECIAL -> settings.getInt(siteId, "chance.special");
            default -> throw new IllegalArgumentException("알 수 없는 기회 사유: " + reason);
        };
        if (amount <= 0) {
            return false;
        }
        try {
            mapper.insert(memberId, today(), reason, amount, ref);
            return true;
        } catch (DuplicateKeyException already) {
            return false;
        }
    }

    public int remaining(long memberId) {
        LocalDate day = today();
        return Math.max(0, mapper.sumGranted(memberId, day) - mapper.countDraws(memberId, day));
    }
}
