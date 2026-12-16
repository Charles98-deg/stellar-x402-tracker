# x402scan facilitator entry for Stellar

x402scan lists facilitators in its `facilitators` package
(`packages/external/facilitators/src/types.ts`). When this page was written (15 Dec 2026) its
`Network` enum had `BASE`, `POLYGON` and `SOLANA` only. A Stellar entry would need at least one more
member, and whatever else the package keys by network. Check the current file before copying:

```ts
export enum Network {
  // ...
  STELLAR = "stellar",
}
```

Below is an entry in that shape for each facilitator this tracker follows on Stellar mainnet, made from
`src/registry/facilitators.json` by `npm run export:x402scan`. Each address was checked on Horizon on
the date in the registry, with the evidence link in the comment. Two things are placeholders for
the operator to fill in: `image` and `color`. The entry lists USDC only; the tracker also sees
transfers of other tokens through these facilitators, which it does not count.

`dateOfFirstTransaction` is the day this tracker starts counting that facilitator, which may be
earlier than its first payment. The first payment this tracker actually read is in the feed's
`coverage.json` (`oldestSeen`).

```ts
export const builtOnStellar: Facilitator = {
  id: "built-on-stellar",
  metadata: {
    name: "Built on Stellar (OpenZeppelin Channels)",
    image: "", // TODO: the operator's logo
    docsUrl: "https://channels.openzeppelin.com/x402",
    color: "#000000", // TODO: the operator's colour
  },
  config: { url: "https://channels.openzeppelin.com/x402" },
  addresses: {
    [Network.STELLAR]: [
        {
          address: "GA5SXMFJTUPTZRIEKM6XZLCYOZRMUEE6KGAHL3GXDBG64DYOUIWYIF3M", // fee account; evidence: https://github.com/stellar/x402-stellar/issues/17
          tokens: [{ address: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75", decimals: 7, symbol: "USDC" }],
          dateOfFirstTransaction: new Date("2026-03-01"),
        },
    ],
  },
};
```

The live numbers behind these entries are in the open feed: see [feed.md](feed.md).
