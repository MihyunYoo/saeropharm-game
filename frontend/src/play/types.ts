export interface BoardSummary {
  id: number;
  code: string;
  name: string;
  owned: number;
  bingoLines: number[];
}

export interface Me {
  displayName: string;
  remaining: number;
  open: boolean;
  activeBoardId: number | null;
  boards: BoardSummary[];
  guide: { rates: { common: number; rare: number; legend: number }; noCarryOver: boolean };
  games: Partial<Record<ScoreGameKey, { enabled?: boolean; playsLeft: number; dailyPlays: number }>>;
  /** 새로팜 뽑기 적용 여부(사이트 설정) */
  clawEnabled?: boolean;
  /** 뽑기 화면을 3D 인형뽑기로 보여 줄지(사이트 설정) */
  claw3d?: boolean;
}

export type ScoreGameKey = 'catch' | 'merge' | 'run' | 'bake' | 'smash' | 'basket';

export interface GameStart {
  playId: number;
  game: ScoreGameKey;
  seed: number;
  durationMs: number;
  specials: { atMs: number; hole: number }[];
  playsLeft: number;
}

export interface GameFinish {
  playId: number;
  game: ScoreGameKey;
  score: number;
  valid: boolean;
  weekBest: number | null;
  weekRank: number | null;
  monthBest: number | null;
  monthRank: number | null;
  specialChanceGranted: boolean;
  remainingDraws: number;
  playsLeft: number;
  adCard: AdCard | null;
}

export interface FinishSummary {
  score: number;
  pills?: number;
  golds?: number;
  hearts?: number;
  coins?: number;
  stomps?: number;
  timeMs?: number;
  cleared?: boolean;
  hits?: number;
  specialHits?: number;
  sleepyHits?: number;
  drops?: number;
  merges?: number;
  maxTier?: number;
  perfect?: number;
  good?: number;
  burnt?: number;
  orders?: number;
  raw?: number;
  clocks?: number;
  clears?: number;
  timers?: number;
  pouches?: number;
  gold?: number;
  vitamins?: number;
}

export interface BoardCellView {
  position: number;
  name: string;
  rarity: string;
  imageUrl: string | null;
  tint: string | null;
  owned: boolean;
  count: number;
  info?: { title: string | null; body: string | null };
}

export interface BoardView {
  id: number;
  code: string;
  name: string;
  cells: BoardCellView[];
  bingoLines: number[];
  completed: boolean;
}

export interface AdCard {
  id: number;
  title: string;
  subtitle: string | null;
  imageUrl: string;
  linkUrl: string;
}

export interface Reward {
  id: number;
  code: string;
  label: string;
  status: 'PENDING' | 'PAID' | 'REJECTED' | string;
}

export interface DrawResult {
  drawId: number;
  boardId: number;
  cell: { position: number; name: string; rarity: string; imageUrl: string | null; tint: string | null };
  isNew: boolean;
  ownedCount: number;
  newBingoLines: number[];
  boardCompleted: boolean;
  remaining: number;
  adCard: AdCard | null;
  rewards: Reward[];
}

/** 보이는 캡슐 하나(서버가 확률표로 정한 후보) */
export interface Capsule {
  index: number;
  position: number;
  name: string;
  rarity: string;
  imageUrl: string | null;
  tint: string | null;
  isNew: boolean;
}

export interface DrawOffer {
  offerId: number;
  boardId: number;
  capsules: Capsule[];
  remaining: number;
}

export interface RankingRow {
  rank: number;
  displayName: string;
  score: number;
}

export interface Rankings {
  items: RankingRow[];
  me: RankingRow | null;
  /** 이번 달 세균 잡기 1~3위 보상 문구(사이트 리워드 규칙이 켜져 있을 때만) */
  prizes?: string[];
  period?: string;
}

export type ParentMessage =
  | { source: 'saero-game'; type: 'close' }
  | { source: 'saero-game'; type: 'reward'; code: string; label: string }
  | { source: 'saero-game'; type: 'navigate'; url: string };

/** 3×3 빙고 줄(서버 Bingo.LINES와 같은 순서). */
export const BINGO_LINES: number[][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
