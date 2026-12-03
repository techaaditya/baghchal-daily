import type {
  BotPicks,
  HeatmapEntry,
  HeatmapResponse,
  PublicStats,
  PuzzleRecord,
  StreakState,
  UserPuzzleState,
} from '../shared/types';

export interface DevvitRedis {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<string>;
  incrBy(key: string, value: number): Promise<number>;
  hIncrBy(key: string, field: string, value: number): Promise<number>;
  hGetAll(key: string): Promise<Record<string, string>>;
  zAdd(key: string, ...members: Array<{ member: string; score: number }>): Promise<number>;
}

const kSolved = (n: number) => `puz:${n}:solved`;
const kTriesHist = (n: number) => `puz:${n}:tries`;
const kFirstMoves = (n: number) => `puz:${n}:first`;
const kDoneOnce = (n: number, uid: string) => `done:${n}:${uid}`;
const kFirstOnce = (n: number, uid: string) => `first:${n}:${uid}`;
const kUserPuzzle = (uid: string, n: number) => `u:${uid}:p:${n}`;
const kUserStreak = (uid: string) => `u:${uid}:streak`;

export async function getUserPuzzleState(
  redis: DevvitRedis,
  userId: string,
  puzzleNo: number
): Promise<UserPuzzleState> {
  const raw = await redis.get(kUserPuzzle(userId, puzzleNo));
  if (!raw) return { tries: 0, solved: false };
  try {
    return JSON.parse(raw) as UserPuzzleState;
  } catch {
    return { tries: 0, solved: false };
  }
}

export async function getUserStreak(
  redis: DevvitRedis,
  userId: string
): Promise<StreakState> {
  const raw = await redis.get(kUserStreak(userId));
  if (!raw) return { current: 0, best: 0, lastDay: 0 };
  try {
    return JSON.parse(raw) as StreakState;
  } catch {
    return { current: 0, best: 0, lastDay: 0 };
  }
}

export async function recordFirstMoveIfNeeded(
  redis: DevvitRedis,
  userId: string,
  puzzleNo: number,
  moveKey: string
): Promise<void> {
  const isFirst = (await redis.incrBy(kFirstOnce(puzzleNo, userId), 1)) === 1;
  if (!isFirst) return;
  await redis.hIncrBy(kFirstMoves(puzzleNo), moveKey, 1);
}

export async function saveAttemptAndMaybeSolve(opts: {
  redis: DevvitRedis;
  userId: string;
  username: string;
  puzzleNo: number;
  isRootNode: boolean;
  moveKey: string;
  ok: boolean;
  solved: boolean;
}): Promise<{ state: UserPuzzleState; streak?: StreakState }> {
  const { redis, userId, username, puzzleNo, isRootNode, moveKey, ok, solved } = opts;

  if (isRootNode) {
    await recordFirstMoveIfNeeded(redis, userId, puzzleNo, moveKey);
  }

  const prev = await getUserPuzzleState(redis, userId, puzzleNo);
  if (prev.solved) {
    return { state: prev, streak: await getUserStreak(redis, userId) };
  }

  const nextState: UserPuzzleState = {
    tries: !ok || solved ? prev.tries + 1 : prev.tries,
    solved,
    firstMove: prev.firstMove ?? (isRootNode ? moveKey : undefined),
    solvedAt: solved ? Date.now() : undefined,
  };

  await redis.set(kUserPuzzle(userId, puzzleNo), JSON.stringify(nextState));

  if (!solved) {
    return { state: nextState };
  }

  const firstSolve = (await redis.incrBy(kDoneOnce(puzzleNo, userId), 1)) === 1;
  let streak = await getUserStreak(redis, userId);

  if (firstSolve) {
    const bucket = nextState.tries >= 4 ? '4+' : String(Math.max(1, nextState.tries));
    await Promise.all([
      redis.incrBy(kSolved(puzzleNo), 1),
      redis.hIncrBy(kTriesHist(puzzleNo), bucket, 1),
    ]);

    const consecutive = streak.lastDay === puzzleNo - 1;
    const current =
      streak.lastDay === puzzleNo ? streak.current : consecutive ? streak.current + 1 : 1;
    streak = {
      current,
      best: Math.max(streak.best, current),
      lastDay: Math.max(streak.lastDay, puzzleNo),
    };
    await Promise.all([
      redis.set(kUserStreak(userId), JSON.stringify(streak)),
      redis.zAdd('lb:streak', { member: username, score: streak.best }),
    ]);
  }

  return { state: nextState, streak };
}

export async function getPublicStats(
  redis: DevvitRedis,
  puzzleNo: number
): Promise<PublicStats> {
  const [solvedRaw, hist] = await Promise.all([
    redis.get(kSolved(puzzleNo)),
    redis.hGetAll(kTriesHist(puzzleNo)),
  ]);
  const solvers = Number(solvedRaw ?? 0);
  if (solvers === 0) return { solvers: 0, avgTries: 0, firstTryRate: 0 };

  const c1 = Number(hist['1'] ?? 0);
  const c2 = Number(hist['2'] ?? 0);
  const c3 = Number(hist['3'] ?? 0);
  const c4 = Number(hist['4+'] ?? 0);
  const total = Math.max(1, c1 + c2 + c3 + c4);
  const avgTries = Number(((c1 + 2 * c2 + 3 * c3 + 4.5 * c4) / total).toFixed(1));
  const firstTryRate = Math.round((c1 / total) * 100);

  return { solvers, avgTries, firstTryRate };
}

export async function getCrowdHeatmap(
  redis: DevvitRedis,
  puzzle: PuzzleRecord
): Promise<HeatmapResponse> {
  const countsMap = await redis.hGetAll(kFirstMoves(puzzle.number));
  const rootMoves = puzzle.nodes[puzzle.start]?.moves ?? {};
  const botPicks: BotPicks = puzzle.botPicks ?? {};

  const allMoveKeys = new Set<string>([
    ...Object.keys(countsMap),
    ...Object.values(botPicks).filter((v): v is string => Boolean(v)),
    ...Object.entries(rootMoves)
      .filter(([, outcome]) => outcome.ok)
      .map(([mv]) => mv),
  ]);

  let totalFirstMoves = 0;
  for (const val of Object.values(countsMap)) {
    totalFirstMoves += Number(val || 0);
  }

  const entries: HeatmapEntry[] = Array.from(allMoveKeys)
    .map((move) => {
      const count = Number(countsMap[move] ?? 0);
      const pct = totalFirstMoves > 0 ? Math.round((count / totalFirstMoves) * 100) : 0;
      const bots: string[] = [];
      if (botPicks.greedy === move) bots.push('Greedy');
      if (botPicks.phantom === move) bots.push('Phantom');
      if (botPicks.alphazero === move) bots.push('AlphaZero');
      return {
        move,
        count,
        pct,
        isOptimal: Boolean(rootMoves[move]?.ok),
        bots,
      };
    })
    .sort((a, b) => b.count - a.count || Number(b.isOptimal) - Number(a.isOptimal));

  return {
    puzzleNumber: puzzle.number,
    totalFirstMoves,
    entries,
    botPicks,
  };
}
