import { Account, MuxedAccount, Operation, Asset, StrKey } from "@stellar/stellar-sdk";
import { USDC_PUBNET_ADDRESS, USDC_TESTNET_ADDRESS } from "@x402/stellar";
import { describe, expect, it } from "vitest";
import { NETWORKS, type NetworkId } from "../src/config/networks.js";
import { decodeTransaction, type Decoded } from "../src/decode/decodeTransaction.js";
import { anchorsFor, loadRegistry } from "../src/registry/schema.js";
import { fixture, type Page, type TxRecord } from "./helpers/fixtures.js";
import { ANCHOR, call, PAYER, record, SELLER, transferArgs, USDC } from "./helpers/synthetic.js";

const registry = loadRegistry();
const context = (network: NetworkId) => ({ network, anchors: anchorsFor(registry, network) });
const decode = (tx: Parameters<typeof decodeTransaction>[0]) =>
  decodeTransaction(tx, context("stellar:pubnet"));

const saved = (prefix: "8d05f7e3" | "5774d138" | "90deeecf") => {
  const hash = {
    "8d05f7e3": "8d05f7e38ed616d215c19de99200a217f42b06d5f9fc00ba799fb083511ed4d6",
    "5774d138": "5774d138e1939646abffa4ebbf355492dbf112285890b4faff53893e71728359",
    "90deeecf": "90deeecfc14b8c078b29a9256bc49a2b5d10813f783de9840ffbd82d5657cdcb",
  }[prefix];
  return fixture<TxRecord>(`tx/${hash}.json`);
};

const paymentOf = (decoded: Decoded) => {
  if (decoded.kind === "other") throw new Error(`decoded as other: ${decoded.reason}`);
  return decoded.payment;
};

/** Horizon writes amounts as "0.0020000"; this is the same figure in stroops. */
const stroops = (amount: string) => BigInt(amount.replace(".", "")).toString();

type BalanceChange = { type: string; from: string; to: string; amount: string };
const horizonChanges = (hash: string) =>
  fixture<{ _embedded: { records: { asset_balance_changes: BalanceChange[] }[] } }>(
    `tx/${hash}.operations.json`,
  )._embedded.records[0]!.asset_balance_changes;

