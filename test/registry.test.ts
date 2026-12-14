import { describe, expect, it } from "vitest";
import { anchorsFor, loadRegistry, parseRegistry } from "../src/registry/schema.js";

const PUB = "GA5SXMFJTUPTZRIEKM6XZLCYOZRMUEE6KGAHL3GXDBG64DYOUIWYIF3M";

const entry = (over: Record<string, unknown> = {}, anchor: Record<string, unknown> = {}) => ({
  id: "example",
  name: "Example",
  url: "https://example.org",
  network: "stellar:pubnet",
  anchors: [
    {
      account: PUB,
      role: "fee",
      evidence: "https://example.org/proof",
      verifiedOn: "2026-12-14",
      ...anchor,
    },
  ],
  startDate: "2026-03-01",
  active: true,
  ...over,
});
const registry = (...facilitators: unknown[]) => ({ schemaVersion: 1, facilitators });

describe("the shipped registry", () => {
  const shipped = loadRegistry();

  it("lists the three facilitators", () => {
    expect(shipped.facilitators.map((f) => f.id)).toEqual([
      "built-on-stellar",
      "coinbase-x402-org",
      "rail402-testnet",
    ]);
  });

  it("gives every anchor an evidence link and a verified date", () => {
    for (const anchor of shipped.facilitators.flatMap((f) => f.anchors)) {
      expect(anchor.evidence).toMatch(/^https:\/\//);
      expect(anchor.verifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("maps each anchor account of a network to its facilitator", () => {
    const pubnet = anchorsFor(shipped, "stellar:pubnet");
    expect([...pubnet.entries()]).toEqual([[PUB, "built-on-stellar"]]);
    const testnet = shipped.facilitators
      .filter((f) => f.network === "stellar:testnet")
      .flatMap((f) => f.anchors);
    expect(anchorsFor(shipped, "stellar:testnet").size).toBe(testnet.length);
  });
});

describe("registry validation", () => {
  it("accepts a good entry", () => {
    expect(parseRegistry(registry(entry())).facilitators).toHaveLength(1);
  });

  it.each([
    ["a lowercase address", registry(entry({}, { account: PUB.toLowerCase() })), /account/],
    ["a bad checksum", registry(entry({}, { account: `${PUB.slice(0, -1)}A` })), /account/],
    ["missing evidence", registry(entry({}, { evidence: undefined })), /evidence/],
    ["non-https evidence", registry(entry({}, { evidence: "http://x.org" })), /evidence/],
    ["a bad date", registry(entry({}, { verifiedOn: "14/12/2026" })), /verifiedOn/],
    ["an impossible date", registry(entry({ startDate: "2026-02-30" })), /startDate/],
    ["an unknown network", registry(entry({ network: "stellar:main" })), /network/],
    ["an unknown role", registry(entry({}, { role: "owner" })), /role/],
    ["no anchors", registry(entry({ anchors: [] })), /anchors/],
    ["an empty registry", registry(), /empty/],
    ["a future verified date", registry(entry({}, { verifiedOn: "2999-01-01" })), /verifiedOn/],
    ["a junk link", registry(entry({}, { evidence: "https://?" })), /evidence/],
    ["a duplicate id", registry(entry(), entry()), /duplicate/],
    ["a newer schema", { schemaVersion: 2, facilitators: [] }, /schemaVersion/],
  ])("rejects %s", (_label, input, message) => {
    expect(() => parseRegistry(input)).toThrow(message);
  });

  it("keeps the accounts of a retired facilitator, so its history stays indexed", () => {
    const retired = parseRegistry(registry(entry({ active: false })));
    expect(anchorsFor(retired, "stellar:pubnet").size).toBe(1);
  });

  it("rejects one account claimed by two facilitators on the same network", () => {
    expect(() => parseRegistry(registry(entry(), entry({ id: "other" })))).toThrow(/claimed/);
  });
});
