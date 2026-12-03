# Autonomous AI Git Commit Protocol

The repository owner authorizes the coding agent to **automatically stage and commit** work at each completed phase milestone below.

## Mandatory Pre-Commit Safety Gate (Run Before Every Commit)
```powershell
git status --short
git diff --cached --name-only | ForEach-Object {
  if ((Test-Path $_) -and ((Get-Item $_).Length -gt 2MB)) {
    Write-Error "BLOCKED: $_ exceeds 2MB"; exit 1
  }
}
```
Additionally:
- Every code commit MUST pass its phase test/build gate first (`npx vitest run`, `npm run typecheck`, or `npm run build`).
- Never stage `.env`, credentials, `node_modules/`, `dist/`, or any tablebase/model weights from `D:\Downloads\BagchalAI`.
- Keep commits atomic: **one milestone = one commit**. Never dump multiple phases into one commit.

---

## Commit Message Standard (Conventional Commits)

```text
<type>(<scope>): <imperative concise summary under 72 chars>

- <concrete change 1>
- <concrete change 2>
- Verified: <exact command run and result, e.g. vitest 2004/2004 passed>
```

Allowed types: `chore`, `feat`, `fix`, `test`, `style`, `refactor`, `docs`.

---

## Authorized Milestone Commit Schedule (Phases 0 -> 5)

| # | Phase | Trigger Condition (When to Commit) | Exact Commit Message Template |
| :---: | :--- | :--- | :--- |
| **1** | Phase 0 | Devvit Web scaffolded, `devvit.json` verified, `npm run build` succeeds | `chore(scaffold): initialize Devvit Web app and verify live config` |
| **2** | Phase 1A | Shared TS engine (`rules.ts`, `types.ts`, `day.ts`, `share.ts`) wired & compiles | `feat(rules): add TypeScript Bagh Chal rules engine and codecs` |
| **3** | Phase 1B | 2,000+ differential fixtures exported from `D:\Downloads\BagchalAI\bagh_core` & Vitest 100% green | `test(rules): verify TS engine against 2000+ bagh_core differential positions` |
| **4** | Phase 2 | Offline pipeline wired to `D:\Downloads\BagchalAI`, 21 verified puzzles + `botPicks` generated & validated | `feat(puzzles): generate 21 tablebase-verified daily puzzles with bot blunder pins` |
| **5** | Phase 3 | Server API (`/api/init`, `/api/move`, `/api/heatmap/:n`, `/api/archive`), Redis store & scheduler green | `feat(server): add Hono API, idempotent Redis stats, and daily post scheduler` |
| **6** | Phase 4A | Lokta-paper theme, bundled fonts, `Splash.tsx` & `BoardSVG.tsx` interactive play working | `feat(ui): build Lokta-paper SVG board, splash card, and animated move loop` |
| **7** | Phase 4B | `ResultCard.tsx`, Crowd Heatmap + Bot Blunder overlay, Archive weekly calendar & Rules drawer done | `feat(community): add Crowd Heatmap with bot blunder pins, result card, and archive` |
| **8** | Phase 5A | Mobile `360x640` / desktop / dark-mode polish, error recovery & accessibility pass complete | `polish(ux): refine mobile viewport fit, dark mode contrast, and network error handling` |
| **9** | Phase 5B | Hand-edited `why` refutation lines for top puzzles after playtest feedback | `fix(puzzles): refine refutation hints and difficulty ordering from playtests` |
| **10** | Phase 5C | Final `README.md`, Devpost verification checklist, clean build verified | `docs(submission): finalize README and hackathon release candidate` |
