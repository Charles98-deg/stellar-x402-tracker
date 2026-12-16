import { describe, expect, it } from "vitest";
import {
  compareSigners,
  fetchSupported,
  formatReport,
  stellarSigners,
  type Supported,
} from "../src/registry/refresh.js";
import { loadRegistry } from "../src/registry/schema.js";

const registry = loadRegistry();
const [first] = registry.facilitators;
const anchor = first!.anchors[0]!.account;
const NEW = "GC6CSXBV4C6RL3HEDTW57KXYXSSXKAWKGYDEOSATXM3XNKXSR2VRYN3K";
const OTHER = "GC5OLUZ4WANPN6VT7YGTK2SRMZG762KOVKJXHWIO4K57UBASO2FMNRET";
const NET = "stellar:pubnet";
const reply = (status: number, body: unknown) => () =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe("registry refresh", () => {
  it("reads only this network's signers, once each", () => {
    const body = {
      signers: {
        "eip155:*": ["0xabc"],
        "stellar:*": [NEW, NEW],
        "stellar:pubnet": [anchor, 7],
        "stellar:testnet": [OTHER],
      },
    };
    expect(stellarSigners(body, "stellar:pubnet")).toEqual([NEW, anchor]);
  });

  it("gives nothing for a body with no usable Stellar signer list", () => {
    const bad = [null, "x", [], {}, { signers: null }, { signers: { "stellar:*": "G" } }];
    for (const body of [...bad, { signers: { "stellar:testnet": [NEW] } }]) {
      expect(stellarSigners(body, "stellar:pubnet")).toBeUndefined();
    }
  });

  it("drops anything that is not shaped like a Stellar address", () => {
    const body = { signers: { "stellar:*": ["\u001b[2Jfake", `${NEW}\n`, NEW] } };
    expect(stellarSigners(body, "stellar:pubnet")).toEqual([NEW]);
  });

  it("reports additions and missing signers, and says nothing when they match", () => {
    const supported = new Map<string, Supported>(
      registry.facilitators.map((f) => [f.id, { signers: f.anchors.map((a) => a.account) }]),
    );
    expect(
      compareSigners(registry, supported).every((r) => !r.added.length && !r.notListed.length),
    ).toBe(true);
    supported.set(first!.id, { signers: [NEW] });
    const [report] = compareSigners(registry, supported);
    expect(report).toMatchObject({ id: first!.id, added: [NEW], notListed: [anchor] });
    expect(formatReport([report!]).join("\n")).toContain(
      `+ listed now, not in the registry: ${NEW}`,
    );
  });

  it("does not treat a reply without signers as every account removed", async () => {
    expect(await fetchSupported("https://x.example", NET, reply(200, { error: "busy" }))).toEqual({
      unavailable: "the reply had no Stellar signer list",
    });
  });

  it("never follows a redirect", async () => {
    let redirect: unknown;
    await fetchSupported("https://x.example", NET, (_url, init) => {
      redirect = init.redirect;
      return reply(200, {})();
    });
    expect(redirect).toBe("error");
  });

  it("says plainly when an endpoint cannot be checked", async () => {
    expect(await fetchSupported("https://x.example", NET, reply(401, {}))).toMatchObject({
      unavailable: expect.stringContaining("credentials") as string,
    });
    expect(await fetchSupported("https://x.example", NET, reply(500, {}))).toEqual({
      unavailable: "HTTP 500",
    });
    expect(await fetchSupported("http://x.example", NET, reply(200, {}))).toEqual({
      unavailable: "not an https address",
    });
    expect(
      await fetchSupported("https://x.example", NET, () => Promise.reject(new Error("down"))),
    ).toEqual({ unavailable: "down" });
    expect(
      await fetchSupported(
        "https://x.example/",
        NET,
        reply(200, { signers: { "stellar:*": [NEW] } }),
      ),
    ).toEqual({ signers: [NEW] });
    const unavailable = compareSigners(
      registry,
      new Map([[first!.id, { unavailable: "HTTP 500" }]]),
    );
    expect(unavailable[0]).toMatchObject({ unavailable: "HTTP 500", added: [] });
    expect(formatReport(unavailable)[0]).toContain("could not check: HTTP 500");
  });
});
