# Stellar x402 Tracker

A public tracker of x402 agent payments settled on Stellar.

> **Status: in progress.** Built for Stellar Hacks: Full Orbit (December 2026); this README is still
> being written.

The first commit (14 Dec 2026, 09:05 UTC, 10:05 in Lagos) was made before the 16:00 UTC start. It is
empty project setup and holds no tracker code.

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

| Facilitator | Network | Accounts | Evidence | Verified on |
|---|---|---|---|---|
| Built on Stellar (OpenZeppelin Channels) | mainnet | `GA5SXMFJTUPTZRIEKM6XZLCYOZRMUEE6KGAHL3GXDBG64DYOUIWYIF3M` | [stellar/x402-stellar #17](https://github.com/stellar/x402-stellar/issues/17) | 14 Dec 2026 |
| Coinbase x402.org | testnet | `GC5OLUZ4WANPN6VT7YGTK2SRMZG762KOVKJXHWIO4K57UBASO2FMNRET`, `GC6CSXBV4C6RL3HEDTW57KXYXSSXKAWKGYDEOSATXM3XNKXSR2VRYN3K` | [/supported](https://www.x402.org/facilitator/supported) | 14 Dec 2026 |
| Rail402 | testnet | 26 accounts, listed in the registry file | [/supported](https://testnet.rail402.dev/supported) | 14 Dec 2026 |

The full list is in [src/registry/facilitators.json](src/registry/facilitators.json). Stellar testnet is
reset on 16 Dec 2026, so the testnet entries will be checked again after it.

## What's real, what's mocked, what's unfinished

Unfinished: everything except the project setup.

## Prior work and what's different

[StellarScan](https://github.com/emanuelbenavile/x402scan), a fork of x402scan, also indexes
Stellar x402 payments. TODO: list only differences that are true.

## Project structure

TODO

## Licence

MIT. See [LICENSE](LICENSE).
