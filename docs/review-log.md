# Review log

One entry per task: date, task, reviewer, what was flagged, what changed.

## 2026-12-14, P01

Gemini review skipped: `GOOGLE_API_KEY` is not set. Reviewed by a fresh Claude (Sonnet) TypeScript reviewer instead.

- Fixed: the demo scripts did not load `.env`; empty Horizon URL lines in `.env.example` could override defaults; the stellar-sdk range now starts at 17.4.0.
- Checked: ESLint 10 declares Node 22.13 or newer, but `npm run check` passed in CI on 22.12.0 (run 49343216469).
- Later: `web/` needs its own TypeScript config when it is added.

## 2026-12-14, P02

Gemini review skipped: `GOOGLE_API_KEY` is not set. The change is one CI workflow file.

## 2026-12-14, P03

Gemini review skipped: `GOOGLE_API_KEY` is not set. Reviewed by a fresh Claude (Sonnet) TypeScript reviewer.

- Fixed: an empty registry was accepted; Horizon overrides and evidence links were not parsed; a future `verifiedOn` was accepted; retired facilitators would have lost their history; tests pinned values that change after the testnet reset; README wording about Rail402 accounts.
- Open: nothing.

## 2026-12-14, P04

Gemini review skipped: `GOOGLE_API_KEY` is not set. Reviewed by a fresh Claude (Sonnet) TypeScript reviewer.

- Fixed: re-running the fixture script after the testnet reset could overwrite files half-way or replace the pre-reset page.
- Noted: the fixtures contain spam memos with links; the site must never turn memos into links.

## 2026-12-14, P05

Gemini review skipped: `GOOGLE_API_KEY` is not set. Reviewed by a fresh Claude (Sonnet) TypeScript reviewer. No blocking issues; no changes.

## 2026-12-14, P06

Gemini review skipped: `GOOGLE_API_KEY` is not set. Reviewed by a fresh Claude (Opus) TypeScript reviewer.

- Fixed: a facilitator moving its own funds counted as a payment; Horizon's account fields were not checked against the envelope; unknown tokens claimed 7 decimals; a muxed payer was accepted; a missing record threw.
- Deferred: Rail402 `upto` settlements are counted as other activity (documented in `method.md`).

## 2026-12-14, P07

Gemini review skipped: `GOOGLE_API_KEY` is not set. Reviewed by a fresh Claude (Sonnet) TypeScript reviewer.

- Fixed: a page without a next link ended paging as if history were complete; parallel calls ignored the rate limit; a repeating next link looped for ever; a trailing slash in the base URL; unread error bodies.

## 2026-12-14, P08

Gemini review skipped: `GOOGLE_API_KEY` is not set. Reviewed by a fresh Claude (Opus) TypeScript reviewer.

- Fixed: a failed folder swap could delete the old data; networks were swapped one by one; coverage did not record `--since`; a false page-cap warning; a payment could be credited to a facilitator before its start date.
- Checked on the laptop: a bad Horizon address exits 1 and leaves the data unchanged.
- Note: commit 8060acf carried only part of these fixes and failed the type check; the next commit completes them.

## 2026-12-14 · P09 totals

- Reviewer: fresh Claude (Sonnet). Gemini review skipped: GOOGLE_API_KEY not set.
- Flagged: quiet days missing from `byDay`; `failed` includes any token while the docs said otherwise;
  facilitators with nothing to show are absent; spread into `Math.max` could overflow on huge sets.
- Changed: documented the first three (the website fills quiet days), replaced the spread.

## 2026-12-14 · P13 dashboard

- Reviewer: fresh Claude (Sonnet). Gemini review skipped: GOOGLE_API_KEY not set.
- Flagged: two different payment counts with no explanation; headline without its scope; wrong explorer
  link for muxed addresses; build copying whole data folders and succeeding without data; chart values
  and colour hard to read; whole page announced to screen readers; footer promising a marking that does
  not exist; chart ending at the last payment; unclear errors.
- Changed: all of the above. Left: `style-src 'unsafe-inline'` (the dev server needs it); "Last paid"
  includes self-payments, which is what it says. To do with the demo payments: mark our own.

## 2026-12-15 · P15 verify command and seller lookup

- Reviewer: fresh Claude (Sonnet), which also fuzzed the address reader against the SDK (about 7,400
  one-character changes, no disagreement). Gemini review skipped: GOOGLE_API_KEY not set.
- Flagged: a pasted secret key was sent to the server by the plain form and could stay in the address
  bar; a MATCH for an unknown token the tracker does not count; the failed-settlement MATCH checked too
  little; the mux id was not compared; thin tests; a raw 404 message.
- Changed: the form now checks the text in the browser and only navigates for a valid public address,
  the address bar is scrubbed first, padded or lower-case or mistyped keys are recognised; unknown
  tokens give NOT COUNTED; failed settlements need Horizon to say failed too; the mux id is compared;
  tests added for each mismatch path; a clear 404 message.
