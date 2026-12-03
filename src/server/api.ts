import { Hono } from 'hono';
import { currentDayNumber, resolvePuzzleIndex } from '../shared/day';
import type {
  InitResponse,
  MoveResponse,
  PublicPuzzleMeta,
  PuzzleRecord,
} from '../shared/types';
import {
  getCrowdHeatmap,
  getPublicStats,
  getUserPuzzleState,
  getUserStreak,
  saveAttemptAndMaybeSolve,
  type DevvitRedis,
} from './store';
import rawPuzzles from './puzzles.sample.json';

const PUZZLES = rawPuzzles as unknown as PuzzleRecord[];

export interface ServerDeps {
  getRedis: () => DevvitRedis;
  getUser: () => Promise<{ userId: string; username: string }>;
  getPinnedPuzzleNumber?: () => Promise<number | undefined>;
}

function toPublicMeta(p: PuzzleRecord): PublicPuzzleMeta {
  return {
    id: p.id,
    number: p.number,
    dayLabel: p.dayLabel,
    kind: p.kind,
    difficulty: p.difficulty,
    side: p.side,
    par: p.par,
    goal: p.goal,
    start: p.start,
  };
}

function findPuzzle(num: number): PuzzleRecord {
  const exact = PUZZLES.find((p) => p.number === num);
  if (exact) return exact;
  return PUZZLES[resolvePuzzleIndex(num, PUZZLES.length)];
}

export function createApiApp(deps: ServerDeps): Hono {
  const app = new Hono();

  app.get('/api/init', async (c) => {
    const redis = deps.getRedis();
    const { userId, username } = await deps.getUser();
    const requested = Number(c.req.query('puzzle') ?? 0);
    const pinned = deps.getPinnedPuzzleNumber
      ? await deps.getPinnedPuzzleNumber()
      : undefined;
    const targetNo = requested > 0 ? requested : pinned ?? currentDayNumber();
    const puzzle = findPuzzle(targetNo);

    const [state, streak, stats] = await Promise.all([
      getUserPuzzleState(redis, userId, puzzle.number),
      getUserStreak(redis, userId),
      getPublicStats(redis, puzzle.number),
    ]);

    const body: InitResponse = {
      puzzle: toPublicMeta(puzzle),
      user: { username, state, streak },
      stats,
    };
    return c.json(body);
  });

  app.post('/api/move', async (c) => {
    const redis = deps.getRedis();
    const { userId, username } = await deps.getUser();
    const { puzzleNo, nodeKey, move } = (await c.req.json()) as {
      puzzleNo: number;
      nodeKey: string;
      move: string;
    };

    const puzzle = findPuzzle(puzzleNo);
    const node = puzzle.nodes[nodeKey];
    if (!node) {
      return c.json({ error: 'Unknown puzzle position' }, 400);
    }

    const outcome = node.moves[move];
    if (!outcome) {
      const fallback = await saveAttemptAndMaybeSolve({
        redis,
        userId,
        username,
        puzzleNo: puzzle.number,
        isRootNode: nodeKey === puzzle.start,
        moveKey: move,
        ok: false,
        solved: false,
      });
      const res: MoveResponse = {
        ok: false,
        wdl: 'L',
        solved: false,
        why: 'That move lets the opponent escape — look for a sharper line.',
        tries: fallback.state.tries,
      };
      return c.json(res);
    }

    const { state, streak } = await saveAttemptAndMaybeSolve({
      redis,
      userId,
      username,
      puzzleNo: puzzle.number,
      isRootNode: nodeKey === puzzle.start,
      moveKey: move,
      ok: outcome.ok,
      solved: Boolean(outcome.solved),
    });

    const res: MoveResponse = {
      ok: outcome.ok,
      wdl: outcome.wdl,
      reply: outcome.reply,
      next: outcome.next,
      solved: Boolean(outcome.solved),
      why: outcome.why,
      tries: state.tries,
      streak,
    };
    return c.json(res);
  });

  app.get('/api/heatmap/:n', async (c) => {
    const redis = deps.getRedis();
    const { userId } = await deps.getUser();
    const puzzleNo = Number(c.req.param('n'));
    const puzzle = findPuzzle(puzzleNo);

    const userState = await getUserPuzzleState(redis, userId, puzzle.number);
    if (!userState.solved) {
      return c.json({ error: 'Solve the puzzle first to unlock the Crowd Heatmap' }, 403);
    }

    const heatmap = await getCrowdHeatmap(redis, puzzle);
    return c.json(heatmap);
  });

  app.get('/api/archive', async (c) => {
    const redis = deps.getRedis();
    const { userId } = await deps.getUser();
    const list = await Promise.all(
      PUZZLES.map(async (p) => {
        const st = await getUserPuzzleState(redis, userId, p.number);
        return {
          ...toPublicMeta(p),
          solved: st.solved,
          tries: st.tries,
        };
      })
    );
    return c.json({ puzzles: list });
  });

  return app;
}
