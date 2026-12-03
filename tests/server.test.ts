import { describe, expect, it } from 'vitest';
import { createApiApp, findPuzzle, postPinKey } from '../src/server/api';
import type { DevvitRedis } from '../src/server/store';
import type {
  ArchiveEntry,
  HeatmapResponse,
  InitResponse,
  MoveResponse,
} from '../src/shared/types';

function createMemoryRedis(): DevvitRedis {
  const kv = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  const zsets = new Map<string, Map<string, number>>();

  return {
    async get(key) {
      return kv.get(key);
    },
    async set(key, value) {
      kv.set(key, value);
      return 'OK';
    },
    async incrBy(key, value) {
      const next = Number(kv.get(key) ?? 0) + value;
      kv.set(key, String(next));
      return next;
    },
    async hIncrBy(key, field, value) {
      let h = hashes.get(key);
      if (!h) {
        h = new Map();
        hashes.set(key, h);
      }
      const next = Number(h.get(field) ?? 0) + value;
      h.set(field, String(next));
      return next;
    },
    async hGetAll(key) {
      const h = hashes.get(key);
      if (!h) return {};
      const out: Record<string, string> = {};
      for (const [k, v] of h.entries()) out[k] = v;
      return out;
    },
    async zAdd(key, ...members) {
      let z = zsets.get(key);
      if (!z) {
        z = new Map();
        zsets.set(key, z);
      }
      for (const m of members) z.set(m.member, m.score);
      return members.length;
    },
  };
}

