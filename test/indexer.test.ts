import { mkdtempSync, readdirSync, readFileSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HorizonError, type HorizonClient } from "../src/horizon/client.js";
import type { HorizonTransaction } from "../src/horizon/types.js";
import { indexNetwork, parseSince } from "../src/index/indexer.js";
import { runIndex } from "../src/index/run.js";
import { writeResults } from "../src/index/write.js";
import { parseRegistry } from "../src/registry/schema.js";
import { ANCHOR, call, PAYER, record, SELLER, transferArgs } from "./helpers/synthetic.js";

const registry = parseRegistry({
  schemaVersion: 1,
  facilitators: [
    {
      id: "one",
      name: "One",
      url: "https://one.example",
      network: "stellar:pubnet",
      startDate: "2026-12-01",
      active: true,
      anchors: [ANCHOR, SELLER].map((account) => ({
        account,
        role: "fee",
        evidence: "https://one.example/proof",
        verifiedOn: "2026-12-14",
      })),
    },
  ],
});

const tx = (hash: string, day: string, over: Partial<HorizonTransaction> = {}) =>
  record([call(transferArgs(PAYER, SELLER, 5n))], {
    hash,
    created_at: `${day}T12:00:00Z`,
    ...over,
  });

/** Serves the given pages for every account and counts the pages asked for. */
function fakeClient(pages: Record<string, HorizonTransaction[][]>) {
  let served = 0;
  const client: HorizonClient = {
    getJson: () => Promise.reject(new Error("not used")),
    async *transactions(account) {
      for (const page of pages[account] ?? []) {
        served++;
        yield await Promise.resolve(page);
      }
    },
  };
  return { client, served: () => served };
}

const broken: HorizonClient = {
  getJson: () => Promise.reject(new Error("not used")),
  // eslint-disable-next-line require-yield
  async *transactions() {
    await Promise.resolve();
    throw new Error("Horizon is down");
  },
};

const options = { network: "stellar:pubnet", registry, maxPages: 10 } as const;

/** Answers "no such account" for every account, as Horizon does after a testnet wipe. */
const missing = (status: number): HorizonClient => ({
  getJson: () => Promise.reject(new Error("not used")),
  // eslint-disable-next-line require-yield
  async *transactions() {
    await Promise.resolve();
    throw new HorizonError(`HTTP ${status}`, status);
  },
});

