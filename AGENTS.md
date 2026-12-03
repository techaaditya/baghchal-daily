# AGENTS.md — Bagh Chal Daily (Reddit Game of the Day Hackathon 2026)

Read `AGENT_MASTER_PROMPT.md`, `WINNING_SPEC.md`, and `GIT_AUTO_COMMIT_PROTOCOL.md` before writing code.

## Non-Negotiable Workspace Paths & Rules
- **This repository (new Devvit Web app):** `D:\Downloads\baghchal-daily`
- **Existing read-only solver & IP repo:** `D:\Downloads\BagchalAI`
  - NEVER modify files inside `D:\Downloads\BagchalAI`.
  - NEVER copy or commit large tablebase/checkpoint files (`.tb`, `.bin`, `.pt`, `.onnx`, or anything > 2 MB) into `D:\Downloads\baghchal-daily`.
- **Zero external runtime HTTP calls:** All puzzles are generated offline from `D:\Downloads\BagchalAI` and saved statically to `src/server/puzzles.json`. Keep `permissions.http` empty/off in `devvit.json`.
- **DO NOT PUBLISH BEFORE JUDGING:** Use `devvit upload` and `devvit playtest r/BaghChalDaily`. Never run `devvit publish` before Dec 17, 2026.

## Automatic Git Commit Policy (Authorized by Repo Owner)
You are **explicitly authorized** to create local Git commits automatically whenever a milestone in `GIT_AUTO_COMMIT_PROTOCOL.md` passes its verification gate.
1. Run the phase gate (`npx vitest run` and/or `npm run build`) and confirm exit code `0`.
2. Inspect `git status --short` and verify NO secrets, NO `node_modules`, and NO files > 2 MB are staged.
3. Commit with a precise Conventional Commit subject + concise bullet body summarizing what was built and which check passed.
4. Do NOT run `git push --force` or rewrite history. Only run `git push` if a remote `origin` is already configured and clean.