const tally = (file: string, network: NetworkId) => {
  const counts: Record<string, number> = {};
  for (const tx of fixture<Page>(file)._embedded.records) {
    const decoded = decodeTransaction(tx, context(network));
    const key = decoded.kind === "other" ? `other:${decoded.reason}` : decoded.kind;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
};

describe("saved transactions", () => {
  it("decodes a normal payment", () => {
    const decoded = decode(saved("8d05f7e3"));
    expect(decoded.kind).toBe("payment");
    expect(paymentOf(decoded)).toMatchObject({
      facilitatorId: "built-on-stellar",
      payer: PAYER,
      payTo: SELLER,
      payerBase: PAYER,
      payToBase: SELLER,
      amount: "20000",
      token: { contract: USDC, symbol: "USDC", decimals: 7 },
      feeAccount: ANCHOR,
    });
  });

  it.each(["8d05f7e3", "5774d138"] as const)("agrees with Horizon's own decode of %s", (prefix) => {
    const tx = saved(prefix);
    const payment = paymentOf(decode(tx));
    expect(horizonChanges(tx.hash)).toHaveLength(1);
    const [change] = horizonChanges(tx.hash);
    expect([change!.from, change!.to, stroops(change!.amount)]).toEqual([
      payment.payer,
      payment.payTo,
      payment.amount,
    ]);
  });

  it("decodes a self-payment as a payment from an account to itself", () => {
    const self = "GBRZLEGPRTI3UGG7TJLIUQ7QHGWULXGD7FN7CWYU4374WUQ5FWPG3RZ5";
    expect(paymentOf(decode(saved("5774d138")))).toMatchObject({
      payer: self,
      payTo: self,
      amount: "1000",
    });
  });

  it("ignores dust spam that no facilitator paid for", () => {
    expect(decode(saved("90deeecf"))).toEqual({ kind: "other", reason: "not_anchor" });
  });

  it("classifies every transaction of the saved pages", () => {
    expect(tally("pubnet-anchor-page.json", "stellar:pubnet")).toMatchInlineSnapshot(`
      {
        "other:not_anchor": 3,
        "payment": 197,
      }
    `);
    expect(tally("testnet-anchor-page.json", "stellar:testnet")).toMatchInlineSnapshot(`
      {
        "payment": 50,
      }
    `);
  });
});

describe("synthetic cases", () => {
  const good = () => [call(transferArgs(PAYER, SELLER, 5n))];

  it("returns a verdict rather than throwing on a missing record", () => {
    expect(decode(null as never)).toEqual({ kind: "other", reason: "bad_xdr" });
  });

  it("synthetic: a failed transaction is a failed settlement", () => {
    const tx = { ...saved("8d05f7e3"), successful: false };
    const decoded = decode(tx);
    expect(decoded.kind).toBe("failed_settlement");
    expect(paymentOf(decoded).amount).toBe("20000");
  });

  it("synthetic: an M address keeps its full form and groups under its G account", () => {
    const muxed = new MuxedAccount(new Account(SELLER, "1"), "42").accountId();
    const payment = paymentOf(decode(record([call(transferArgs(PAYER, muxed, 5n))])));
    expect(payment).toMatchObject({ payTo: muxed, payToBase: SELLER, payToMuxedId: "42" });
    expect(payment.payerMuxedId).toBeUndefined();
  });

  it("synthetic: a W address keeps its full form and groups under its C contract", () => {
    const id = Buffer.alloc(32, 7);
    const mux = Buffer.alloc(8);
    mux.writeBigUInt64BE(9n);
    const muxed = StrKey.encodeMuxedContract(Buffer.concat([id, mux]));
    const payment = paymentOf(decode(record([call(transferArgs(PAYER, muxed, 5n))])));
    expect(payment).toMatchObject({
      payTo: muxed,
      payToBase: StrKey.encodeContract(id),
      payToMuxedId: "9",
    });
  });

  it("synthetic: a smart-wallet (C) payer is accepted", () => {
    const wallet = StrKey.encodeContract(Buffer.alloc(32, 3));
    const payment = paymentOf(decode(record([call(transferArgs(wallet, SELLER, 5n))])));
    expect(payment.payer).toBe(wallet);
  });

  it("synthetic: another token is kept but not called USDC", () => {
    const token = StrKey.encodeContract(Buffer.alloc(32, 4));
    const tx = record([call(transferArgs(PAYER, SELLER, 5n), "transfer", token)]);
    expect(paymentOf(decode(tx)).token).toEqual({
      contract: token,
      symbol: "UNKNOWN",
      decimals: null,
    });
  });

  it("synthetic: keeps amounts beyond floating-point precision exact", () => {
    const tx = record([call(transferArgs(PAYER, SELLER, 9_007_199_254_740_993n))]);
    expect(paymentOf(decode(tx)).amount).toBe("9007199254740993");
  });

  it.each([
    [
      "another function",
      () => record([call(transferArgs(PAYER, SELLER, 5n), "approve")]),
      "not_transfer",
    ],
    [
      "two arguments",
      () => record([call(transferArgs(PAYER, SELLER, 5n).slice(0, 2))]),
      "bad_args",
    ],
    ["a negative amount", () => record([call(transferArgs(PAYER, SELLER, -5n))]), "bad_args"],
    ["a zero amount", () => record([call(transferArgs(PAYER, SELLER, 0n))]), "zero_amount"],
    [
      "two operations",
      () =>
        record([Operation.bumpSequence({ bumpTo: "9" }), Operation.bumpSequence({ bumpTo: "10" })]),
      "multi_op",
    ],
    [
      "a classic payment",
      () =>
        record([Operation.payment({ destination: SELLER, asset: Asset.native(), amount: "1" })]),
      "not_invoke",
    ],
    ["broken XDR", () => record(good(), { envelope_xdr: "not xdr" }), "bad_xdr"],
    ["a stranger's transaction", () => record(good(), {}, { source: SELLER }), "not_anchor"],
    [
      "a stranger's envelope passed off as an anchor's",
      () => record(good(), { fee_account: ANCHOR, source_account: ANCHOR }, { source: SELLER }),
      "record_mismatch",
    ],
    [
      "a facilitator moving its own funds",
      () => record([call(transferArgs(ANCHOR, SELLER, 5n))]),
      "facilitator_funds",
    ],
    [
      "a sender moving its own funds",
      () => record(good(), {}, { source: PAYER, feeSource: ANCHOR }),
      "facilitator_funds",
    ],
    [
      "a muxed payer",
      () => {
        const muxed = new MuxedAccount(new Account(PAYER, "1"), "1").accountId();
        return record([call(transferArgs(muxed, SELLER, 5n))]);
      },
      "bad_args",
    ],
  ])("synthetic: %s is other", (_label, build, reason) => {
    expect(decode(build())).toEqual({ kind: "other", reason });
  });

  it("synthetic: an anchor as source only is enough", () => {
    const tx = record(good(), {}, { source: ANCHOR, feeSource: SELLER });
    expect(decode(tx).kind).toBe("payment");
  });
});

describe("USDC contract ids", () => {
  it("match the ones @x402/stellar exports", () => {
    expect(NETWORKS["stellar:pubnet"].usdcContract).toBe(USDC_PUBNET_ADDRESS);
    expect(NETWORKS["stellar:testnet"].usdcContract).toBe(USDC_TESTNET_ADDRESS);
  });
});
