import { Asset } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { NETWORK_IDS, NETWORKS } from "../src/config/networks.js";
import { loadRegistry } from "../src/registry/schema.js";
import { toStroops } from "../src/verify/compare.js";
import { verifyTransaction } from "../src/verify/verify.js";
import { fixture, type TxRecord } from "./helpers/fixtures.js";

const HASHES = [
  "8d05f7e38ed616d215c19de99200a217f42b06d5f9fc00ba799fb083511ed4d6",
  "5774d138e1939646abffa4ebbf355492dbf112285890b4faff53893e71728359",
  "90deeecfc14b8c078b29a9256bc49a2b5d10813f783de9840ffbd82d5657cdcb",
];
type Operations = {
  _embedded: {
    records: {
      asset_balance_changes?: Record<string, string>[];
      transaction_successful?: boolean;
    }[];
  };
};

const client = (tx: TxRecord, operations: Operations) => ({
  getJson: (path: string) => Promise.resolve(path.includes("/operations") ? operations : tx),
});
const load = (hash: string) => ({
  tx: fixture<TxRecord>(`tx/${hash}.json`),
  operations: fixture<Operations>(`tx/${hash}.operations.json`),
});
const run = (hash: string, tx: TxRecord, operations: Operations) =>
  verifyTransaction({
    hash,
    network: "stellar:pubnet",
    registry: loadRegistry(),
    client: client(tx, operations),
  });

describe("verify", () => {
  it.each(HASHES.slice(0, 2))("agrees with Horizon about the payment %s", async (hash) => {
    const { tx, operations } = load(hash);
    expect(await run(hash, tx, operations)).toMatchObject({ result: "MATCH", failed: false });
  });

  it("says why a spam transaction is not counted", async () => {
    const { tx, operations } = load(HASHES[2]!);
    expect(await run(HASHES[2]!, tx, operations)).toEqual({
      result: "NOT_COUNTED",
      reason: "not_anchor",
    });
  });

  it("matches a failed settlement only when Horizon also says failed and nothing moved", async () => {
    const hash = HASHES[0]!;
    const { tx, operations } = load(hash);
    const failed = { ...tx, successful: false };
    expect((await run(hash, failed, operations)).result).toBe("MISMATCH");
    const stillSuccessful = { _embedded: { records: [{ transaction_successful: true }] } };
    expect((await run(hash, failed, stillSuccessful)).result).toBe("MISMATCH");
    const none = { _embedded: { records: [] } };
    expect((await run(hash, failed, none)).result).toBe("MISMATCH");
    const agreed = { _embedded: { records: [{ transaction_successful: false }] } };
    expect(await run(hash, failed, agreed)).toMatchObject({ result: "MATCH", failed: true });
  });

  it("reports a mismatch when Horizon moved a different amount", async () => {
    const hash = HASHES[1]!;
    const { tx, operations } = load(hash);
    operations._embedded.records[0]!.asset_balance_changes![0]!.amount = "0.0002000";
    const verdict = await run(hash, tx, operations);
    expect(verdict.result).toBe("MISMATCH");
  });

  it("refuses a bad hash and an answer about another transaction", async () => {
    const { tx, operations } = load(HASHES[0]!);
    await expect(run("../accounts", tx, operations)).rejects.toThrow("64 hex");
    await expect(run(HASHES[1]!, tx, operations)).rejects.toThrow("different transaction");
  });

  it("catches a wrong payer, payee, asset, a second balance change and a missing one", async () => {
    const hash = HASHES[0]!;
    const base = load(hash);
    const change = () => base.operations._embedded.records[0]!.asset_balance_changes![0]!;
    const withChange = (over: object | null, extra = false) => {
      const copy = structuredClone<Operations>(base.operations);
      const list = copy._embedded.records[0]!.asset_balance_changes!;
      if (over === null) list.length = 0;
      else Object.assign(list[0]!, over);
      if (extra) list.push({ ...list[0]! });
      return copy;
    };
    expect(change()).toBeDefined();
    for (const bad of [
      withChange({ from: "GBRZLEGPRTI3UGG7TJLIUQ7QHGWULXGD7FN7CWYU4374WUQ5FWPG3RZ5" }),
      withChange({ to: "GBRZLEGPRTI3UGG7TJLIUQ7QHGWULXGD7FN7CWYU4374WUQ5FWPG3RZ5" }),
      withChange({ asset_code: "EURC" }),
      withChange({ asset_issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" }),
      withChange({ to_muxed_id: "7" }),
      withChange({}, true),
      withChange(null),
      { _embedded: { records: [] } },
    ]) {
      expect((await run(hash, base.tx, bad)).result).toBe("MISMATCH");
    }
  });

  it("reads Horizon amounts without floats", () => {
    expect(toStroops("0.0001000")).toBe("1000");
    expect(toStroops("900719925474.0993000")).toBe("9007199254740993000");
    expect(toStroops("5")).toBe("50000000");
    expect(toStroops("1e3")).toBeUndefined();
    expect(toStroops("0.00000001")).toBeUndefined();
  });

  it.each(NETWORK_IDS)("names the issuer behind the %s USDC contract", (network) => {
    const { usdcIssuer, usdcContract, passphrase } = NETWORKS[network];
    expect(new Asset("USDC", usdcIssuer).contractId(passphrase)).toBe(usdcContract);
  });
});