describe("indexNetwork", () => {
  it("records a warning, not a failure, for a testnet account wiped by a reset", async () => {
    const onTestnet = parseRegistry({
      ...registry,
      facilitators: registry.facilitators.map((f) => ({ ...f, network: "stellar:testnet" })),
    });
    const result = await indexNetwork({
      network: "stellar:testnet",
      registry: onTestnet,
      maxPages: 10,
      client: missing(404),
    });
    expect(result.payments).toEqual([]);
    expect(result.coverage.warnings).toEqual([
      expect.stringContaining("not found on testnet"),
      expect.stringContaining("not found on testnet"),
    ]);
  });

  it("still fails on a missing mainnet account, or any other testnet error", async () => {
    await expect(indexNetwork({ ...options, client: missing(404) })).rejects.toThrow("HTTP 404");
    await expect(
      indexNetwork({
        ...options,
        network: "stellar:testnet",
        client: missing(500),
        registry: parseRegistry({
          ...registry,
          facilitators: registry.facilitators.map((f) => ({ ...f, network: "stellar:testnet" })),
        }),
      }),
    ).rejects.toThrow("HTTP 500");
  });

  it("counts each transaction once and sorts newest first", async () => {
    const a = tx("a", "2026-12-10");
    const b = tx("b", "2026-12-11");
    const stranger = tx("c", "2026-12-12", { fee_account: PAYER, source_account: PAYER });
    const failed = tx("d", "2026-12-09", { successful: false });
    const { client } = fakeClient({
      [ANCHOR]: [
        [stranger, b],
        [a, failed],
      ],
      [SELLER]: [[b, a]],
    });
    const result = await indexNetwork({ ...options, client });

    expect(result.payments.map((p) => p.hash)).toEqual(["b", "a"]);
    expect(result.failed.map((p) => p.hash)).toEqual(["d"]);
    expect(result.coverage).toMatchObject({
      anchorTxSeen: 4,
      payments: 2,
      failed: 1,
      other: { not_anchor: 1 },
      pagesFetched: 3,
      oldestSeen: "2026-12-09T12:00:00Z",
      newestSeen: "2026-12-12T12:00:00Z",
      warnings: [],
    });
  });

  it("stops at the start date and leaves older records out", async () => {
    const { client, served } = fakeClient({
      [ANCHOR]: [[tx("new", "2026-12-02"), tx("old", "2026-11-30")], [tx("older", "2026-11-01")]],
    });
    const result = await indexNetwork({ ...options, client });
    expect(result.payments.map((p) => p.hash)).toEqual(["new"]);
    expect(served()).toBe(1);
  });

  it("applies a later --since than the start date", async () => {
    const { client } = fakeClient({ [ANCHOR]: [[tx("x", "2026-12-05"), tx("y", "2026-12-02")]] });
    const result = await indexNetwork({ ...options, client, since: new Date("2026-12-04") });
    expect(result.payments.map((p) => p.hash)).toEqual(["x"]);
  });

  it("warns when the page cap cuts history short", async () => {
    const { client } = fakeClient({
      [ANCHOR]: [[tx("p", "2026-12-10")], [tx("q", "2026-12-09")]],
    });
    const result = await indexNetwork({ ...options, client, maxPages: 1 });
    expect(result.coverage.warnings).toEqual([expect.stringContaining("page cap (1)")]);
    expect(result.payments).toHaveLength(1);
  });

  it("does not warn when history ends exactly at the page cap", async () => {
    const { client } = fakeClient({ [ANCHOR]: [[tx("p", "2026-12-10")]] });
    const result = await indexNetwork({ ...options, client, maxPages: 1 });
    expect(result.coverage.warnings).toEqual([]);
  });

  it("records the --since cutoff in coverage", async () => {
    const { client } = fakeClient({});
    const result = await indexNetwork({ ...options, client, since: new Date("2026-12-04") });
    expect(result.coverage.since).toBe("2026-12-04T00:00:00.000Z");
  });

  it("reads --since as a date or a number of days", () => {
    const now = new Date("2026-12-14T00:00:00Z");
    expect(parseSince("2026-03-01", now).toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect(parseSince("30d", now).toISOString()).toBe("2026-11-14T00:00:00.000Z");
    for (const bad of ["yesterday", "2026-13-01", "0d", ""]) {
      expect(() => parseSince(bad, now)).toThrow(/--since/);
    }
  });
});

describe("runIndex", () => {
  const read = (dir: string, file: string) =>
    JSON.parse(readFileSync(join(dir, "stellar-pubnet", file), "utf8")) as Record<string, unknown>;

  const run = (dataDir: string, client: HorizonClient) =>
    runIndex({
      networks: ["stellar:pubnet"],
      registry,
      clientFor: () => client,
      dataDir,
      maxPages: 10,
      log: () => {},
    });

  it("writes the four files, and a failed run leaves them untouched", async () => {
    const dataDir = mkdtempSync(join(tmpdir(), "index-"));
    await run(dataDir, fakeClient({ [ANCHOR]: [[tx("a", "2026-12-10")]] }).client);
    expect(readdirSync(join(dataDir, "stellar-pubnet")).sort()).toEqual([
      "coverage.json",
      "failed.json",
      "payments.json",
      "summary.json",
    ]);
    expect(read(dataDir, "summary.json")).toMatchObject({ raw: { count: 1, volume: "5" } });
    const before = read(dataDir, "payments.json");
    expect(before).toMatchObject({ schemaVersion: 1, network: "stellar:pubnet" });

    await expect(run(dataDir, broken)).rejects.toThrow("Horizon is down");
    expect(read(dataDir, "payments.json")).toEqual(before);
    expect(readdirSync(dataDir)).toEqual(["stellar-pubnet"]);
  });

  it("puts every old folder back if a swap fails half-way", async () => {
    const dataDir = mkdtempSync(join(tmpdir(), "index-"));
    const [result] = await run(dataDir, fakeClient({ [ANCHOR]: [[tx("a", "2026-12-10")]] }).client);
    const both = [result!, { ...result!, network: "stellar:testnet" as const }];
    writeResults(both, dataDir, "old");
    let calls = 0;
    const failOnLast = (from: string, to: string) => {
      if (++calls === 4) throw new Error("disk says no");
      renameSync(from, to);
    };
    expect(() => writeResults(both, dataDir, "new", failOnLast)).toThrow("disk says no");
    expect(readdirSync(dataDir).sort()).toEqual(["stellar-pubnet", "stellar-testnet"]);
    expect(read(dataDir, "payments.json")).toMatchObject({ generatedAt: "old" });
  });

  it("replaces the old output on the next good run", async () => {
    const dataDir = mkdtempSync(join(tmpdir(), "index-"));
    await run(dataDir, fakeClient({ [ANCHOR]: [[tx("a", "2026-12-10")]] }).client);
    await run(dataDir, fakeClient({ [ANCHOR]: [[tx("b", "2026-12-11")]] }).client);
    const { payments } = read(dataDir, "payments.json") as { payments: { hash: string }[] };
    expect(payments.map((p) => p.hash)).toEqual(["b"]);
    expect(readdirSync(dataDir)).toEqual(["stellar-pubnet"]);
  });
});
