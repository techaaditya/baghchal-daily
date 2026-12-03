# Devpost Submission Kit, Bonus Cash Playbook & QA Gate

## 1. Post This Today on Devpost Discussions (Confirm $6,000 Ported Track)
> **Subject:** Eligibility check — Best Ported Daily Game for solver-backed new daily puzzle
>
> Hi team! I own an existing open-source Bagh Chal solver, retrograde tablebase, and web analysis board (`BagchalAI`). For this hackathon, I am building **Bagh Chal Daily** — a new daily tactics puzzle game on Devvit Web powered offline by puzzles verified with my existing solver IP (zero external runtime server calls).
>
> Since the rules state *"leverages a developer's existing IP or is ported from another platform"*, does this qualify for **Best Ported Daily Game**, or should I submit only for the main track? Thank you!

---

## 2. Ready-to-Use Devpost Description

### Inspiration
**Bagh Chal** (*"Moving Tigers"*) is Nepal's centuries-old national board game: 4 asymmetric Tigers hunting 20 Goats on a 5x5 intersecting grid. It offers the razor-sharp tactical joy of daily chess puzzles, yet few players outside South Asia have experienced it as a 60-second daily habit.

### What It Does
**Bagh Chal Daily** brings one solver-verified tactics puzzle every day directly into an interactive Reddit post:
- **Weekly Tactical Rhythm:** Cycles through **Trap** (corner all 4 tigers as Goats), **Strike** (force the 5th capture as Tigers), and **Hold** (find the *only* saving move in a losing-looking position), ramping from Monday Warmups to Sunday Boss puzzles.
- **Provably Fair & Refutable:** Every puzzle is verified offline against a complete full-game retrograde tablebase, guaranteeing a unique optimal solution and animated opponent refutations whenever you fall for a tempting trap.
- **Crowd Heatmap + Bot Blunder Pins:** Solving unlocks the **Crowd Heatmap**, showing what percentage of Redditors tried each first move alongside pins revealing where our `Greedy`, `Phantom`, and `AlphaZero` bots blundered on the exact same board.
- **Native Reddit Loop:** Automated `00:00 UTC` daily posts via Devvit Scheduler, streaks, spoiler-free share cards (`बाघचाल Daily #1 · 🟥🟩`), Archive calendar, and thread debate.

### What's New vs. Pre-Existing
- **Built new during the hackathon:** The entire Devvit Web app (`React`, `TypeScript`, `Hono`, `Redis`), a TypeScript rules engine differentially verified against 2,000+ ground-truth positions, the offline Venom/tablebase puzzle curation pipeline, custom Lokta-paper SVG board & colorblind-safe piece art (light & dark modes), server-side anti-spoiler move validation, Crowd Heatmap analytics, daily scheduler, and Archive UI.
- **Pre-existing IP:** My open-source `BagchalAI` engine and retrograde tablebase were used offline to mine and verify the static puzzle dataset (`puzzles.json`). The Reddit app runs 100% self-contained on Devvit with zero external HTTP calls.

---

## 3. 45-Second Vertical Demo Video Shot List (60fps, Captions Only)
1. **0:00–0:05:** Reddit feed showing the Lokta-paper splash card (`बाघचाल Daily · Puzzle #1`). Caption: *"One solver-verified tiger puzzle a day."*
2. **0:05–0:14:** Tap **Play** -> zero-scroll board opens, tap piece/point, indigo legal targets glow. Caption: *"Zero setup. Follow the printed ink lines."*
3. **0:14–0:24:** Play tempting wrong move -> Tiger pounces with shake + refutation banner -> instant retry. Caption: *"Every wrong move has a real refutation."*
4. **0:24–0:34:** Play winning move -> moss lock glow -> Result Card (tries + streak). Caption: *"Verified by a complete full-game solve."*
5. **0:34–0:45:** Toggle **Crowd Heatmap** -> community `%` + *"AlphaZero also fell for this"* badge -> quick glance at **Archive** weekly calendar & spoiler-free share. Caption: *"See where Reddit — and AI — fell for the trap."*

---

## 4. Final 10-Minute QA Gate Before Submitting
- [ ] `devvit upload` succeeded; **did NOT run `devvit publish`**.
- [ ] App listing link active: `https://developers.reddit.com/apps/baghchal-daily`.
- [ ] Public test subreddit (`r/BaghChalDaily`, `< 200` members) has live pinned Demo Post.
- [ ] 20+ real friends/classmates played Puzzle #1 so Crowd Heatmap has authentic percentages + comments.
- [ ] Tested in incognito / alt account: goal understood in `< 10s`, first move in `< 15s`.
- [ ] Zero scrollbars on `360x640`, `390x844`, and desktop in Light & Dark modes.
- [ ] `/api/heatmap/:n` returns `403` before solving and unlocks cleanly after solving.
- [ ] Zero console errors, zero Snoo/karma jokes, root `README.md` complete.
- [ ] Devvit Feedback Survey submitted (`DEVVIT_FEEDBACK_NOTES.md`).
- [ ] All Devpost URLs re-opened and verified after saving.
