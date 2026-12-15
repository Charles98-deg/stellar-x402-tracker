import { decodeTransaction } from "../decode/decodeTransaction.js";
import type { NetworkId } from "../config/networks.js";
import type { HorizonClient } from "../horizon/client.js";
import type { HorizonTransaction } from "../horizon/types.js";
import { anchorsFor, type Registry } from "../registry/schema.js";
import { compareWithHorizon, type BalanceChange, type Check } from "./compare.js";

export type Verdict =
  | { result: "MATCH" | "MISMATCH"; failed: boolean; checks: Check[] }
  | { result: "NOT_COUNTED"; reason: string };

export type VerifyOptions = {
  hash: string;
  network: NetworkId;
  registry: Registry;
  client: Pick<HorizonClient, "getJson">;
};

/** Fetches one transaction and its operations, and compares our reading with Horizon's. */
export async function verifyTransaction(options: VerifyOptions): Promise<Verdict> {
  const { hash, network, registry, client } = options;
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("a transaction hash is 64 hex characters");
  const record = (await client.getJson(`/transactions/${hash}`)) as HorizonTransaction;
  if (record?.hash !== hash) {
    throw new Error(
      "Horizon answered with a different transaction. Use the outer hash of a fee-bump.",
    );
  }

  const decoded = decodeTransaction(record, { network, anchors: anchorsFor(registry, network) });
  if (decoded.kind === "other") return { result: "NOT_COUNTED", reason: decoded.reason };
  const { payment } = decoded;
  if (payment.token.symbol !== "USDC") return { result: "NOT_COUNTED", reason: "unknown_token" };
  const facilitator = registry.facilitators.find((f) => f.id === payment.facilitatorId);
  if (facilitator && payment.createdAt < facilitator.startDate) {
    return { result: "NOT_COUNTED", reason: "before_start" };
  }

  const page = (await client.getJson(`/transactions/${hash}/operations?include_failed=true`)) as {
    _embedded?: {
      records?: { asset_balance_changes?: BalanceChange[]; transaction_successful?: boolean }[];
    };
  };
  const operations = page?._embedded?.records;
  if (!Array.isArray(operations)) throw new Error("Horizon sent no operations");
  const changes = operations.flatMap((o) => o.asset_balance_changes ?? []);

  if (decoded.kind === "failed_settlement") {
    // A failed transaction must show as failed in its operations, and must have moved nothing.
    const checks = [
      {
        field: "operations marked failed",
        ours: String(operations.length),
        horizon: String(operations.filter((o) => o.transaction_successful === false).length),
        same: operations.length > 0 && operations.every((o) => o.transaction_successful === false),
      },
      {
        field: "balance changes",
        ours: "0",
        horizon: String(changes.length),
        same: changes.length === 0,
      },
    ];
    return { result: checks.every((c) => c.same) ? "MATCH" : "MISMATCH", failed: true, checks };
  }
  const checks = compareWithHorizon(payment, changes);
  return { result: checks.every((c) => c.same) ? "MATCH" : "MISMATCH", failed: false, checks };
}
