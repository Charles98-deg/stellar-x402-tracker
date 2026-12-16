import type { Summary } from "../src/metrics/aggregate.js";

export type Network = "stellar:pubnet" | "stellar:testnet";

export type Latest = {
  hash: string;
  createdAt: string;
  facilitatorId: string;
  payer: string;
  payTo: string;
  payerBase: string;
  payToBase: string;
  amount: string;
  selfPayment: boolean;
};

export type Coverage = {
  anchorTxSeen: number;
  payments: number;
  failed: number;
  since: string | null;
  oldestSeen: string | null;
  newestSeen: string | null;
  warnings: string[];
};

export type PaymentRow = Latest & { token: { symbol: string }; flags: { selfPayment: boolean } };

export type Page = {
  summary: Summary & { generatedAt: string; latest: Latest[] };
  coverage: Coverage;
};

const SUPPORTED_SCHEMA = 1;

export async function readJson<T>(network: Network, file: string): Promise<T> {
  const path = `./data/v1/${network.replace("stellar:", "")}/${file}`;
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`No data file at ${path}. Please try again later.`);
  }
  const body = (await response.json().catch(() => {
    throw new Error(`The data file at ${path} is not readable. Please try again later.`);
  })) as { schemaVersion?: number };
  if (body.schemaVersion !== SUPPORTED_SCHEMA) {
    throw new Error(
      `${file} uses data version ${String(body.schemaVersion)}. Reload for a newer page.`,
    );
  }
  return body as T;
}

export async function loadPayments(network: Network): Promise<{ payments: PaymentRow[] }> {
  const file = await readJson<{ payments?: PaymentRow[] }>(network, "payments.json");
  if (!Array.isArray(file.payments)) throw new Error("The payments file is not readable.");
  return { payments: file.payments };
}

/** Set only when the demo fell back to a saved snapshot: when that snapshot was made. */
export async function loadNotice(): Promise<string | undefined> {
  try {
    const response = await fetch("./data/v1/notice.json", { cache: "no-cache" });
    if (!response.ok) return undefined;
    const body = (await response.json()) as { offlineSnapshotFrom?: unknown };
    return typeof body.offlineSnapshotFrom === "string" ? body.offlineSnapshotFrom : undefined;
  } catch {
    return undefined;
  }
}

export async function load(network: Network): Promise<Page> {
  const [summary, coverage] = await Promise.all([
    readJson<Page["summary"]>(network, "summary.json"),
    readJson<Coverage>(network, "coverage.json"),
  ]);
  if (!Array.isArray(summary.latest)) {
    throw new Error("The data is older than this page. Please try again later.");
  }
  return { summary, coverage };
}
