# Stellar x402 Tracker

x402 agent payments settled on Stellar by known facilitators, read from the public ledger, with
self-payments shown apart from the rest.

**Live:** https://charles98-deg.github.io/stellar-x402-tracker/ ·
**Feed:** https://charles98-deg.github.io/stellar-x402-tracker/data/v1/index.json
([format](docs/feed.md))

![The dashboard on 16 December 2026](docs/screenshot.png)

The first commit (14 Dec 2026, 09:05 UTC, 10:05 in Lagos) was made before the 16:00 UTC start. It is
empty project setup and holds no tracker code.

Built for Stellar Hacks: Full Orbit (December 2026).

## What it does

- Finds payments that known x402 facilitator accounts submitted, on Stellar mainnet and testnet.
- Decodes each one (payer, seller, amount, token, facilitator) and links it to a block explorer.
- Counts **self-payments** (an account paying itself) separately from **organic** ones.
- Lets a seller look up their own address, and publishes an open JSON feed.

On 16 December 2026 the mainnet page showed 4,387 USDC payments since 1 March 2026, of which 1,658
(38%) were an account paying itself. The live page has the current numbers.

## Who it is for

Stellar ecosystem teams, facilitator operators and API sellers.

## How it works

Horizon `/accounts/{facilitator}/transactions` → decode the transaction envelope (a token `transfer`
contract call) → JSON files → static site. A GitHub Actions job rebuilds the site every hour. There
is no database and no server. Method and limits: [docs/method.md](docs/method.md).

## How to run

Requirements: Node.js 22.12 or newer, npm. No accounts or keys are needed for the tracker.

```bash
git clone https://github.com/charles98-deg/stellar-x402-tracker.git
cd stellar-x402-tracker
npm ci
npm run demo        # indexes the last 30 days from public Horizon, builds and serves the dashboard
```

The command prints the local address when it is ready. If Horizon cannot be reached it serves a
saved snapshot and says so on the page.

Check any payment yourself (this prints our decode next to Horizon's own):

```bash
npm run verify -- 6616915759abc467c6cfe3486f23afe4ebcd05e5fe5759682136c03a06667479
npm run verify -- <tx-hash> --network testnet
```

Run lint, type checks and tests: `npm run check`

### Testnet demo (a paid API and a buyer)

Put `DEMO_BUYER_SECRET` (a testnet account holding testnet XLM and USDC) and `DEMO_PAYTO_PUBLIC` (the
public key of a second account with a USDC trustline) in `.env`. Then run `npm run demo:seller` in one
terminal and `npm run demo:pay -- --count 1` in another. The buyer signs only a payment of exactly
0.01 testnet USDC to that seller, and records each hash in `demo/payments-made.md`.

### Environment variables (all optional for the tracker)

| Name | Used for |
|---|---|
| `HORIZON_PUBNET_URL` / `HORIZON_TESTNET_URL` | use a different Horizon server |
| `DEMO_BUYER_SECRET` | only to make new testnet payments (never commit it) |
| `DEMO_PAYTO_PUBLIC` | the seller address for the testnet demo |

## On-chain proof (Stellar testnet): payments we made

None yet. Testnet is reset on 16 December 2026; our demo payments will be made after it and listed
here. Every mainnet payment on the dashboard is **someone else's payment that we observed**.

## Facilitators tracked

| Facilitator | Network | Accounts | Evidence | Verified on |
|---|---|---|---|---|
| Built on Stellar (OpenZeppelin Channels) | mainnet | `GA5SXMFJTUPTZRIEKM6XZLCYOZRMUEE6KGAHL3GXDBG64DYOUIWYIF3M` | [stellar/x402-stellar #17](https://github.com/stellar/x402-stellar/issues/17) | 14 Dec 2026 |
| Coinbase x402.org | testnet | `GC5OLUZ4WANPN6VT7YGTK2SRMZG762KOVKJXHWIO4K57UBASO2FMNRET`, `GC6CSXBV4C6RL3HEDTW57KXYXSSXKAWKGYDEOSATXM3XNKXSR2VRYN3K` | [/supported](https://www.x402.org/facilitator/supported) | 14 Dec 2026 |
| Rail402 | testnet | 26 accounts, listed in the registry file | [/supported](https://testnet.rail402.dev/supported) | 14 Dec 2026 |

The full list is in [src/registry/facilitators.json](src/registry/facilitators.json).
`npm run registry:refresh` reports changes to the public signer lists. To add a facilitator, add it
to that file with an evidence link and open a pull request.

## What's real, what's unfinished

Real: all mainnet and testnet data comes from the public ledger. Nothing is mocked on the live site.

Unfinished or limited:

- Our own testnet demo payments are not made yet.
- Only facilitators in the list are counted. This is not all of x402 on Stellar.
- MPP payments are not covered.
- Rail402 `upto` settlements are counted as other activity, not as payments.
- A facilitator account could send a token transfer of the same shape that is not x402. The ledger
  does not say which.
- Public Horizon keeps about one year of history, so older payments will drop off.
- "Organic" only means not a self-payment. Two accounts owned by one person still count.
- GitHub may start the hourly job late, and stops schedules after 60 days without repository activity.

## Prior work and what's different

[StellarScan](https://github.com/emanuelbenavile/x402scan), a fork of x402scan, also indexes Stellar
x402 payments. This project is separate code built around running without a database, showing
self-payments apart, and publishing a documented feed and a
[facilitator entry](docs/x402scan-facilitator.md) that others can reuse.

## Project structure

| Folder | What is in it |
|---|---|
| `src/decode`, `src/index`, `src/horizon` | read transactions from Horizon and decode them |
| `src/metrics`, `src/export` | totals, flags and the public feed |
| `src/registry` | facilitator accounts and their evidence |
| `web` | the dashboard |
| `demo` | testnet paid API and buyer |
| `test` | tests and saved Horizon responses |
| `docs` | method, feed format, review log |

## Licence

MIT. See [LICENSE](LICENSE).
