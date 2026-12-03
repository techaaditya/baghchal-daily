import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import {
  context,
  createServer,
  getServerPort,
  reddit,
  redis,
} from '@devvit/web/server';
import type { UiResponse } from '@devvit/web/shared';
import { currentDayNumber } from '../shared/day';
import { createApiApp } from './api';

const postPinKey = (postId: string) => `post:${postId}:pin`;

async function createDailyPost(opts?: { pinnedPuzzleNo?: number }) {
  const puzzleNo = opts?.pinnedPuzzleNo ?? currentDayNumber();
  const title = opts?.pinnedPuzzleNo
    ? `बाघचाल Bagh Chal Daily #${puzzleNo} (Demo)`
    : `बाघचाल Bagh Chal Daily #${puzzleNo}`;

  const post = await reddit.submitCustomPost({
    title,
    postData: { puzzleNo },
  });

  if (opts?.pinnedPuzzleNo) {
    await redis.set(postPinKey(post.id), String(opts.pinnedPuzzleNo));
  }

  return post;
}

const app = new Hono();

const apiApp = createApiApp({
  getRedis: () => redis,
  getUser: async () => {
    const userId = context.userId ?? 'anon';
    let username = context.username ?? 'redditor';
    if (!context.username && context.userId) {
      try {
        username = (await reddit.getCurrentUsername()) ?? 'redditor';
      } catch {
        username = 'redditor';
      }
    }
    return { userId, username };
  },
  getPinnedPuzzleNumber: async () => {
    const postData = context.postData as { puzzleNo?: number } | undefined;
    if (postData && typeof postData.puzzleNo === 'number' && postData.puzzleNo > 0) {
      return postData.puzzleNo;
    }
    if (context.postId) {
      const pinned = await redis.get(postPinKey(context.postId));
      if (pinned) {
        const parsed = Number(pinned);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
      }
    }
    return undefined;
  },
});

app.route('/', apiApp);

app.post('/internal/menu/post-create', async (c) => {
  try {
    const post = await createDailyPost();
    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating daily post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create daily post' }, 400);
  }
});

app.post('/internal/menu/post-demo', async (c) => {
  try {
    const post = await createDailyPost({ pinnedPuzzleNo: 1 });
    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating demo post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create demo post' }, 400);
  }
});

app.post('/internal/scheduler/daily-post', async (c) => {
  try {
    const post = await createDailyPost();
    return c.json({ status: 'ok', postId: post.id }, 200);
  } catch (error) {
    console.error(`Error in daily-post scheduler: ${error}`);
    return c.json({ status: 'error', message: String(error) }, 500);
  }
});

app.post('/internal/triggers/on-app-install', async (c) => {
  try {
    const post = await createDailyPost({ pinnedPuzzleNo: 1 });
    return c.json({ status: 'success', postId: post.id }, 200);
  } catch (error) {
    console.error(`Error in on-app-install: ${error}`);
    return c.json({ status: 'error', message: String(error) }, 400);
  }
});

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
