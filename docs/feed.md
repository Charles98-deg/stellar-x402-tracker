# The open feed

Everything this tracker finds is published as plain JSON, free to read and reuse. The schema is
versioned: every file carries `schemaVersion`, and version 1 will not change shape. A new shape gets a
new folder (`data/v2/`).

Payments in the feed are **other people's payments, observed on the public Stellar ledger**. They are
not usage of this project.

## Where

Under the site's address, in `data/v1/`:

| Path | What |
|---|---|
| `index.json` | Lists the files below and when the feed was made |
| `facilitators.json` | The facilitator accounts we follow, with the evidence for each |
| `pubnet/summary.json`, `testnet/summary.json` | Totals, raw and organic, by day, facilitator, seller and payer |
| `pubnet/payments.json`, `testnet/payments.json` | Every payment we counted, newest first |
| `pubnet/failed.json`, `testnet/failed.json` | Settlements that failed on chain (nothing moved) |
| `pubnet/coverage.json`, `testnet/coverage.json` | What the run read, and any warnings |

Example (replace `<site>` with the address of the published site):

```bash
curl -s <site>/data/v1/pubnet/summary.json | jq '.raw, .organic, .self'
```

## How often it updates

A scheduled GitHub Actions job rebuilds the published feed every hour (at 17 minutes past; GitHub may
start it late). If a run fails, the previous version stays up. Always read `generatedAt` in a file to
see how fresh it is. The indexer replaces the data folders whole, so a published copy never mixes two
runs. If a testnet account is missing (testnet is wiped from time to time), `coverage.json` says so in
`warnings` and the other accounts are still indexed.

## Units and conventions

- **Amounts are integer stroops, written as strings.** USDC has 7 decimals: `"10000000"` is 1 USDC.
  Never parse them as floats.
- Times are UTC, ISO 8601. Days are `YYYY-MM-DD` in UTC.
- Addresses are case-sensitive. They can be `G` (account), `C` (contract), `M` (muxed account) or
  `W` (muxed contract). `payer` and `payTo` are as they appear on chain. `payerBase` and `payToBase`
  are the `G` or `C` account behind them, and totals are grouped by those.
- **Raw** counts every USDC payment. **Organic** is raw minus self-payments (payer and payee are the
  same account or contract). Organic does not prove a payment was a real sale.
- Transfers of tokens other than USDC are in `payments.json` with `token.symbol` `"UNKNOWN"` and
  `token.decimals` `null`. Summaries leave them out and report their number as
  `unknownTokenPayments`.
- How payments are recognised and counted: [method.md](method.md).

## A payment (`payments.json`)

The file is `{ "schemaVersion", "generatedAt", "network", "payments": [...] }`. `payments` is an array
of these, newest first.

```json payment
{
  "hash": "8d05f7e38ed616d215c19de99200a217f42b06d5f9fc00ba799fb083511ed4d6",
  "network": "stellar:pubnet",
  "ledger": 65978720,
  "createdAt": "2026-12-13T18:01:28Z",
  "facilitatorId": "built-on-stellar",
  "protocol": "x402",
  "scheme": "exact",
  "token": {
    "contract": "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    "symbol": "USDC",
    "decimals": 7
  },
  "payer": "GCEOU7BSH7RIVZXYQJUYBS76YCTNVB63XWZGT5ZNPWMJW6MUQKN2KX7C",
  "payTo": "GBIX2M7HNL2G2VYU5KZ446OSN55ZWHS3WBEUP4JTLS6R34VXIGTDOAFI",
  "payerBase": "GCEOU7BSH7RIVZXYQJUYBS76YCTNVB63XWZGT5ZNPWMJW6MUQKN2KX7C",
  "payToBase": "GBIX2M7HNL2G2VYU5KZ446OSN55ZWHS3WBEUP4JTLS6R34VXIGTDOAFI",
  "amount": "20000",
  "feeCharged": "12203",
  "feeAccount": "GA5SXMFJTUPTZRIEKM6XZLCYOZRMUEE6KGAHL3GXDBG64DYOUIWYIF3M",
  "innerSource": "GCRQX3JYDBZECVWPHAF3MW6ISZJNMYNBI2AV76Y7SVCORVZNCN7ADNBL",
  "flags": { "selfPayment": false }
}
```

| Field | Meaning |
|---|---|
| `hash`, `ledger`, `createdAt` | The Stellar transaction and when it closed |
| `network` | `stellar:pubnet` or `stellar:testnet` |
| `facilitatorId` | Which facilitator submitted it (see `facilitators.json`) |
| `protocol`, `scheme` | Always `x402` and `exact` for now |
| `token` | The token contract and symbol; `decimals` is `null` for unknown tokens |
| `payer`, `payTo` | Who paid and who was paid, as on chain |
| `payerBase`, `payToBase` | The `G` or `C` account behind them |
| `payerMuxedId`, `payToMuxedId` | Only when the address was muxed: the id, as a decimal string |
| `amount` | Stroops of the token |
| `feeCharged` | XLM stroops the facilitator paid for the transaction |
| `feeAccount`, `innerSource` | The fee-paying account and the inner transaction's source |
| `flags.selfPayment` | `payerBase` equals `payToBase` |

## The summary (`summary.json`)

