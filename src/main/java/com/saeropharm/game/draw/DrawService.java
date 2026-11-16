package com.saeropharm.game.draw;

import com.saeropharm.game.ad.AdCreative;
import com.saeropharm.game.ad.AdService;
import com.saeropharm.game.board.Bingo;
import com.saeropharm.game.board.Board;
import com.saeropharm.game.board.BoardCell;
import com.saeropharm.game.board.BoardMapper;
import com.saeropharm.game.board.BoardService;
import com.saeropharm.game.chance.ChanceService;
import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.member.Member;
import com.saeropharm.game.member.MemberMapper;
import com.saeropharm.game.ranking.RankingService;
import com.saeropharm.game.reward.RewardDto;
import com.saeropharm.game.reward.RewardService;
import com.saeropharm.game.settings.SettingsService;
import com.saeropharm.game.settings.SiteSettings;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.random.RandomGenerator;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 뽑기 한 번의 전체 처리. 회원 행을 잠가 기회 차감과 결과 기록을 한 번에 처리한다. */
@Service
public class DrawService {

    private final MemberMapper members;
    private final BoardService boardService;
    private final BoardMapper boards;
    private final DrawMapper drawMapper;
    private final ChanceService chances;
    private final SettingsService settings;
    private final RewardService rewards;
    private final AdService ads;
    private final RandomGenerator random;
    private final RankingService ranking;
    private final Clock clock;

    public DrawService(MemberMapper members, BoardService boardService, BoardMapper boards, DrawMapper drawMapper,
                       ChanceService chances, SettingsService settings, RewardService rewards, AdService ads,
                       RandomGenerator random, RankingService ranking, Clock clock) {
        this.ranking = ranking;
        this.members = members;
        this.boardService = boardService;
        this.boards = boards;
        this.drawMapper = drawMapper;
        this.chances = chances;
        this.settings = settings;
        this.rewards = rewards;
        this.ads = ads;
        this.random = random;
        this.clock = clock;
    }

    @Transactional
    public DrawResult draw(long memberId, String requestId) {
        Member m = members.lockById(memberId);
        if (m == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND", "사용자를 찾을 수 없습니다.");
        }

        DrawMapper.DrawLogRow previous = drawMapper.findByRequest(memberId, requestId);
        if (previous != null) {
            return replay(m, previous);
        }

        SiteSettings s = settings.get(m.siteId());
        if (!s.open() && !m.rankExcluded()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "SITE_CLOSED", "아직 오픈 전이에요.");
        }
        if (chances.remaining(memberId) <= 0) {
            throw new ApiException(HttpStatus.CONFLICT, "NO_CHANCE", "오늘 남은 기회가 없어요.");
        }

        Board board = boardService.activeBoard(m);
        List<BoardCell> cells = boards.findCells(board.id());
        if (cells.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "NO_BOARD", "도감판에 칸이 없습니다.");
        }
        Set<Long> ownedIds = new HashSet<>(boards.ownedCellIds(memberId, board.id()));
        Set<Integer> ownedPositionsBefore = new HashSet<>(boards.ownedPositions(memberId, board.id()));
        List<CellView> views = cells.stream()
                .map(c -> new CellView(c.id(), c.position(), c.rarity(), ownedIds.contains(c.id())))
                .toList();
        PityState pity = Optional.ofNullable(drawMapper.findPity(memberId, board.id())).orElse(PityState.ZERO);

        DrawOutcome out = new DrawEngine(random).draw(new DrawInput(views, pity, s));
        BoardCell picked = cells.stream().filter(c -> c.id() == out.cell().cellId()).findFirst().orElseThrow();

        DrawMapper.NewDraw row = new DrawMapper.NewDraw();
        row.memberId = memberId;
        row.boardId = board.id();
        row.cellId = picked.id();
        row.rarity = picked.rarity().name();
        row.isNew = out.isNew();
        row.playDate = chances.today();
        row.requestId = requestId;
        drawMapper.insertDraw(row);

        if (drawMapper.incrementCell(memberId, picked.id()) == 0) {
            drawMapper.insertCell(memberId, picked.id());
        }
        PityState next = out.nextPity();
        if (drawMapper.updatePity(memberId, board.id(), next.dupStreak(), next.sinceRare()) == 0) {
            drawMapper.insertPity(memberId, board.id(), next.dupStreak(), next.sinceRare());
        }

        List<Integer> newLines = Bingo.newlyCompleted(ownedPositionsBefore, picked.position());
        int ownedAfter = ownedPositionsBefore.size() + (out.isNew() ? 1 : 0);
        boolean boardCompleted = out.isNew() && ownedAfter == cells.size();

        if (out.isNew()) {
            ranking.record(m.siteId(), memberId, RankingService.COLLECTION,
                    boards.countOwnedInSite(memberId, m.siteId()));
        }

        // 영업·직원·테스트(랭킹 제외) 계정은 참여만 하고 리워드는 받지 않는다(스펙 15절).
        List<RewardDto> rewardList = m.rankExcluded() ? List.of()
                : rewards.onDraw(memberId, m.siteId(), row.id, picked.rarity(), board.id(), newLines, boardCompleted);

        Optional<AdCreative> ad = ads.pickResultCard(m.siteId(), clock.instant());
        ad.ifPresent(a -> drawMapper.setCreative(row.id, a.id()));

        return new DrawResult(row.id, board.id(), toDto(picked), out.isNew(), ownedAfter, newLines, boardCompleted,
                chances.remaining(memberId), ad.map(DrawService::toDto).orElse(null), rewardList);
    }

    /** 같은 요청 id로 다시 오면 기회를 다시 차감하지 않고 기록된 결과를 돌려준다. */
    private DrawResult replay(Member m, DrawMapper.DrawLogRow previous) {
        BoardCell cell = boards.findCell(previous.cellId());
        int owned = boards.ownedPositions(m.id(), previous.boardId()).size();
        DrawResult.AdCardDto adCard = null;
        if (previous.creativeId() != null) {
            adCard = Optional.ofNullable(ads.findById(previous.creativeId())).map(DrawService::toDto).orElse(null);
        }
        return new DrawResult(previous.id(), previous.boardId(), toDto(cell), previous.isNew(), owned, List.of(),
                false, chances.remaining(m.id()), adCard, List.of());
    }

    private static DrawResult.CellDto toDto(BoardCell c) {
        return new DrawResult.CellDto(c.position(), c.name(), c.rarity().name(), c.imageUrl(), c.tint());
    }

    private static DrawResult.AdCardDto toDto(AdCreative a) {
        return new DrawResult.AdCardDto(a.id(), a.title(), a.subtitle(), a.imageUrl(), a.linkUrl());
    }
}
