# Bagh Chal Daily — Winning Specification

## 1. Prize & Strategy Alignment ($35,000 Pool)
- **Main Track ($15,000 Best Daily Game) & Floor ($1,000 x 10 Honorable Mentions):** Solver-verified daily Bagh Chal tactics puzzle with bespoke Lokta-paper craft and native Reddit community debates.
- **Ported Subcategory ($6,000 Best Ported Daily Game):** Built on your own existing `BagchalAI` engine/web-board IP (`D:\Downloads\BagchalAI`). Ask on Devpost Discussions Day 1 to confirm eligibility.
- **Stackable Individual Cash ($700):**
  - **Devvit Helper ($500 x 6):** Help 1–2 builders daily in `r/Devvit` & Discord (`https://discord.gg/ZJQ3fmQVrm`).
  - **Feedback Award ($200 x 5):** Keep `DEVVIT_FEEDBACK_NOTES.md` while building and submit concrete bugs/repros/DX improvements in the official survey.

## 2. Upgraded `puzzles.json` Schema
Separates puzzle correctness (`ok: boolean`) from engine evaluation (`wdl: "W" | "D" | "L"`) so **Hold** puzzles evaluate `wdl: "D"` as `ok: true`:

```json
{
  "id": "BC-0001",
  "number": 1,
  "dayLabel": "Mon",
  "kind": "trap",
  "difficulty": "easy",
  "side": "G",
  "par": 2,
  "goal": "Place 1 goat to trap all 4 tigers",
  "start": "TGGGTG.GGGG.G.GGGGGGTGGGT|1|1|G",
  "botPicks": {
    "greedy": "+11",
    "phantom": "+6",
    "alphazero": "+13"
  },
  "nodes": {
    "TGGGTG.GGGG.G.GGGGGGTGGGT|1|1|G": {
      "moves": {
        "+6":  { "ok": true,  "wdl": "W", "solved": true, "why": "Seals the final diagonal — all four tigers are locked!" },
        "+11": { "ok": false, "wdl": "D", "reply": "0>6", "why": "The top-left tiger slips diagonally into open space." }
      }
    }
  }
}
```

## 3. Winning Scope Matrix (Polish > Feature Bloat)
- **MUST Ship:** 18–21 verified puzzles (3 weeks Mon–Sun variety), self-teaching SVG board (printed diagonals, pulsing legal dots, 5-word goal), 1-tap visual Rules sheet, Result Card with **Crowd Heatmap + Bot Blunder Pins**, Archive calendar, daily scheduler + mod fallback post action, light/dark themes, zero-scroll `360x640` mobile fit, root `README.md`, 45s mobile demo video, 20–30 real playtesters on `r/BaghChalDaily` before Tuesday evening.
- **CUT / Defer Post-Hackathon:** 45+ puzzles, forced multi-step tutorial wizard, post-as-user comment API, custom user flairs, Tigers-vs-Goats weekly team scoreboard, Web Audio synth (only add if feature-complete Sunday night).

## 4. 5-Day Schedule (Nepal Time — NPT)
- **Thu Dec 3 (Today):** Register Devpost, create `r/BaghChalDaily`, ask Ported-track question, run `setup_workspace.ps1`, Phase 0 scaffold + live playtest, start Phase 1–2.
- **Fri Dec 4:** Pass 100% differential tests (Phase 1), generate & validate 21 puzzles (Phase 2), complete Server API + Redis + scheduler (Phase 3).
- **Sat Dec 5:** Complete Lokta-paper Splash, `BoardSVG`, animations, refutation replay & instant retry (Phase 4A).
- **Sun Dec 6:** Complete `ResultCard`, Crowd Heatmap + Bot Blunder Pins, Archive strip & Rules drawer (Phase 4B — Feature Complete).
- **Mon Dec 7:** **Feature Freeze 20:00 NPT.** QA across `360x640`, `390x844`, desktop, light/dark (Phase 5). Get 20–30 friends/classmates to play Puzzle #1 on `r/BaghChalDaily` for authentic heatmap stats & comments. Submit Devvit Feedback survey.
- **Tue Dec 8:** Final bugfixes only, record 45s mobile demo video, finalize Devpost submission & links, **submit by 20:00 NPT** (11.75h buffer before Wed Dec 9, 07:45 AM NPT hard deadline).
