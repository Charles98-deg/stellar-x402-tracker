import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decodeTransaction, type Payment } from "../src/decode/decodeTransaction.js";
import { indexOrFallback, restoreSnapshot, takeSnapshot } from "../src/demo/snapshot.js";
import { HorizonError } from "../src/horizon/client.js";
import { feedEntries, noticeEntry } from "../src/export/feed.js";
import {
  validateCoverage,
  validateIndex,
  validatePayment,
  validateSummary,
} from "../src/export/schema.js";
import { x402scanDocument } from "../src/export/x402scan.js";
import type { NetworkResult } from "../src/index/indexer.js";
import { writeResults } from "../src/index/write.js";
import { withFlags } from "../src/metrics/flags.js";
import { anchorsFor, loadRegistry } from "../src/registry/schema.js";
import { fixture, type Page } from "./helpers/fixtures.js";

const docs = (name: string) => readFileSync(new URL(`../docs/${name}`, import.meta.url), "utf8");
const registry = loadRegistry();

/** The fenced blocks written ```json <name> in docs/feed.md. */
function sample(name: string): unknown {
  const match = new RegExp("```json " + name + "\\n([\\s\\S]*?)\\n```").exec(docs("feed.md"));
  if (!match) throw new Error(`no ${name} sample in docs/feed.md`);
  return JSON.parse(match[1]!);
}

function result(network: "stellar:pubnet" | "stellar:testnet"): NetworkResult {
  const anchors = anchorsFor(registry, "stellar:pubnet");
  const page = fixture<Page>("pubnet-anchor-page.json");
  const payments = page._embedded.records
    .map((r) => decodeTransaction(r, { network: "stellar:pubnet", anchors }))
    .flatMap((d) => (d.kind === "payment" ? [d.payment] : []))
    .map((p): Payment => ({ ...p, network }));
  return {
    network,
    payments,
    failed: [],
    coverage: {
      anchorTxSeen: payments.length,
      payments: payments.length,
      failed: 0,
      other: {},
      pagesFetched: 1,
      oldestSeen: null,
      newestSeen: null,
      startDate: "2026-03-01",
      since: null,
      warnings: [],
    },
  };
}

function writeBoth(): string {
  const dir = mkdtempSync(join(tmpdir(), "feed-"));
  writeResults(
    [result("stellar:pubnet"), result("stellar:testnet")],
    dir,
    "2026-12-14T18:00:00.000Z",
  );
  return dir;
}
const read = (dir: string, path: string) =>
  JSON.parse(readFileSync(join(dir, path), "utf8")) as Record<string, unknown>;

describe("the feed documentation matches the real output", () => {
  const dir = writeBoth();

  it("documents a payment with exactly the fields the code writes", () => {
    expect(validatePayment(sample("payment"))).toEqual([]);
    const real = read(dir, "stellar-pubnet/payments.json")["payments"] as Record<string, unknown>[];
    expect(real.length).toBeGreaterThan(0);
    for (const p of real) expect(validatePayment(p)).toEqual([]);
    expect(Object.keys(sample("payment") as object).sort()).toEqual(Object.keys(real[0]!).sort());
  });

  it("documents the summary, the coverage and the index", () => {
    expect(validateSummary(sample("summary"))).toEqual([]);
    expect(validateCoverage(sample("coverage"))).toEqual([]);
    expect(validateIndex(sample("index"))).toEqual([]);
    expect(validateSummary(read(dir, "stellar-pubnet/summary.json"))).toEqual([]);
    expect(validateCoverage(read(dir, "stellar-pubnet/coverage.json"))).toEqual([]);
    expect(Object.keys(sample("summary") as object).sort()).toEqual(
      Object.keys(read(dir, "stellar-pubnet/summary.json")).sort(),
    );
    expect(Object.keys(sample("coverage") as object).sort()).toEqual(
      Object.keys(read(dir, "stellar-pubnet/coverage.json")).sort(),
    );
  });

  it("builds an index that matches its documented shape and lists real files", () => {
    const entries = feedEntries(dir, JSON.stringify(registry));
    const index = JSON.parse(String(entries.find((e) => e.path === "index.json")!.content)) as {
      networks: Record<string, Record<string, string>>;
    };
    expect(validateIndex(index)).toEqual([]);
    expect(index).toEqual({
      ...(sample("index") as object),
      generatedAt: "2026-12-14T18:00:00.000Z",
    });
    const paths = new Set(entries.map((e) => e.path));
    for (const files of Object.values(index.networks)) {
      for (const path of Object.values(files)) expect(paths.has(path)).toBe(true);
    }
  });

  it("flags a bad field", () => {
    const bad = { ...(sample("payment") as object), amount: 20000, extra: 1 };
    expect(validatePayment(bad)).toHaveLength(2);
    const unflagged = result("stellar:pubnet").payments[0]!;
    expect(validatePayment(unflagged)).toContain("payment.flags is missing or has the wrong type");
    expect(validatePayment(withFlags(unflagged))).toEqual([]);
  });

  it("always publishes a notice file, so a normal page load has no missing request", () => {
    expect(JSON.parse(noticeEntry(dir).content.toString())).toEqual({
      schemaVersion: 1,
      offlineSnapshotFrom: null,
    });
    writeFileSync(join(dir, "notice.json"), '{"offlineSnapshotFrom":"2026-12-14T18:00:00.000Z"}');
    expect(noticeEntry(dir).content.toString()).toContain("2026-12-14");
    rmSync(join(dir, "notice.json"));
  });

  it("only publishes the named files, and fails when one is missing", () => {
    writeFileSync(join(dir, "stellar-pubnet", "backup.json"), "{}");
    const paths = feedEntries(dir, "{}").map((e) => e.path);
    expect(paths).not.toContain("pubnet/backup.json");
    expect(paths).toContain("facilitators.json");
    const empty = mkdtempSync(join(tmpdir(), "feed-"));
    expect(() => feedEntries(empty, "{}")).toThrow("npm run index");
  });
});