- Left: the seller page drops the address when the network is switched (it is a one-click re-lookup);
  totals and rows are read from two files of the same atomic update.

## 2026-12-15 · P16 open feed, x402scan page, snapshot and demo fallback

- Reviewer: fresh Claude (Sonnet). Gemini review skipped: GOOGLE_API_KEY not set.
- Flagged: a stale "offline snapshot" banner could sit over live data; the demo treated every failure as a
  Horizon outage; docs/feed.md promised an hourly refresh that does not exist and left out
  `failed.json`, `facilitators.json` and the notice file; `npm run snapshot` could overwrite the full
  snapshot with a partial or restored one, and a restore could be half-done; validators too loose; an
  undated claim about x402scan's `Network` enum.
- Changed: every real index write removes the notice; the demo falls back only on Horizon errors
  (tested); snapshot refuses `--since` and restored data, copies beside the old one then swaps, and a
  restore checks everything first and writes the notice first; docs corrected and extended; validators
  now check lengths, leading zeros, dates, token fields and `latest` rows; the x402scan claim is dated
  and flagged as to be checked; entry text made single-line.
- Left: the dev server re-reads the feed per request (fine for a local server); `payments.json` and
  `failed.json` have no file-level validators beyond the payment rows.

## 2026-12-16 · P16 second review before commit

- Reviewer: Gemini (`agy`, gemini-4-hydrogen-high; fix re-check on medium). Data files were not sent.
- Flagged: missing `snapshot` and `demo` npm scripts; a likely strict-mode type error in `feed.ts`;
  no `schemaVersion` on `facilitators.json` and `notice.json`; no file-level validators for `failed.json`
  and the `payments.json` envelope; a one-network index run removed the offline notice.
- Rejected: both scripts already exist; typecheck passes; `facilitators.json` has `schemaVersion`.
- Changed: the notice is removed only after every network has been written (it was also removed before a
  write that could still fail), and it now carries `schemaVersion`. Re-check verdict: ship.
- Left: the missing file-level validators, as noted on 2026-12-15.

## 2026-12-16 · P17 registry refresh

- Reviewer: Gemini (`agy`, gemini-4-hydrogen-medium).
- Flagged: signers of both Stellar networks were merged; a 200 reply with no signer list read as every
  account removed; redirects were followed away from https; remote strings were printed unchecked and
  the response size is not capped.
- Changed: signers filtered by network; a missing list is "could not check"; redirects refused; only
  address-shaped strings kept. Re-check verdict: ship.
- Left: no response size cap (10 s timeout, three known hosts).

## 2026-12-16 · P17 hardening: 429 storm test, placeholder removed

- Reviewer: Gemini (`agy`, gemini-4-hydrogen-medium). Flagged: nothing. Verdict: ship.
- Changed: a test that the client gives up after 5 replies of HTTP 429; removed the empty `src/index.ts`.

## 2026-12-16 · P17 coverage tool

- Added `@vitest/coverage-v8` ^5.1.2 (dev only, matches the installed vitest) to measure line coverage.
- Gemini (`agy`, low) on the dependency change: ship. Measured: `src/decode` and `src/metrics`
  81 of 81 lines (100 %), branches 66 of 69.

## 2026-12-16 · README: first-commit disclosure

- Gemini (`agy`, low) checked the wording against what the commit holds. Verdict: ship.
- Changed: the existing disclosure has its own paragraph; the out-of-date "no features yet" status is gone.

## 2026-12-16 · P14 hourly refresh and Pages

- Reviewer: Gemini (`agy`, medium). Flagged: nothing. Verdict: ship.
- Changed: added `.github/workflows/refresh.yml`; a testnet account that returns 404 (reset) now gives
  a coverage warning instead of failing the run; docs updated.

## 2026-12-16 · P14 notice file on every build

- Gemini review skipped: the free quota ran out (HTTP 429, RESOURCE_EXHAUSTED).
- Changed: `data/v1/notice.json` is always published (`offlineSnapshotFrom: null` normally), ending a
  404 console error on every page load. Covered by a test and a live-site check.

## 2026-12-16 · P18 README and AGENTS.md

- Gemini review skipped: `agy` weekly quota used up. No second review.
- Changed: README filled with current facts; AGENTS.md added. `npm run demo` run once to confirm it
  indexes and serves.
- Test time limit raised from 5 s to 30 s: file-writing tests timed out on a heavily loaded laptop.
  No test or assertion changed.

## 2026-12-16 · P11 testnet seller and buyer (written, no payments made)

- Gemini review skipped: `agy` weekly quota used up. No second review.
- Changed: `demo/` seller, buyer and checks, following the Stellar x402 quickstart; express and the
  `@x402` packages added as dev dependencies. Dry run: the seller answers 402 and its requirement
  passes the buyer's check. No payment has been made or settled.
