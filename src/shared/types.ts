export type Cell = '.' | 'T' | 'G';
export type Side = 'T' | 'G';
export type PuzzleKind = 'trap' | 'strike' | 'hold';
export type Difficulty = 'easy' | 'medium' | 'hard' | 'boss';
export type Wdl = 'W' | 'D' | 'L';

export interface BoardState {
  cells: Cell[];
  hand: number;
  captured: number;
  turn: Side;
}

export interface Move {
  from: number | null;
  to: number;
  over?: number;
}

export interface BotPicks {
  greedy?: string;
  phantom?: string;
  alphazero?: string;
}

export interface PuzzleMoveOutcome {
  ok: boolean;
  wdl: Wdl;
  reply?: string;
  next?: string;
  solved?: boolean;
  why?: string;
}

export interface PuzzleNode {
  moves: Record<string, PuzzleMoveOutcome>;
}

export interface PuzzleRecord {
  id: string;
  number: number;
  dayLabel: string;
  kind: PuzzleKind;
  difficulty: Difficulty;
  side: Side;
  par: number;
  goal: string;
  start: string;
  botPicks?: BotPicks;
  nodes: Record<string, PuzzleNode>;
}

export interface PublicPuzzleMeta {
  id: string;
  number: number;
  dayLabel: string;
  kind: PuzzleKind;
  difficulty: Difficulty;
  side: Side;
  par: number;
  goal: string;
  start: string;
}

export interface UserPuzzleState {
  tries: number;
  solved: boolean;
  firstMove?: string;
  solvedAt?: number;
}

export interface StreakState {
  current: number;
  best: number;
  lastDay: number;
}

export interface PublicStats {
  solvers: number;
  avgTries: number;
  firstTryRate: number;
}

export interface InitResponse {
  puzzle: PublicPuzzleMeta;
  user: {
    username: string;
    state: UserPuzzleState;
    streak: StreakState;
  };
  stats: PublicStats;
  postUrl?: string;
  todayNumber?: number;
}

export interface MoveResponse {
  ok: boolean;
  wdl: Wdl;
  reply?: string;
  next?: string;
  solved: boolean;
  why?: string;
  tries: number;
  streak?: StreakState;
}

export interface HeatmapEntry {
  move: string;
  count: number;
  pct: number;
  isOptimal: boolean;
  bots: string[];
}

export interface HeatmapResponse {
  puzzleNumber: number;
  totalFirstMoves: number;
  entries: HeatmapEntry[];
  botPicks: BotPicks;
}

export interface ArchiveEntry extends PublicPuzzleMeta {
  solved: boolean;
  tries: number;
}
