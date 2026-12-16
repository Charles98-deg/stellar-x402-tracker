# AGENTS.md

## Setup

Node.js 22.12 or newer and npm. Run `npm ci`. No secrets are needed to index, build, test or verify.

## Commands

| Command | What it does | Expected result |
|---|---|---|
| `npm run check` | lint, type check, unit tests (no network) | all pass |
| `npm run demo` | index the last 30 days from public Horizon, build, serve | prints counts, then a local address |
| `npm run index -- --network all` | full index from each facilitator's start date | writes `data/stellar-<network>/*.json` |
| `npm run verify -- <hash> [--network testnet]` | decode one transaction and compare with Horizon | `MATCH` |
| `npm run build:site` | build the static site (needs indexed data) | `dist/index.html` |
| `npm run demo:seller`, then `npm run demo:pay -- --count 1` | testnet paid API and buyer (needs `.env`) | prints a settlement transaction link |
| `npm run registry:refresh` | compare the registry with public signer lists; edits nothing | a report per facilitator |

## Environment variables (names only)

`HORIZON_PUBNET_URL`, `HORIZON_TESTNET_URL` (optional), `DEMO_BUYER_SECRET`, `DEMO_PAYTO_PUBLIC`
(testnet demo only).

## Network access

`https://horizon.stellar.org` and `https://horizon-testnet.stellar.org`. The indexer retries on
HTTP 429 and writes nothing if it cannot finish.

## Where things are

`src/decode` (transaction to payment), `src/index` (Horizon paging), `src/metrics` (totals, flags),
`src/registry/facilitators.json` (accounts and evidence), `web/` (dashboard), `test/fixtures` (saved
Horizon responses).
