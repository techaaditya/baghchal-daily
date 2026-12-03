# बाघचाल — Bagh Chal Daily

**One solver-verified tiger puzzle a day on Reddit.**

Bagh Chal (*"Moving Tigers"*) is Nepal's traditional asymmetric strategy board game of **4 Tigers vs. 20 Goats** on a 5x5 grid. **Bagh Chal Daily** turns it into a bite-sized daily tactics puzzle built natively for Reddit Interactive Posts with Devvit Web.

## How to Play
1. **Follow the Ink Lines:** Pieces move one step along printed orthogonal and diagonal lines.
2. **Placement & Movement:** While Goats remain in hand, place a Goat onto any open intersection; once all 20 are placed, slide Goats one step along a line. Tigers slide one step or **jump over an adjacent Goat** in a straight line to capture it.
3. **Today's Goal:**
   - **Trap (Goats):** Immobilize all 4 tigers so they have zero legal moves.
   - **Strike (Tigers):** Force the 5th goat capture to win.
   - **Hold (Either side):** Find the *only* move that holds the draw when most natural moves lose.

## Daily Rhythm & Reddit-Native Features
- **Weekly Calendar:** Mon Trap (Warmup) · Tue Hold · Wed Trap · Thu Strike · Fri Hold · Sat Trap (Hard) · Sun Boss.
- **Crowd Heatmap + Bot Blunder Pins:** Unlock the post-solve heatmap to see what `%` of Redditors picked each first move alongside pins showing where `Greedy`, `Phantom`, and `AlphaZero` blundered.
- **Native Loop:** Automated `00:00 UTC` daily post scheduler, moderator fallback menu action, persistent streaks, spoiler-free share cards, and Archive replay.

## Architecture (Zero Runtime External Dependencies)
All puzzles are mined and verified offline from our open-source Bagh Chal retrograde tablebase (`BagchalAI`) and shipped statically in `src/server/puzzles.json`.
- **Client:** React + TypeScript + Lokta-paper SVG Board (Light & Dark modes, colorblind-safe shape-coded pieces)
- **Server:** Hono + Devvit Redis (server-side validation, `403` anti-spoiler heatmap gating, atomic idempotent counters)
- **Tests:** Vitest suite verifying TypeScript rules against 2,000+ positions from `bagh_core` and every puzzle branch in `puzzles.json`.