describe("the x402scan page", () => {
  it("is exactly what the generator writes from the registry", () => {
    expect(docs("x402scan-facilitator.md")).toBe(x402scanDocument(registry));
  });

  it("names every mainnet anchor and no testnet one", () => {
    const text = docs("x402scan-facilitator.md");
    for (const f of registry.facilitators) {
      for (const a of f.anchors) {
        expect(text.includes(a.account)).toBe(f.network === "stellar:pubnet");
      }
    }
  });
});

describe("the offline snapshot", () => {
  const fresh = () => {
    const dir = writeBoth();
    return dir;
  };

  it("falls back only when Horizon cannot be reached, and says so", async () => {
    const dir = fresh();
    takeSnapshot(dir);
    const lines: string[] = [];
    const down = () => Promise.reject(new HorizonError("gave up after 5 tries"));
    const out = await indexOrFallback(dir, down, (l) => lines.push(l));
    expect(out.offlineFrom).toBe("2026-12-14T18:00:00.000Z");
    expect(lines.join("\n")).toContain("Using the offline snapshot");
    expect(read(dir, "notice.json")).toEqual({
      schemaVersion: 1,
      offlineSnapshotFrom: "2026-12-14T18:00:00.000Z",
    });
    // A bug or a bad registry is not an outage: it must not be hidden behind the snapshot.
    await expect(
      indexOrFallback(dir, () => Promise.reject(new Error("bad registry"))),
    ).rejects.toThrow("bad registry");
    // A good run clears the notice.
    expect((await indexOrFallback(dir, () => Promise.resolve())).offlineFrom).toBeNull();
    expect(existsSync(join(dir, "notice.json"))).toBe(false);
  });

  it("is removed by a write of every network, so fresh data is never labelled offline", () => {
    const dir = fresh();
    writeFileSync(join(dir, "notice.json"), "{}");
    const both = [result("stellar:pubnet"), result("stellar:testnet")];
    writeResults(both, dir, "2026-12-15T00:00:00.000Z");
    expect(existsSync(join(dir, "notice.json"))).toBe(false);
  });

  it("stays when only one network is rewritten, because the other is still the snapshot", () => {
    const dir = fresh();
    writeFileSync(join(dir, "notice.json"), "{}");
    writeResults([result("stellar:pubnet")], dir, "2026-12-15T00:00:00.000Z");
    expect(existsSync(join(dir, "notice.json"))).toBe(true);
  });

  it("stays when the write fails and the old data is put back", () => {
    const dir = fresh();
    writeFileSync(join(dir, "notice.json"), "{}");
    const both = [result("stellar:pubnet"), result("stellar:testnet")];
    const full = () => {
      throw new Error("disk says no");
    };
    expect(() => writeResults(both, dir, "2026-12-15T00:00:00.000Z", full)).toThrow("disk says no");
    expect(existsSync(join(dir, "notice.json"))).toBe(true);
  });

  it("will not snapshot a restored or a --since run", () => {
    const dir = fresh();
    writeFileSync(join(dir, "notice.json"), "{}");
    expect(() => takeSnapshot(dir)).toThrow("old snapshot");
    const limited = fresh();
    const file = join(limited, "stellar-testnet", "coverage.json");
    writeFileSync(
      file,
      JSON.stringify({
        ...read(limited, "stellar-testnet/coverage.json"),
        since: "2026-12-01T00:00:00.000Z",
      }),
    );
    expect(() => takeSnapshot(limited)).toThrow("--since");
    expect(existsSync(join(limited, "snapshot"))).toBe(false);
  });

  it("refuses a damaged snapshot before touching the data", () => {
    const dir = fresh();
    takeSnapshot(dir);
    writeFileSync(join(dir, "stellar-pubnet", "summary.json"), "{}");
    rmSync(join(dir, "snapshot", "stellar-testnet", "payments.json"));
    expect(() => restoreSnapshot(dir)).toThrow("incomplete");
    expect(read(dir, "stellar-pubnet/summary.json")).toEqual({});
    expect(existsSync(join(dir, "notice.json"))).toBe(false);
    writeFileSync(join(dir, "snapshot", "snapshot.json"), "{}");
    expect(() => restoreSnapshot(dir)).toThrow("valid generation time");
  });

  it("is copied, restored with a notice, and refused when absent", () => {
    const dir = writeBoth();
    expect(() => restoreSnapshot(dir)).toThrow("no saved snapshot");
    expect(takeSnapshot(dir).generatedAt).toBe("2026-12-14T18:00:00.000Z");
    const other = mkdtempSync(join(tmpdir(), "feed-"));
    mkdirSync(join(other, "snapshot"));
    expect(() => takeSnapshot(other)).toThrow("npm run index");
    // Restoring puts the snapshot where the site reads, and leaves the notice.
    writeFileSync(join(dir, "stellar-pubnet", "summary.json"), "{}");
    expect(restoreSnapshot(dir).generatedAt).toBe("2026-12-14T18:00:00.000Z");
    expect(read(dir, "stellar-pubnet/summary.json")["raw"]).toBeDefined();
    expect(read(dir, "notice.json")).toEqual({
      schemaVersion: 1,
      offlineSnapshotFrom: "2026-12-14T18:00:00.000Z",
    });
  });
});
