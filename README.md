# बाघचाल (Bagh Chal Daily)

A daily tactics puzzle for Nepal's traditional asymmetric board game (**4 Tigers vs. 20 Goats**), built natively for Reddit Interactive Posts using **Devvit Web 0.15**.

- **Play Live on Reddit:** [r/BaghChalDaily](https://www.reddit.com/r/BaghChalDaily/s/3Rm2jpQfSq)
- **Reddit App Listing:** [developers.reddit.com/apps/bagchal-daily](https://developers.reddit.com/apps/baghchal-daily)

---

## How to Play

1. **Follow the Printed Lines:** Pieces only move along drawn orthogonal and diagonal lines (diagonals exist only where lines are printed on the 5x5 grid).
2. **Placement and Movement:**
   - **Goats:** Place goats onto empty intersections while any remain in hand, then slide 1 step along a line. Goats win by immobilizing all 4 tigers.
   - **Tigers:** Slide 1 step along a line or jump over an adjacent goat onto an empty point in a straight line to capture it. Tigers win on the 5th capture (or if goats have no legal move).
3. **Daily Puzzle Modes:**
   - **Trap (Goats):** Find the unique line that locks all 4 tigers.
   - **Strike (Tigers):** Find the unique forcing line to win as Tigers.
   - **Hold (Either side):** Find the only move that holds a draw when most alternatives lose.

---

## Features

- **21 Verified Daily Puzzles (3-Week Cycle):** Follows a weekly progression across Monday (Trap Warmup), Tuesday (Hold), Wednesday (Trap), Thursday (Strike), Friday (Hold Hard), Saturday (Trap Hard), and Sunday (Boss).
- **Animated Refutations:** Wrong moves play out the opponent's exact refutation on the board with capture shake feedback, a short tactical explanation, and instant retry.
- **Crowd Heatmap and Bot Blunder Pins:** Solving unlocks a `403`-gated board overlay showing what percentage of Redditors chose each first move, alongside pins showing where `Greedy`, `Phantom (d=2)`, and `AlphaZero` blundered on the same position. On Puzzle #1, all three bots fall for the same move-1 trap.
- **Reddit-Native Daily Loop:**
  - Tall Lokta-paper inline splash card (`splash.html`) that opens the expanded board (`game.html`) via `requestExpandedMode`.
  - Automated `00:00 UTC` daily post scheduler (`/internal/scheduler/daily-post`) guarded by atomic Redis locks, plus moderator menu actions to post today's puzzle or a pinned Puzzle #1 Demo Post.
  - Persistent streaks, spoiler-free clipboard share cards (`बाघचाल Daily #1 · 🟥🟩`), a 3-week Archive calendar drawer, and a direct thread link.
- **Accessibility and Mobile Fit:** Fits inside `100dvh` without vertical scrolling on `360x640`, `390x844`, and desktop viewports, with Light/Dark themes, colorblind-safe geometric pieces, 2D arrow-key board navigation, `prefers-reduced-motion` support, and a 1-tap visual Rules sheet.

---

## Architecture

All 21 puzzles are mined and verified offline against our read-only `BagchalAI` retrograde tablebase, Venom trap-density evaluator, and `Greedy`, `Phantom`, and `AlphaZero (ONNX)` bots, then bundled statically in `src/server/puzzles.json` (~107 KB).

- **Zero External Runtime HTTP Calls:** `permissions.http` is disabled in `devvit.json`. Fonts (`Fraunces`, `Atkinson Hyperlegible`, and `Noto Sans Devanagari`) are bundled locally in `src/client/fonts/` so Reddit's webview CSP never blocks assets.
- **Shared Rules (`src/shared/`):** Pure TypeScript Bagh Chal engine (`rules.ts`, `types.ts`, `day.ts`, `share.ts`) checked against **2,501 ground-truth positions** exported from `BagchalAI/bagh_core`, plus validation of every move and reply across all 21 puzzle trees.
- **Server (`src/server/`):** Hono on `@devvit/web/server` + Devvit Redis (`index.ts`, `api.ts`, `store.ts`) handling server-side move validation, `403` anti-spoiler heatmap gating prior to solve, and atomic `incrBy` idempotency locks for first-move histograms, solver counts, streaks, and daily scheduled posts.
- **Client (`src/client/`):** React 19 + TypeScript (`Splash.tsx`, `App.tsx`, `BoardSVG.tsx`, `ResultCard.tsx`, `ArchiveDrawer.tsx`, `theme.css`) rendering the Lokta-paper board and interactive overlays.

```text
src/
├── client/
│   ├── components/
│   │   ├── ArchiveDrawer.tsx
│   │   ├── BoardSVG.tsx
│   │   └── ResultCard.tsx
│   ├── fonts/               # Local woff2 fonts (Fraunces, Atkinson, Noto Sans Devanagari)
│   ├── styles/              # fonts.css, theme.css (light/dark tokens)
│   ├── App.tsx
│   ├── Splash.tsx
│   ├── game.html
│   └── splash.html
├── server/
│   ├── api.ts               # Hono routes (/api/* and /internal/*)
│   ├── index.ts             # Devvit Web server entrypoint
│   ├── puzzles.json         # 21 tablebase-verified daily puzzles
│   └── store.ts             # Idempotent Redis state, streaks, and heatmap counters
└── shared/
    ├── day.ts               # Daily puzzle schedule indexing
    ├── rules.ts             # TypeScript Bagh Chal engine and codecs
    ├── share.ts             # Spoiler-free share card formatter
    └── types.ts             # Shared API and board contracts
tests/
├── rules.test.ts            # Geometry, terminal rules, 2,501 diff positions, 21 puzzle trees
└── server.test.ts           # 403 heatmap gating, idempotent counters, scheduler locks
tools/
├── export_diff_fixtures.py  # Exports ground-truth positions from BagchalAI/bagh_core
└── generate_puzzles.py      # Offline tablebase + Venom + bot blunder puzzle pipeline
```

---

## Local Development and Verification

```bash
# Install dependencies
npm install

# Type-check client, server, shared, and vite configs
npm run type-check

# Run ESLint across src/
npm run lint

# Run Vitest suite (rules, 2,501 differential positions, 21 puzzle trees, Hono/Redis tests)
npx vitest run

# Build client and server bundles (dist/client and dist/server)
npm run build
```

### Reddit Devvit CLI Workflow

```bash
# Authenticate once with Reddit
npx devvit login

# Build and upload to Reddit without publishing publicly
npm run deploy

# Install onto a small (< 200 members) test subreddit
npx devvit install r/BaghChalDaily

# Optional live playtest session
npx devvit playtest r/BaghChalDaily
```

> **Hackathon Note:** Use `devvit upload` and `devvit install` / `devvit playtest` only. Do not run `devvit publish` or `npm run launch` until after hackathon judging concludes (Dec 17, 2026).
