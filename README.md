# बाघचाल — Bagh Chal Daily

**One solver-verified tiger puzzle a day, natively on Reddit.**

Bagh Chal (*"Moving Tigers"*) is Nepal's traditional asymmetric strategy board game of **4 Tigers vs. 20 Goats** on a 5×5 intersecting grid. **Bagh Chal Daily** brings its razor-sharp tactical depth to Reddit Interactive Posts via **Devvit Web 0.15** — built to be understood in 10 seconds and solved in 60 seconds.

---

## How to Play
1. **Follow the Printed Ink Lines:** Pieces move along drawn orthogonal and diagonal lines only (diagonals exist strictly where lines are printed).
2. **Placement & Movement:**
   - **Goats** place onto any open intersection until all 20 are on the board, then slide 1 step along a line. Goats win by immobilizing all 4 tigers.
   - **Tigers** slide 1 step or jump over an adjacent goat in a straight line to capture it. Tigers win on the 5th capture (or if goats have no legal move).
3. **Daily Puzzle Modes:**
   - **Trap (Goats):** Find the unique winning line to lock all 4 tigers.
   - **Strike (Tigers):** Find the unique forcing line to win as Tigers.
   - **Hold (Either side):** Find the *only* saving move that holds the draw when most natural moves lose.

---

## Weekly Rhythm & Reddit-Native Features
- **3-Week Mon–Sun Puzzle Calendar (21 Verified Puzzles):**
  - **Mon:** Trap (Warmup) · **Tue:** Hold · **Wed:** Trap · **Thu:** Strike · **Fri:** Hold (Hard) · **Sat:** Trap (Hard) · **Sun:** Boss (3-move tactical finale).
  - **Flagship Puzzle #1:** A crisp 2-move Trap where `Greedy`, `Phantom (d=2)`, and `AlphaZero` all fall for the exact same tempting blunder (`E2→D2`).
- **Crowd Heatmap + Bot Blunder Pins:** Solving unlocks the post-solve board overlay showing what `%` of Redditors picked each opening move alongside pins showing where our classical and neural bots blundered.
- **Native Reddit Loop:**
  - Inline tall Lokta-paper splash card (`splash.html`) launching expanded mode (`game.html`) via `requestExpandedMode`.
  - Automated `00:00 UTC` daily post scheduler (`/internal/scheduler/daily-post`) with Redis idempotency locking, plus moderator menu actions to post today's puzzle or a pinned Puzzle #1 Demo Post.
  - Persistent streaks, spoiler-free clipboard share cards (`बाघचाल Daily #1 · 🟥🟩`), 3-week Archive calendar drawer, and 1-tap thread discussion link.

---

## Architecture & Zero-External-HTTP Guarantee
All 21 puzzles are mined, D4-canonicalized, and exhaustively verified **offline** against our read-only `BagchalAI` full-game retrograde tablebase, Venom trap-density evaluator, and `Greedy` / `Phantom` / `AlphaZero (ONNX)` bots, then shipped statically in `src/server/puzzles.json` (~107 KB).

- **Zero Runtime External Calls:** `permissions.http` is completely disabled in `devvit.json`. All typography (`Fraunces`, `Atkinson Hyperlegible`, `Noto Sans Devanagari`) is bundled locally in `src/client/fonts/` so Reddit's Webview CSP never blocks assets.
- **Client (`src/client/`):** React 19 + TypeScript + Lokta-paper SVG board with Light & Dark themes, colorblind-safe geometric pieces, 2D keyboard arrow navigation, reduced-motion support, and strict `100dvh` zero-scroll mobile fit (`360×640`, `390×844`, and desktop).
- **Server (`src/server/`):** Hono on `@devvit/web/server` + Devvit Redis with server-side move validation, `403` anti-spoiler heatmap gating prior to solve, and atomic `incrBy` idempotency locks for first-move histograms, solver counts, and daily scheduler runs.
- **Shared Rules (`src/shared/`):** Pure TypeScript Bagh Chal engine differentially verified against **2,501 ground-truth positions** exported from `BagchalAI/bagh_core`.

---

## Development & Verification Commands

```bash
# Install dependencies
npm install

# Type-check all TS project references (client, server, shared, vite)
npm run type-check

# Run ESLint across src/
npm run lint

# Run Vitest suite (rules geometry, 2,501 diff positions, all 21 puzzle trees, Hono API + Redis tests)
npx vitest run

# Build Devvit Web client & server bundles (dist/client + dist/server)
npm run build
```

### Playtesting on Reddit (Hackathon Rules)
```bash
# Authenticate with Reddit Devvit CLI (one-time browser login)
npx devvit login

# Upload without publishing and playtest live on r/BaghChalDaily
npx devvit upload
npx devvit playtest r/BaghChalDaily
```

> **Hackathon Note:** Use `devvit upload` and `devvit playtest` only. Do **not** run `devvit publish` until after hackathon judging concludes (Dec 17, 2026).
