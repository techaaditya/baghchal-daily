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
import rawPuzzles from './puzzles.json';

export const PUZZLES = rawPuzzles as unknown as PuzzleRecord[];

export interface ServerDeps {
  getRedis: () => DevvitRedis;
  getUser: () => Promise<{ userId: string; username: string }>;
  getPinnedPuzzleNumber?: () => Promise<number | undefined>;
  getPostUrl?: () => string | undefined;
  submitPost?: (opts: { title: string; puzzleNo: number }) => Promise<{ id: string }>;
  getSubredditName?: () => string | undefined;
}

export function toPublicMeta(p: PuzzleRecord): PublicPuzzleMeta {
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

export function findPuzzle(num: number): PuzzleRecord {
  const exact = PUZZLES.find((p) => p.number === num);
  if (exact) return exact;
  return PUZZLES[resolvePuzzleIndex(num, PUZZLES.length)];
}

export function buildPostTitle(puzzle: PuzzleRecord, isDemo = false): string {
  const kindTitle =
    puzzle.kind === 'trap' ? 'Trap' : puzzle.kind === 'strike' ? 'Strike' : 'Hold';
  if (isDemo) {
    return `बाघचाल Bagh Chal Daily #${puzzle.number} · ${puzzle.dayLabel} ${kindTitle} (Demo)`;
  }
  return `बाघचाल Bagh Chal Daily #${puzzle.number} · ${puzzle.dayLabel} ${kindTitle} — ${puzzle.goal}`;
}

export const postPinKey = (postId: string) => `post:${postId}:pin`;
const schedLockKey = (dayNo: number) => `sched:daily:${dayNo}`;

export function createApiApp(deps: ServerDeps): Hono {
  const app = new Hono();

  app.get('/api/init', async (c) => {
    const redis = deps.getRedis();
    const { userId, username } = await deps.getUser();
    const requested = Number(c.req.query('puzzle') ?? 0);
    const pinned = deps.getPinnedPuzzleNumber
      ? await deps.getPinnedPuzzleNumber()
      : undefined;
    const todayNumber = currentDayNumber();
    const targetNo =
      Number.isInteger(requested) && requested > 0
        ? requested
        : pinned ?? todayNumber;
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
      postUrl: deps.getPostUrl?.(),
      todayNumber,
    };
    return c.json(body);
  });

  app.post('/api/move', async (c) => {
    const redis = deps.getRedis();
    const { userId, username } = await deps.getUser();

    let payload: { puzzleNo?: unknown; nodeKey?: unknown; move?: unknown };
    try {
      payload = (await c.req.json()) as {
        puzzleNo?: unknown;
        nodeKey?: unknown;
        move?: unknown;
      };
    } catch {
      return c.json({ error: 'Invalid JSON body' }, 400);
    }

    const puzzleNo = Number(payload.puzzleNo);
    const nodeKey = typeof payload.nodeKey === 'string' ? payload.nodeKey : '';
    const move = typeof payload.move === 'string' ? payload.move : '';

    if (!Number.isInteger(puzzleNo) || puzzleNo <= 0 || !nodeKey || !move) {
      return c.json({ error: 'Missing required move parameters' }, 400);
    }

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
    if (!Number.isInteger(puzzleNo) || puzzleNo <= 0) {
      return c.json({ error: 'Invalid puzzle number' }, 400);
    }
    const puzzle = findPuzzle(puzzleNo);

    const userState = await getUserPuzzleState(redis, userId, puzzle.number);
    if (!userState.solved) {
      return c.json(
        { error: 'Solve the puzzle first to unlock the Crowd Heatmap' },
        403
      );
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

  app.post('/internal/menu/post-create', async (c) => {
    if (!deps.submitPost) {
      return c.json({ showToast: 'Post creation not configured' }, 500);
    }
    try {
      const puzzleNo = currentDayNumber();
      const puzzle = findPuzzle(puzzleNo);
      const post = await deps.submitPost({
        title: buildPostTitle(puzzle, false),
        puzzleNo: puzzle.number,
      });
      const sub = deps.getSubredditName?.() ?? 'BaghChalDaily';
      return c.json(
        { navigateTo: `https://reddit.com/r/${sub}/comments/${post.id}` },
        200
      );
    } catch (error) {
      console.error(`Error creating daily post: ${error}`);
      return c.json({ showToast: 'Failed to create daily post' }, 400);
    }
  });

  app.post('/internal/menu/post-demo', async (c) => {
    if (!deps.submitPost) {
      return c.json({ showToast: 'Post creation not configured' }, 500);
    }
    try {
      const puzzle = findPuzzle(1);
      const post = await deps.submitPost({
        title: buildPostTitle(puzzle, true),
        puzzleNo: 1,
      });
      const redis = deps.getRedis();
      await redis.set(postPinKey(post.id), '1');
      const sub = deps.getSubredditName?.() ?? 'BaghChalDaily';
      return c.json(
        { navigateTo: `https://reddit.com/r/${sub}/comments/${post.id}` },
        200
      );
    } catch (error) {
      console.error(`Error creating demo post: ${error}`);
      return c.json({ showToast: 'Failed to create demo post' }, 400);
    }
  });

  app.post('/internal/scheduler/daily-post', async (c) => {
    if (!deps.submitPost) {
      return c.json({ status: 'error', message: 'Post creation not configured' }, 500);
    }
    try {
      const redis = deps.getRedis();
      const dayNo = currentDayNumber();
      const firstRun = (await redis.incrBy(schedLockKey(dayNo), 1)) === 1;
      if (!firstRun) {
        return c.json({ status: 'skipped', reason: 'already_posted', dayNo }, 200);
      }
      const puzzle = findPuzzle(dayNo);
      const post = await deps.submitPost({
        title: buildPostTitle(puzzle, false),
        puzzleNo: puzzle.number,
      });
      return c.json({ status: 'ok', postId: post.id, puzzleNo: puzzle.number }, 200);
    } catch (error) {
      console.error(`Error in daily-post scheduler: ${error}`);
      return c.json({ status: 'error', message: String(error) }, 500);
    }
  });

  app.post('/internal/triggers/on-app-install', async (c) => {
    if (!deps.submitPost) {
      return c.json({ status: 'error', message: 'Post creation not configured' }, 500);
    }
    try {
      const puzzle = findPuzzle(1);
      const post = await deps.submitPost({
        title: buildPostTitle(puzzle, true),
        puzzleNo: 1,
      });
      const redis = deps.getRedis();
      await redis.set(postPinKey(post.id), '1');
      return c.json({ status: 'success', postId: post.id, puzzleNo: 1 }, 200);
    } catch (error) {
      console.error(`Error in on-app-install: ${error}`);
      return c.json({ status: 'error', message: String(error) }, 400);
    }
  });

  return app;
}
