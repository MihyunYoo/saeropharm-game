package com.saeropharm.game.reward;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.draw.Rarity;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 리워드 규칙에 맞는 리워드 이벤트 생성과 사이트의 지급 결과 회신.
 * 플랫폼은 "무엇을 달성했는지"만 기록하고, 실제 지급은 사이트가 한다.
 */
@Service
public class RewardService {

    public static final String PENDING = "PENDING";
    public static final String PAID = "PAID";
    public static final String REJECTED = "REJECTED";

    private final RewardMapper mapper;
    private final Clock clock;

    public RewardService(RewardMapper mapper, Clock clock) {
        this.mapper = mapper;
        this.clock = clock;
    }

    public List<RewardDto> onDraw(long memberId, String siteId, long drawId, Rarity rarity, long boardId,
                                  List<Integer> newLines, boolean boardCompleted) {
        List<RewardDto> created = new ArrayList<>();
        emit(created, siteId, memberId, "CLAW_" + rarity.name(), "CLAW:" + drawId);
        for (int line : newLines) {
            emit(created, siteId, memberId, "BINGO_LINE", "BINGO:" + memberId + ":" + boardId + ":" + line);
        }
        if (boardCompleted) {
            emit(created, siteId, memberId, "BOARD_COMPLETE", "BOARD:" + memberId + ":" + boardId);
        }
        return created;
    }

    /** 규칙이 켜져 있으면 리워드 이벤트 하나를 만든다(같은 sourceRef는 한 번만). */
    public java.util.Optional<RewardDto> emitOne(String siteId, long memberId, String code, String sourceRef) {
        List<RewardDto> out = new ArrayList<>();
        emit(out, siteId, memberId, code, sourceRef);
        return out.stream().findFirst();
    }

    private void emit(List<RewardDto> out, String siteId, long memberId, String code, String sourceRef) {
        RewardRule rule = mapper.findActiveRule(siteId, code);
        if (rule == null) {
            return;
        }
        try {
            mapper.insertEvent(siteId, memberId, code, rule.label(), sourceRef, clock.instant());
        } catch (DuplicateKeyException alreadyEmitted) {
            // 같은 달성은 한 번만 기록한다.
        }
        RewardEvent e = mapper.findBySourceRef(siteId, sourceRef);
        out.add(toDto(e));
    }

    public List<RewardEvent> list(String siteId, String status, long afterId, int limit) {
        return mapper.findBySite(siteId, status, afterId, Math.min(Math.max(limit, 1), 500));
    }

    public List<RewardDto> forMember(long memberId, int limit) {
        return mapper.findByMember(memberId, Math.min(Math.max(limit, 1), 100)).stream()
                .map(RewardService::toDto).toList();
    }

    /** 같은 최종 상태 재회신은 무시(멱등), 다른 최종 상태로 바꾸려 하면 409. */
    @Transactional
    public RewardEvent ack(String siteId, long id, String status, String reason) {
        // 행을 먼저 잠가서 동시에 들어온 회신이 같은 PENDING을 보고 둘 다 성공하지 않게 한다.
        java.util.Map<String, Object> locked = mapper.lockById(id);
        if (locked == null || !siteId.equals(locked.get("siteId"))) {
            throw new ApiException(HttpStatus.NOT_FOUND, "REWARD_NOT_FOUND", "리워드 이벤트를 찾을 수 없습니다.");
        }
        String current = String.valueOf(locked.get("status"));
        if (PENDING.equals(current)) {
            mapper.ack(id, status, reason, clock.instant());
            return mapper.findById(id);
        }
        if (current.equals(status)) {
            return mapper.findById(id);
        }
        throw new ApiException(HttpStatus.CONFLICT, "REWARD_ALREADY_ACKED", "이미 다른 결과로 회신된 리워드입니다.");
    }

    static RewardDto toDto(RewardEvent e) {
        return new RewardDto(e.id(), e.rewardCode(), e.label(), e.status());
    }
}
