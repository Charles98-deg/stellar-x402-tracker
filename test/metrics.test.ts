import { describe, expect, it } from "vitest";
import type { Payment } from "../src/decode/decodeTransaction.js";
import { decodeTransaction } from "../src/decode/decodeTransaction.js";
import { aggregate, type Summary } from "../src/metrics/aggregate.js";
import { withFlags } from "../src/metrics/flags.js";
import { anchorsFor, loadRegistry } from "../src/registry/schema.js";
import { fixture, type Page } from "./helpers/fixtures.js";

let nextHash = 0;
function payment(over: Partial<Payment> & { payer?: string; payTo?: string } = {}): Payment {
  const { payer = "A", payTo = "S" } = over;
  return {
    hash: `h${nextHash++}`,
    network: "stellar:pubnet",
    ledger: 1,
    createdAt: "2026-12-10T10:00:00Z",
    facilitatorId: "one",
    protocol: "x402",
    scheme: "exact",
    token: { contract: "C", symbol: "USDC", decimals: 7 },
    payerBase: payer,
    payToBase: payTo,
    amount: "10",
    feeCharged: "1",
    feeAccount: "F",
    innerSource: "F",
    ...over,
    payer,
    payTo,
  };
}

const sum = (rows: { volume: string }[]) =>
  rows.reduce((total, row) => total + BigInt(row.volume), 0n).toString();

/** Every breakdown must add back up to the headline numbers. */
function expectConsistent(s: Summary): void {
  expect(s.raw.count).toBe(s.organic.count + s.self.count);
  expect(BigInt(s.raw.volume)).toBe(BigInt(s.organic.volume) + BigInt(s.self.volume));
  for (const rows of [s.byDay.map((d) => d.raw), s.byFacilitator.map((f) => f.raw)]) {
    expect(rows.reduce((n, r) => n + r.count, 0)).toBe(s.raw.count);
    expect(sum(rows)).toBe(s.raw.volume);
  }
  for (const rows of [s.sellers, s.payers]) {
    expect(rows.reduce((n, r) => n + r.count, 0)).toBe(s.raw.count);
    expect(rows.reduce((n, r) => n + r.organicCount, 0)).toBe(s.organic.count);
    expect(sum(rows)).toBe(s.raw.volume);
  }
}

describe("flags", () => {
  it("marks a payment from an account to itself, muxed or not", () => {
    expect(withFlags(payment({ payer: "A", payTo: "A" })).flags.selfPayment).toBe(true);
    expect(withFlags(payment({ payer: "A", payTo: "M", payToBase: "A" })).flags.selfPayment).toBe(
      true,
    );
    expect(withFlags(payment()).flags.selfPayment).toBe(false);
  });
});

describe("aggregate", () => {
  const payments = [
    payment({ payer: "A", payTo: "S", amount: "100", createdAt: "2026-12-10T23:59:59Z" }),
    payment({ payer: "A", payTo: "S", amount: "50", createdAt: "2026-12-11T00:00:00Z" }),
    payment({ payer: "B", payTo: "S", amount: "7", facilitatorId: "two" }),
    payment({ payer: "S", payTo: "S", amount: "1000" }),
    payment({ token: { contract: "X", symbol: "UNKNOWN", decimals: null }, amount: "999" }),
  ].map(withFlags);
  const summary = aggregate(payments, [{ facilitatorId: "two" }]);

  it("splits raw, organic and self-payments", () => {
    expect(summary.raw).toEqual({ count: 4, volume: "1157", payers: 3, sellers: 1 });
    expect(summary.organic).toEqual({ count: 3, volume: "157", payers: 2, sellers: 1 });
    expect(summary.self).toEqual({ count: 1, volume: "1000" });
    expectConsistent(summary);
  });

  it("leaves other tokens out of every total", () => {
    expect(summary.unknownTokenPayments).toBe(1);
  });

  it("measures how concentrated the payers are", () => {
    expect(summary.topPayerShare).toEqual({ raw: 0.5, organic: 2 / 3 });
  });

  it("groups by UTC day, oldest first", () => {
    expect(summary.byDay.map((d) => [d.day, d.raw.count, d.organic.volume])).toEqual([
      ["2026-12-10", 3, "107"],
      ["2026-12-11", 1, "50"],
    ]);
  });

  it("lists sellers with first and last payment, and counts failures", () => {
    expect(summary.sellers).toEqual([
      {
        account: "S",
        count: 4,
        volume: "1157",
        organicCount: 3,
        organicVolume: "157",
        firstSeen: "2026-12-10T10:00:00Z",
        lastSeen: "2026-12-11T00:00:00Z",
      },
    ]);
    expect(summary.byFacilitator.map((f) => [f.facilitatorId, f.raw.count, f.failed])).toEqual([
      ["one", 3, 0],
      ["two", 1, 1],
    ]);
  });

  it("keeps large volumes exact", () => {
    const big = [1, 2].map(() => withFlags(payment({ amount: "9007199254740993" })));
    expect(aggregate(big, []).raw.volume).toBe("18014398509481986");
  });

  it("handles no payments at all", () => {
    const empty = aggregate([], []);
    expect(empty.raw).toEqual({ count: 0, volume: "0", payers: 0, sellers: 0 });
    expect(empty.topPayerShare).toEqual({ raw: 0, organic: 0 });
    expectConsistent(empty);
  });

  it("matches the saved mainnet page", () => {
    const anchors = anchorsFor(loadRegistry(), "stellar:pubnet");
    const decoded = fixture<Page>("pubnet-anchor-page.json")._embedded.records.flatMap((record) => {
      const verdict = decodeTransaction(record, { network: "stellar:pubnet", anchors });
      return verdict.kind === "payment" ? [withFlags(verdict.payment)] : [];
    });
    const real = aggregate(decoded, []);
    expectConsistent(real);
    expect({ raw: real.raw, organic: real.organic, self: real.self }).toMatchInlineSnapshot(`
      {
        "organic": {
          "count": 20,
          "payers": 4,
          "sellers": 5,
          "volume": "1654732",
        },
        "raw": {
          "count": 197,
          "payers": 5,
          "sellers": 6,
          "volume": "1831732",
        },
        "self": {
          "count": 177,
          "volume": "177000",
        },
      }
    `);
  });
});
