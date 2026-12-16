import type { NetworkId } from "../config/networks.js";
import { decodeTransaction, type Decoded, type Payment } from "../decode/decodeTransaction.js";
import { HorizonError, type HorizonClient } from "../horizon/client.js";
import type { HorizonTransaction } from "../horizon/types.js";
import { anchorsFor, type Registry } from "../registry/schema.js";

export type FailedSettlement = Pick<
  Payment,
  "hash" | "createdAt" | "facilitatorId" | "payer" | "payTo" | "amount"
>;

export type Coverage = {
  anchorTxSeen: number;
  payments: number;
  failed: number;
  other: Record<string, number>;
  pagesFetched: number;
  oldestSeen: string | null;
  newestSeen: string | null;
  startDate: string;
  /** The `--since` cutoff, when the run was limited by one. */
  since: string | null;
  warnings: string[];
};

export type NetworkResult = {
  network: NetworkId;
  payments: Payment[];
  failed: FailedSettlement[];
  coverage: Coverage;
};

export type IndexOptions = {
  network: NetworkId;
  registry: Registry;
  client: HorizonClient;
  /** Ignore anything older than this, on top of each facilitator's start date. */
  since?: Date;
  /** Safety cap on pages per account. */
  maxPages: number;
  log?: (line: string) => void;
};

/** `2026-03-01` or `30d`. */
export function parseSince(value: string, now: Date = new Date()): Date {
  const days = /^([1-9]\d*)d$/.exec(value)?.[1];
  if (days) return new Date(now.getTime() - Number(days) * 86_400_000);
  const date = new Date(`${value}T00:00:00Z`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(date.getTime())) {
    if (date.toISOString().startsWith(value)) return date;
  }
  throw new Error(`--since must look like 2026-03-01 or 30d, not "${value}"`);
}

function judge(record: HorizonTransaction, network: NetworkId, anchors: Map<string, string>) {
  try {
    return decodeTransaction(record, { network, anchors });
  } catch {
    return { kind: "other", reason: "decode_error" } as const;
  }
}

const newestFirst = (
  a: { createdAt: string; hash: string },
  b: { createdAt: string; hash: string },
) => b.createdAt.localeCompare(a.createdAt) || a.hash.localeCompare(b.hash);

/** Walks every facilitator account of one network. Any Horizon failure rejects the whole run. */
export async function indexNetwork(options: IndexOptions): Promise<NetworkResult> {
  const { network, registry, client, since, maxPages, log = () => {} } = options;
  const anchors = anchorsFor(registry, network);
  const starts = new Map(
    registry.facilitators.map((f) => [f.id, Date.parse(`${f.startDate}T00:00:00Z`)]),
  );
  const cutoffFor = (facilitatorId: string) =>
    Math.max(starts.get(facilitatorId) ?? 0, since?.getTime() ?? 0);
  const seen = new Set<string>();
  const payments: Payment[] = [];
  const failed: FailedSettlement[] = [];
  const other: Record<string, number> = {};
  const warnings: string[] = [];
  let pagesFetched = 0;
  let oldestSeen: string | null = null;
  let newestSeen: string | null = null;

  const keep = (decoded: Decoded | { kind: "other"; reason: "decode_error" | "before_start" }) => {
    if (decoded.kind === "payment") payments.push(decoded.payment);
    else if (decoded.kind === "other") other[decoded.reason] = (other[decoded.reason] ?? 0) + 1;
    else {
      const { hash, createdAt, facilitatorId, payer, payTo, amount } = decoded.payment;
      failed.push({ hash, createdAt, facilitatorId, payer, payTo, amount });
    }
  };

  for (const [account, facilitatorId] of anchors) {
    const cutoff = cutoffFor(facilitatorId);
    const before = { seen: seen.size, payments: payments.length };
    let pages = 0;
    try {
      for await (const records of client.transactions(account)) {
        // Warn only once there is proof of more history than the cap allows.
        if (pages === maxPages) {
          warnings.push(
            `${account}: stopped at the page cap (${maxPages}); older history is missing`,
          );
          break;
        }
        pages++;
        pagesFetched++;
        let reachedCutoff = false;
        for (const record of records) {
          const createdAt = record.created_at;
          if (Date.parse(createdAt) < cutoff) {
            reachedCutoff = true;
            continue;
          }
          if (seen.has(record.hash)) continue;
          seen.add(record.hash);
          if (oldestSeen === null || createdAt < oldestSeen) oldestSeen = createdAt;
          if (newestSeen === null || createdAt > newestSeen) newestSeen = createdAt;
          const verdict = judge(record, network, anchors);
          // The fee account may belong to another facilitator than the account being walked.
          const early =
            verdict.kind !== "other" &&
            Date.parse(createdAt) < cutoffFor(verdict.payment.facilitatorId);
          keep(early ? { kind: "other", reason: "before_start" } : verdict);
        }
        if (reachedCutoff) break;
      }
    } catch (error) {
      // Testnet resets wipe accounts. Say so in coverage rather than blocking every network.
      const wiped =
        network === "stellar:testnet" &&
        pages === 0 &&
        error instanceof HorizonError &&
        error.status === 404;
      if (!wiped) throw error;
      warnings.push(`${account}: not found on testnet (wiped by a reset?); nothing indexed for it`);
    }
    log(
      `indexed ${seen.size - before.seen} new tx from ${account.slice(0, 5)}…, ` +
        `${payments.length - before.payments} payments`,
    );
  }

  const startDates = registry.facilitators
    .filter((f) => f.network === network)
    .map((f) => f.startDate)
    .sort();

  return {
    network,
    payments: payments.sort(newestFirst),
    failed: failed.sort(newestFirst),
    coverage: {
      anchorTxSeen: seen.size,
      payments: payments.length,
      failed: failed.length,
      other,
      pagesFetched,
      oldestSeen,
      newestSeen,
      startDate: startDates[0] ?? "",
      since: since?.toISOString() ?? null,
      warnings,
    },
  };
}
