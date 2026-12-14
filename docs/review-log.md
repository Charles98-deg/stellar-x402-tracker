# Review log

One entry per task: date, task, reviewer, what was flagged, what changed.

## 2026-12-14, P01

Gemini review skipped: `GOOGLE_API_KEY` is not set. Reviewed by a fresh Claude (Sonnet) TypeScript reviewer instead.

- Fixed: the demo scripts did not load `.env`; empty Horizon URL lines in `.env.example` could override defaults; the stellar-sdk range now starts at 17.4.0.
- Open: ESLint 10 declares Node 22.13 or newer while `engines` says 22.12. CI runs 22.12.0 as well to test this.
- Later: `web/` needs its own TypeScript config when it is added.

## 2026-12-14, P02

Gemini review skipped: `GOOGLE_API_KEY` is not set. The change is one CI workflow file.
