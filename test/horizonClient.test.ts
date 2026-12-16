import { describe, expect, it } from "vitest";
import { createHorizonClient } from "../src/horizon/client.js";

const BASE = "https://horizon.example";

type Step = { status?: number; body?: unknown; headers?: Record<string, string> } | Error;

/** A fetch that answers from a script, plus a clock that only moves when the client sleeps. */
function harness(steps: Step[]) {
  const urls: string[] = [];
  const sleeps: number[] = [];
  let clock = 0;
  const client = createHorizonClient({
    baseUrl: BASE,
    fetch: (url) => {
      urls.push(url);
      const step = steps.shift();
      if (!step) throw new Error("unexpected request");
      if (step instanceof Error) return Promise.reject(step);
      const body = typeof step.body === "string" ? step.body : JSON.stringify(step.body ?? {});
      return Promise.resolve(
        new Response(body, { status: step.status ?? 200, headers: step.headers ?? {} }),
      );
    },
    sleep: (ms) => {
      sleeps.push(ms);
      clock += ms;
      return Promise.resolve();
    },
    now: () => clock,
  });
  return { client, urls, sleeps };
}

const page = (ids: string[], next?: string) => ({
  body: {
    _embedded: { records: ids.map((hash) => ({ hash })) },
    ...(next !== undefined && { _links: { next: { href: next } } }),
  },
});

describe("Horizon client", () => {
  it("retries and then succeeds", async () => {
    const h = harness([{ status: 503 }, new TypeError("fetch failed"), { body: { ok: 1 } }]);
    await expect(h.client.getJson("/x")).resolves.toEqual({ ok: 1 });
    expect(h.urls).toHaveLength(3);
    expect(h.sleeps).toEqual([1000, 2000]);
  });

  it("retries a reply that is cut off", async () => {
    const h = harness([{ body: '{"half":' }, { body: { ok: 1 } }]);
    await expect(h.client.getJson("/x")).resolves.toEqual({ ok: 1 });
  });

  it("gives up after 5 tries with a clear error", async () => {
    const h = harness(Array.from({ length: 5 }, () => ({ status: 500 })));
    await expect(h.client.getJson("/x")).rejects.toThrow(
      "gave up after 5 tries: HTTP 500 for https://horizon.example/x",
    );
    expect(h.sleeps).toEqual([1000, 2000, 4000, 8000]);
  });

  it.each([
    ["7", 7000],
    ["600", 60_000],
    ["nonsense", 1000],
  ])("honours Retry-After %s, capped at 60 s", async (header, wait) => {
    const h = harness([{ status: 429, headers: { "Retry-After": header } }, { body: {} }]);
    await h.client.getJson("/x");
    expect(h.sleeps).toEqual([wait]);
  });

  it("gives up on a storm of 429s instead of asking forever", async () => {
    const limited = { status: 429, headers: { "Retry-After": "600" } };
    const h = harness(Array.from({ length: 5 }, () => limited));
    await expect(h.client.getJson("/x")).rejects.toThrow("gave up after 5 tries: HTTP 429");
    expect(h.urls).toHaveLength(5);
    expect(h.sleeps).toEqual([60_000, 60_000, 60_000, 60_000]);
  });

  it.each([400, 404, 410])("does not retry HTTP %i", async (status) => {
    const h = harness([{ status }]);
    await expect(h.client.getJson("/x")).rejects.toThrow(`HTTP ${status} for ${BASE}/x`);
    expect(h.urls).toHaveLength(1);
  });

  it("keeps requests at least 200 ms apart", async () => {
    const h = harness([{ body: {} }, { body: {} }, { body: {} }]);
    for (const path of ["/a", "/b", "/c"]) await h.client.getJson(path);
    expect(h.sleeps).toEqual([200, 200]);
  });

  it("follows next links until an empty page, staying on the configured server", async () => {
    const h = harness([
      page(["a"], `${BASE}/accounts/G/transactions?cursor=1`),
      page(["b"], "https://elsewhere.example/accounts/G/transactions?cursor=2"),
      page([], `${BASE}/accounts/G/transactions?cursor=3`),
    ]);
    const seen: string[] = [];
    for await (const records of h.client.transactions("G")) {
      seen.push(...records.map((r) => r.hash));
    }
    expect(seen).toEqual(["a", "b"]);
    expect(h.urls).toEqual([
      `${BASE}/accounts/G/transactions?order=desc&limit=200&include_failed=true`,
      `${BASE}/accounts/G/transactions?cursor=1`,
      `${BASE}/accounts/G/transactions?cursor=2`,
    ]);
  });

  it("fails rather than stopping early when a page has no next link", async () => {
    const h = harness([page(["a"])]);
    const walk = h.client.transactions("G");
    await walk.next();
    await expect(walk.next()).rejects.toThrow(/no next link/);
  });

  it("fails on a next link that leads back to the same page", async () => {
    const same = `${BASE}/accounts/G/transactions?order=desc&limit=200&include_failed=true`;
    const h = harness([page(["a"], same)]);
    const walk = h.client.transactions("G");
    await walk.next();
    await expect(walk.next()).rejects.toThrow(/repeats/);
  });

  it("queues requests made at the same time", async () => {
    const h = harness([{ body: {} }, { body: {} }, { body: {} }]);
    await Promise.all(["/a", "/b", "/c"].map((path) => h.client.getJson(path)));
    expect(h.sleeps).toEqual([200, 200]); // the fake clock has moved on by the third call
  });

  it("rejects a page with no records array", async () => {
    const h = harness([{ body: { nothing: true } }]);
    await expect(h.client.transactions("G").next()).rejects.toThrow(/unexpected page/);
  });
});
