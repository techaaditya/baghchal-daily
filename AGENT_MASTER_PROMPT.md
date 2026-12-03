# Bagh Chal Daily — Autonomous Coding Agent Master Instructions

> **START HERE:** Execute Phases 0 through 5 sequentially. Do not re-plan, do not add unrequested features, and auto-commit at every green milestone per `GIT_AUTO_COMMIT_PROTOCOL.md`.

---

## 0. Mission, Paths & Hard Constraints

- **Hackathon:** Reddit's Game of the Day Hackathon 2026 (`https://redditgameofday2026.devpost.com/`)
- **Hard Deadline:** Tue Dec 8, 2026 @ 6:00 PM PST (**Wed Dec 9, 2026 @ 7:45 AM NPT**)
- **Feature Freeze:** Mon Dec 7 night NPT. **Target Submission:** Tue Dec 8, 20:00 NPT.
- **New App Workspace:** `D:\Downloads\baghchal-daily`
- **Existing Read-Only IP Repo:** `D:\Downloads\BagchalAI`
  - Inspect `D:\Downloads\BagchalAI\rules.md` (authoritative rules)
  - Inspect `D:\Downloads\BagchalAI\bagh_core\` (Python bitboard rules, dual movegen, perft, D4 symmetry)
  - Inspect `D:\Downloads\BagchalAI\bagh_rs\src\engine\probe.rs` & `D:\Downloads\BagchalAI\bagh_rs\src\bin\server.rs` (8.9 GB exact tablebase WDL/DTW + Venom trap-density engine)
  - Inspect `D:\Downloads\BagchalAI\bagh_engine\` (`Greedy`, `Phantom`, `Centaur`)
  - Inspect `D:\Downloads\BagchalAI\bagh_zero\checkpoints\onnx\` (`tiger_net.onnx`, `goat_net.onnx`)
  - Inspect `D:\Downloads\BagchalAI\bagh_data\` (check existing candidate positions)
- **Zero External Runtime Calls:** Never call Oracle Cloud (`129.159.173.183`) from the Devvit app. All puzzles are precomputed offline into `src/server/puzzles.json`. Leave `permissions.http` disabled.
- **DO NOT PUBLISH:** Upload (`devvit upload`) and playtest (`devvit playtest r/BaghChalDaily`) only. Never run `devvit publish` before judging ends Dec 17, 2026.

---

## 1. Phase-by-Phase Execution Blueprint

### Phase 0 — Scaffold Devvit Web & Live Schema Check (Commit #1)
1. Confirm Git is initialized in `D:\Downloads\baghchal-daily` with `.gitignore` excluding `node_modules`, `dist`, `.env`, `*.tb`, `*.bin`, `*.pt`, `*.onnx`.
2. Scaffold a Devvit Web React + TypeScript + Hono/Express project using `npm create devvit@latest` (if not already scaffolded into this directory, scaffold into a temp directory and copy scaffold config/boilerplate cleanly without overwriting this kit's `src/`, `tools/`, `tests/`, and `*.md` files).
3. Inspect the live scaffolded `devvit.json`, `package.json`, `src/server/index.ts`, and `src/client/` to confirm exact current Devvit Web conventions:
   - Inline splash entrypoint (`default`, `height: "tall"`) -> expanded game entrypoint (`game`) via `requestExpandedMode`
   - `@devvit/web/server` imports (`redis`, `context`, `reddit`)
   - Exact `reddit.submitCustomPost(...)` call for the daily post scheduler (`0 0 * * *`) and moderator menu actions
4. Ensure `npm run build` passes cleanly.
5. **Auto-Commit #1:** `chore(scaffold): initialize Devvit Web app and verify live config`

### Phase 1 — TypeScript Rules Engine & 2,000-Position Differential Verification (Commits #2–#3)
1. Wire `src/shared/types.ts`, `src/shared/rules.ts`, `src/shared/day.ts`, `src/shared/share.ts` into the project and verify against `D:\Downloads\BagchalAI\rules.md`.
2. **Auto-Commit #2:** `feat(rules): add TypeScript Bagh Chal rules engine and codecs`
3. Inspect `D:\Downloads\BagchalAI\bagh_core\` and complete the adapter in `tools/export_diff_fixtures.py` (default path already set to `D:\Downloads\BagchalAI`).
4. Run `python tools/export_diff_fixtures.py` to generate `tests/fixtures/diff_positions.json` (2,000+ positions covering placement, movement, captures 0–4, and terminal wins).
5. Run `npx vitest run tests/rules.test.ts`. Fix any discrepancy until **100% of positions match**.
6. **Auto-Commit #3:** `test(rules): verify TS engine against 2000+ bagh_core differential positions`

### Phase 2 — Offline Venom + Tablebase Puzzle Pipeline (Commit #4)
1. Inspect `D:\Downloads\BagchalAI\bagh_rs`, `D:\Downloads\BagchalAI\bagh_engine`, and `D:\Downloads\BagchalAI\bagh_zero\checkpoints\onnx`.
2. Complete `tools/generate_puzzles.py` to:
   - Probe the **local** Rust tablebase (`bagh_rs`) on disk or localhost.
   - Harvest canonical D4-deduped candidates for **Trap** (Goats win, unique move, DTW 2–6), **Strike** (Tigers win, unique move, DTW 2–6), and **Hold** (Draw, unique non-losing move where `>= 60%` of legal moves lose).
   - Score candidates using **Venom Trap Density + Bot Blunder Bait** (prefer positions where `Greedy`, `Phantom (d=2)`, or `AlphaZero` pick a tempting wrong move).
   - Record `botPicks: { greedy, phantom, alphazero }` on every puzzle root node.
   - Build exact verification trees using `ok: boolean` + `wdl: "W" | "D" | "L"` (so `Hold` puzzles mark `wdl: "D"` as `ok: true`).
3. Curate **21 puzzles** (3 full Mon–Sun weeks: Mon Trap Easy -> Tue Hold -> Wed Trap -> Thu Strike -> Fri Hold -> Sat Trap Hard -> Sun Boss), with Puzzle #1 being an immediately exhilarating 2-move Trap ideal for judges.
4. Save to `src/server/puzzles.json` and update `src/server/api.ts` to import `puzzles.json` instead of `puzzles.sample.json`.
5. Run `npx vitest run` — verify 100% of moves, replies, and terminal winners in `src/server/puzzles.json` pass.
6. **Auto-Commit #4:** `feat(puzzles): generate 21 tablebase-verified daily puzzles with bot blunder pins`

### Phase 3 — Devvit Server API, Idempotent Redis & Scheduler (Commit #5)
1. Connect `src/server/store.ts` and `src/server/api.ts` into the Devvit Web server entrypoint (`src/server/index.ts`).
2. Add `/internal/scheduler/daily-post` (`0 0 * * *`) and two moderator menu endpoints in `/internal/menu/`:
   - `Create today's Bagh Chal Daily post` (uses `currentDayNumber()`)
   - `Create Demo Post (Pinned Puzzle #1)` (stores `puzzleNo: 1` in postData/Redis so judges always hit the flagship puzzle)
