import { serve } from '@hono/node-server';
import {
  context,
  createServer,
  getServerPort,
  reddit,
  redis,
} from '@devvit/web/server';
import { createApiApp, postPinKey } from './api';

const app = createApiApp({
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
    if (
      postData &&
      typeof postData.puzzleNo === 'number' &&
      postData.puzzleNo > 0
    ) {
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
  getPostUrl: () => {
    if (context.subredditName && context.postId) {
      const cleanId = context.postId.replace(/^t3_/, '');
      return `https://www.reddit.com/r/${context.subredditName}/comments/${cleanId}`;
    }
    return undefined;
  },
  getSubredditName: () => context.subredditName,
  submitPost: async ({ title, puzzleNo }) => {
    const post = await reddit.submitCustomPost({
      title,
      postData: { puzzleNo },
    });
    return { id: post.id };
  },
});

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
