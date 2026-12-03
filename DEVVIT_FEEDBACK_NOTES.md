# Devvit Developer Feedback Log (For the $200 Feedback Award)

Log every real SDK bug, doc gap, or DX papercut you hit while building Bagh Chal Daily. Submit these concrete items in the hackathon feedback survey on Monday, Dec 7.

| Date | Area (CLI / Docs / Webview / Redis / Scheduler) | Exact Issue + Repro Steps | Concrete Suggested Fix |
| :--- | :--- | :--- | :--- |
| Dec 3 | CLI / Auth (`devvit@0.15.6`) | Running `npx devvit upload` immediately after completing `npx devvit login` on Windows PowerShell threw a *"must be logged in"* error until re-initializing with `npx devvit init --force`. | Flush and verify the persisted auth token before returning from `devvit login`, and distinguish *"missing app registration"* from *"not logged in"* in `devvit upload` error messages. |
| Dec 3 | Template / Setup (`devvit-template-react`) | Template `package.json` specifies `"engines": { "node": ">=24.0.0" }` and ships `"inline": true` inside `devvit.json`, even though `config-file.v1.json` marks `inline` as deprecated and Vite 8 + `@devvit/start@0.15.6` run cleanly on Node `22.13+`. | Update `devvit-template-react` to replace deprecated `"inline": true` with `"height": "tall"` and align `engines.node` with the actual supported LTS floor (`^20.19.0 \|\| >=22.12.0`). |
| Dec 4 | Playtest / Hot Reload | | |
| Dec 5 | Webview / Mobile Viewport / CSP | | |
| Dec 6 | Scheduler / Custom Post API | | |