3. Verify anti-spoiler gating (`/api/heatmap/:n` returns `403` before solve) and atomic idempotency (`incrBy` locks).
4. Run `npm run build` + `npx vitest run`.
5. **Auto-Commit #5:** `feat(server): add Hono API, idempotent Redis stats, and daily post scheduler`

### Phase 4 — Lokta-Paper Client UI, Crowd Heatmap & Archive (Commits #6–#7)
1. Bundle open fonts (`Fraunces`, `Atkinson Hyperlegible`, `Noto Sans Devanagari`) locally inside `src/client/fonts/` so webview CSP never blocks typography.
2. Wire `src/client/Splash.tsx` (inline feed splash with Devanagari `बाघचाल Daily`, puzzle badge, live solver count, streak, mini board preview, and 1 vermilion **Play** button calling Devvit `requestExpandedMode`).
3. Wire `src/client/App.tsx` + `src/client/components/BoardSVG.tsx`:
   - Strict `100dvh`, `overflow: hidden` (zero scrollbars on `360x640`, `390x844`, and desktop).
   - Optimistic player move -> server validation -> `350ms` opponent refutation animation + shake on tiger capture -> crisp 1-tap `Try again` pill (never stacked modals).
   - Built-in `?` 1-tap visual Rules sheet (3 concise bullets).
4. Verify `npm run build`.
5. **Auto-Commit #6:** `feat(ui): build Lokta-paper SVG board, splash card, and animated move loop`
6. Wire `ResultCard.tsx`, **Crowd Heatmap + Bot Blunder Pins** overlay toggle on `BoardSVG`, spoiler-free clipboard Share, Archive drawer with weekly Mon–Sun calendar badges, and Discuss button.
7. Verify `npm run build`.
8. **Auto-Commit #7:** `feat(community): add Crowd Heatmap with bot blunder pins, result card, and archive`

### Phase 5 — Mobile/Dark QA Polish, Refutation Copy & Release Candidate (Commits #8–#10)
1. Test `360x640`, `390x844`, desktop, light & dark modes, reduced motion, keyboard navigation, and simulated fetch failure mid-move (clean retry toast without corrupting state).
2. **Auto-Commit #8:** `polish(ux): refine mobile viewport fit, dark mode contrast, and network error handling`
3. Hand-polish the `why` tactical explanation strings on Puzzles #1–#10 so every refutation reads like a sharp coach.
4. **Auto-Commit #9:** `fix(puzzles): refine refutation hints and difficulty ordering from playtests`
5. Finalize root `README.md`, run full `npx vitest run && npm run build`, confirm zero TypeScript/lint/console errors.
6. **Auto-Commit #10:** `docs(submission): finalize README and hackathon release candidate`