describe('Bagh Chal Daily Server API & Redis Store', () => {
  it('enforces 403 anti-spoiler heatmap gating, idempotent stats, and bot blunder pins', async () => {
    const redis = createMemoryRedis();
    const createdPosts: Array<{ title: string; puzzleNo: number }> = [];
    const app = createApiApp({
      getRedis: () => redis,
      getUser: async () => ({ userId: 'u_alice', username: 'alice' }),
      getPinnedPuzzleNumber: async () => 1,
      getPostUrl: () => 'https://www.reddit.com/r/BaghChalDaily/comments/abc123',
      getSubredditName: () => 'BaghChalDaily',
      submitPost: async (opts) => {
        createdPosts.push(opts);
        return { id: `t3_post_${createdPosts.length}` };
      },
    });

    // 1. Init returns public metadata only (no solution tree or botPicks leaked)
    const initRes = await app.request('/api/init');
    expect(initRes.status).toBe(200);
    const initData = (await initRes.json()) as InitResponse & Record<string, unknown>;
    expect(initData.puzzle.number).toBe(1);
    expect(initData.user.state.solved).toBe(false);
    expect((initData.puzzle as unknown as Record<string, unknown>).nodes).toBeUndefined();
    expect((initData.puzzle as unknown as Record<string, unknown>).botPicks).toBeUndefined();

    // 2. Heatmap MUST be 403 before solving
    const lockedRes = await app.request('/api/heatmap/1');
    expect(lockedRes.status).toBe(403);

    // 3. Submit wrong move twice — tries increments, but first-move histogram counts only once
    const p1 = findPuzzle(1);
    const rootMoves = p1.nodes[p1.start].moves;
    const wrongMove = Object.entries(rootMoves).find(([, o]) => !o.ok)![0];
    const [okMove1, okOutcome1] = Object.entries(rootMoves).find(([, o]) => o.ok)!;

    const wrongRes1 = await app.request('/api/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puzzleNo: 1, nodeKey: p1.start, move: wrongMove }),
    });
    expect(wrongRes1.status).toBe(200);
    const w1 = (await wrongRes1.json()) as MoveResponse;
    expect(w1.ok).toBe(false);
    expect(w1.tries).toBe(1);
    expect(w1.reply).toBeTruthy();

    const wrongRes2 = await app.request('/api/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puzzleNo: 1, nodeKey: p1.start, move: wrongMove }),
    });
    const w2 = (await wrongRes2.json()) as MoveResponse;
    expect(w2.tries).toBe(2);

    // Still locked before solving
    expect((await app.request('/api/heatmap/1')).status).toBe(403);

    // 4. Play winning 2-move sequence
    const step1Res = await app.request('/api/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puzzleNo: 1, nodeKey: p1.start, move: okMove1 }),
    });
    const s1 = (await step1Res.json()) as MoveResponse;
    expect(s1.ok).toBe(true);
    expect(s1.solved).toBe(false);
    expect(s1.next).toBe(okOutcome1.next);

    const nextNode = p1.nodes[s1.next!].moves;
    const [okMove2] = Object.entries(nextNode).find(([, o]) => o.ok && o.solved)!;
    const step2Res = await app.request('/api/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puzzleNo: 1, nodeKey: s1.next, move: okMove2 }),
    });
    const s2 = (await step2Res.json()) as MoveResponse;
    expect(s2.ok).toBe(true);
    expect(s2.solved).toBe(true);
    expect(s2.tries).toBe(3);
    expect(s2.streak?.current).toBe(1);

    // 5. Re-submitting solve is idempotent (solvers stays 1, tries stays 3)
    const dupRes = await app.request('/api/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puzzleNo: 1, nodeKey: s1.next, move: okMove2 }),
    });
    const dup = (await dupRes.json()) as MoveResponse;
    expect(dup.tries).toBe(3);

    const afterInit = (await (await app.request('/api/init')).json()) as InitResponse;
    expect(afterInit.stats.solvers).toBe(1);
    expect(afterInit.stats.avgTries).toBe(3);

    // 6. Heatmap unlocks cleanly with exact 1 totalFirstMoves (not 2!) and bot blunder pins
    const hmRes = await app.request('/api/heatmap/1');
    expect(hmRes.status).toBe(200);
    const hm = (await hmRes.json()) as HeatmapResponse;
    expect(hm.totalFirstMoves).toBe(1);
    expect(hm.entries.some((e) => e.bots.includes('AlphaZero'))).toBe(true);
    expect(hm.entries.some((e) => e.isOptimal)).toBe(true);

    // 7. Archive returns all 21 puzzles with #1 marked solved
    const archRes = await app.request('/api/archive');
    expect(archRes.status).toBe(200);
    const arch = (await archRes.json()) as { puzzles: ArchiveEntry[] };
    expect(arch.puzzles.length).toBe(21);
    expect(arch.puzzles[0].solved).toBe(true);
    expect(arch.puzzles[1].solved).toBe(false);
  });

  it('guards daily-post scheduler against duplicate runs and pins demo posts to Puzzle #1', async () => {
    const redis = createMemoryRedis();
    let postCount = 0;
    const app = createApiApp({
      getRedis: () => redis,
      getUser: async () => ({ userId: 'u_mod', username: 'mod' }),
      getSubredditName: () => 'BaghChalDaily',
      submitPost: async () => {
        postCount += 1;
        return { id: `abc${postCount}` };
      },
    });

    const sched1 = await app.request('/internal/scheduler/daily-post', { method: 'POST' });
    expect(sched1.status).toBe(200);
    expect((await sched1.json()).status).toBe('ok');
    expect(postCount).toBe(1);

    // Second trigger on the same day is skipped idempotently
    const sched2 = await app.request('/internal/scheduler/daily-post', { method: 'POST' });
    expect(sched2.status).toBe(200);
    expect((await sched2.json()).status).toBe('skipped');
    expect(postCount).toBe(1);

    // Mod demo post pins Puzzle #1 in Redis
    const demoRes = await app.request('/internal/menu/post-demo', { method: 'POST' });
    expect(demoRes.status).toBe(200);
    const demoJson = (await demoRes.json()) as { navigateTo: string };
    expect(demoJson.navigateTo).toContain('/r/BaghChalDaily/comments/abc2');
    expect(await redis.get(postPinKey('abc2'))).toBe('1');
  });
});
