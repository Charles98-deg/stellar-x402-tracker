import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NETWORKS } from "../config/networks.js";
import { aggregate } from "../metrics/aggregate.js";
import { withFlags, type FlaggedPayment } from "../metrics/flags.js";
import type { NetworkResult } from "./indexer.js";

export const SCHEMA_VERSION = 1;

/** The newest USDC payments, so the front page need not load every payment. */
const latest = (payments: FlaggedPayment[]) =>
  payments
    .filter((p) => p.token.symbol === "USDC")
    .slice(0, 50)
    .map((p) => ({
      hash: p.hash,
      createdAt: p.createdAt,
      facilitatorId: p.facilitatorId,
      payer: p.payer,
      payTo: p.payTo,
      payerBase: p.payerBase,
      payToBase: p.payToBase,
      amount: p.amount,
      selfPayment: p.flags.selfPayment,
    }));

/** The JSON files of one network's folder, by file name. */
function files(result: NetworkResult, generatedAt: string): Record<string, object> {
  const head = { schemaVersion: SCHEMA_VERSION, generatedAt, network: result.network };
  const payments = result.payments.map(withFlags);
  return {
    "payments.json": { ...head, payments },
    "summary.json": { ...head, ...aggregate(payments, result.failed), latest: latest(payments) },
    "failed.json": { ...head, failed: result.failed },
    "coverage.json": { ...head, ...result.coverage },
  };
}

/**
 * Writes everything to a temp folder first, then swaps the network folders into place. Either
 * every network is replaced or none is. Old folders are deleted only after all swaps succeed.
 */
export function writeResults(
  results: NetworkResult[],
  dataDir: string,
  generatedAt: string,
  rename: (from: string, to: string) => void = renameSync,
): void {
  mkdirSync(dataDir, { recursive: true });
  const temp = mkdtempSync(join(dataDir, ".tmp-"));
  const undo: [string, string][] = [];
  const move = (from: string, to: string) => {
    rename(from, to);
    undo.push([to, from]);
  };
  try {
    const names = results.map((result) => {
      const name = NETWORKS[result.network].dataDir;
      mkdirSync(join(temp, name));
      for (const [file, body] of Object.entries(files(result, generatedAt))) {
        writeFileSync(join(temp, name, file), `${JSON.stringify(body)}\n`);
      }
      return name;
    });
    for (const name of names) {
      const target = join(dataDir, name);
      if (existsSync(target)) move(target, join(temp, `old-${name}`));
      move(join(temp, name), target);
    }
  } catch (error) {
    // If putting things back fails too, this throws and the temp folder, old data included, stays.
    for (const [from, to] of undo.reverse()) renameSync(from, to);
    rmSync(temp, { recursive: true, force: true });
    throw error;
  }
  rmSync(temp, { recursive: true, force: true });
  // The "offline snapshot" notice goes only once every network has fresh data in place.
  const fresh = new Set<string>(results.map((r) => r.network));
  if (Object.keys(NETWORKS).every((network) => fresh.has(network))) {
    rmSync(join(dataDir, "notice.json"), { force: true });
  }
}