The sample is illustrative: its numbers are made up and shortened (arrays are cut, so the counts do
not add up to the rows shown). The fields are the real ones, and a test checks them.

```json summary
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-14T18:47:09.000Z",
  "network": "stellar:pubnet",
  "raw": { "count": 3, "volume": "30000", "payers": 2, "sellers": 2 },
  "organic": { "count": 2, "volume": "20000", "payers": 2, "sellers": 1 },
  "self": { "count": 1, "volume": "10000" },
  "unknownTokenPayments": 0,
  "topPayerShare": { "raw": 0.6667, "organic": 0.5 },
  "byDay": [
    {
      "day": "2026-12-13",
      "raw": { "count": 3, "volume": "30000" },
      "organic": { "count": 2, "volume": "20000" }
    }
  ],
  "byFacilitator": [
    {
      "facilitatorId": "built-on-stellar",
      "raw": { "count": 3, "volume": "30000", "payers": 2, "sellers": 2 },
      "organic": { "count": 2, "volume": "20000", "payers": 2, "sellers": 1 },
      "failed": 0
    }
  ],
  "sellers": [
    {
      "account": "GBIX2M7HNL2G2VYU5KZ446OSN55ZWHS3WBEUP4JTLS6R34VXIGTDOAFI",
      "count": 2,
      "volume": "20000",
      "organicCount": 2,
      "organicVolume": "20000",
      "firstSeen": "2026-12-13T18:01:28Z",
      "lastSeen": "2026-12-13T18:05:00Z"
    }
  ],
  "payers": [],
  "latest": [
    {
      "hash": "8d05f7e38ed616d215c19de99200a217f42b06d5f9fc00ba799fb083511ed4d6",
      "createdAt": "2026-12-13T18:01:28Z",
      "facilitatorId": "built-on-stellar",
      "payer": "GCEOU7BSH7RIVZXYQJUYBS76YCTNVB63XWZGT5ZNPWMJW6MUQKN2KX7C",
      "payTo": "GBIX2M7HNL2G2VYU5KZ446OSN55ZWHS3WBEUP4JTLS6R34VXIGTDOAFI",
      "payerBase": "GCEOU7BSH7RIVZXYQJUYBS76YCTNVB63XWZGT5ZNPWMJW6MUQKN2KX7C",
      "payToBase": "GBIX2M7HNL2G2VYU5KZ446OSN55ZWHS3WBEUP4JTLS6R34VXIGTDOAFI",
      "amount": "20000",
      "selfPayment": false
    }
  ]
}
```

- `byDay` is oldest first and leaves out days with no payments. `byFacilitator` lists only facilitators with at least one
  payment or failure.
- `sellers` and `payers` are sorted by organic count, highest first. `volume` fields are stroops of USDC.
- `latest` is the 50 newest USDC payments, each with `hash`, `createdAt`, `facilitatorId`, `payer`,
  `payTo`, `payerBase`, `payToBase`, `amount` and `selfPayment`, for pages that do not need the whole
  `payments.json`.

## Failed settlements (`failed.json`)

`{ "schemaVersion", "generatedAt", "network", "failed": [...] }`. Each row has `hash`, `createdAt`,
`facilitatorId`, `payer`, `payTo` and `amount`: a facilitator sent the transaction and it failed on
chain, so nothing moved.

## Facilitators (`facilitators.json`)

A copy of the registry (`src/registry/facilitators.json`): for each facilitator its `id`, `name`,
`url`, `network`, `startDate`, `active` and its `anchors` (the accounts we follow, each with its `role`
and a link to the `evidence`).

## Coverage (`coverage.json`)

```json coverage
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-14T18:47:09.000Z",
  "network": "stellar:pubnet",
  "anchorTxSeen": 4632,
  "payments": 4543,
  "failed": 1,
  "other": { "not_anchor": 88 },
  "pagesFetched": 24,
  "oldestSeen": "2026-03-06T15:38:00Z",
  "newestSeen": "2026-12-14T10:30:53Z",
  "startDate": "2026-03-01",
  "since": null,
  "warnings": []
}
```

`warnings` is not empty when a run stopped early (for example at a page cap), and then older history
is missing. `payments` here includes other tokens; the summary does not.

## The index (`index.json`)

```json index
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-14T18:47:09.000Z",
  "networks": {
    "pubnet": {
      "summary": "pubnet/summary.json",
      "coverage": "pubnet/coverage.json",
      "payments": "pubnet/payments.json",
      "failed": "pubnet/failed.json"
    },
    "testnet": {
      "summary": "testnet/summary.json",
      "coverage": "testnet/coverage.json",
      "payments": "testnet/payments.json",
      "failed": "testnet/failed.json"
    }
  },
  "facilitators": "facilitators.json"
}
```

## Offline demo builds

A build made by `npm run demo` after Horizon could not be reached also contains `data/v1/notice.json`
(`{ "schemaVersion": 1, "offlineSnapshotFrom": "<time>" }`) and shows a banner. A normal build does not
have this file. It is removed once a run has rewritten every network.

## Reusing it

- Check any single payment yourself: `npm run verify -- <hash>` re-reads it from Horizon and compares.
- A ready entry for x402scan's facilitator list: [x402scan-facilitator.md](x402scan-facilitator.md).
