# Stellar x402 Tracker

A public tracker of x402 agent payments settled on Stellar.

> **Status: skeleton.** No tracker features exist yet. Built for Stellar Hacks: Full Orbit
> (December 2026). The first commit, made at 09:05 UTC on 14 Dec 2026, before the
> 16:00 UTC start, holds only project setup files. All tracker code comes after the start.

**Live:** TODO · **Feed:** TODO

## What it does

TODO. Planned: find x402 payments settled by known Stellar facilitators on mainnet and testnet,
decode each one, separate self-payments from the rest, and publish a dashboard and JSON feed.

## Who it is for

TODO. Planned users: Stellar ecosystem teams, facilitator operators and API sellers.

## How it works (short)

TODO

## How to run

Requirements: Node.js 22.12 or newer, npm.

```bash
npm ci
npm run check   # lint, typecheck, tests
```

TODO: demo and verify commands, once they exist.

### Environment variables (all optional for the tracker)

| Name | Used for |
|---|---|
| `HORIZON_PUBNET_URL` / `HORIZON_TESTNET_URL` | use a different Horizon server |
| `DEMO_BUYER_SECRET` | only to make new testnet payments (never commit it) |
| `DEMO_PAYTO_PUBLIC` | the seller address for the testnet demo |

## On-chain proof (Stellar testnet): payments we made

TODO. None yet.

## Facilitators tracked

TODO

## What's real, what's mocked, what's unfinished

Unfinished: everything except the project setup.

## Prior work and what's different

[StellarScan](https://github.com/emanuelbenavile/x402scan), a fork of x402scan, also indexes
Stellar x402 payments. TODO: list only differences that are true.

## Project structure

TODO

## Licence

MIT. See [LICENSE](LICENSE).
