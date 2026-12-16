import { describe, expect, it } from "vitest";
import {
  buyerSecret,
  checkRequirement,
  parseCount,
  payToAddress,
  paymentsFileText,
  PRICE_STROOPS,
} from "../demo/lib.js";
import { NETWORKS } from "../src/config/networks.js";

const G = "GBIX2M7HNL2G2VYU5KZ446OSN55ZWHS3WBEUP4JTLS6R34VXIGTDOAFI";
const good = {
  scheme: "exact",
  network: "stellar:testnet",
  asset: NETWORKS["stellar:testnet"].usdcContract,
  amount: PRICE_STROOPS,
  payTo: G,
};

describe("testnet demo safety checks", () => {
  it("accepts only our exact testnet USDC price to our own seller", () => {
    expect(() => checkRequirement(good, G)).not.toThrow();
    for (const bad of [
      { network: "stellar:pubnet" },
      { asset: NETWORKS["stellar:pubnet"].usdcContract },
      { amount: "100001" },
      { amount: "0.01" },
      { scheme: "upto" },
      { payTo: "GA5SXMFJTUPTZRIEKM6XZLCYOZRMUEE6KGAHL3GXDBG64DYOUIWYIF3M" },
    ]) {
      expect(() => checkRequirement({ ...good, ...bad }, G)).toThrow("refusing to pay");
    }
  });

  it("never repeats a bad secret in its error", () => {
    const secretLike = "SNOTAREALSECRET";
    expect(() => buyerSecret(secretLike)).toThrow("DEMO_BUYER_SECRET");
    expect(() => buyerSecret(secretLike)).not.toThrow(secretLike);
    expect(() => buyerSecret(undefined)).toThrow("DEMO_BUYER_SECRET");
  });

  it("wants a valid public key for the seller", () => {
    expect(payToAddress(` ${G} `)).toBe(G);
    for (const bad of [undefined, "", "G123", G.toLowerCase()]) {
      expect(() => payToAddress(bad)).toThrow("DEMO_PAYTO_PUBLIC");
    }
  });

  it("limits how many payments one run makes", () => {
    expect(parseCount(undefined)).toBe(1);
    expect(parseCount("5")).toBe(5);
    for (const bad of ["0", "-1", "1.5", "21", "x"])
      expect(() => parseCount(bad)).toThrow("1 to 20");
  });

  it("appends a payment row, adding the heading once", () => {
    const first = paymentsFileText("", "abc", "2026-12-17T10:00:00.000Z");
    const second = paymentsFileText(first, "def", "2026-12-17T10:01:00.000Z");
    expect(second.match(/^# /gm)).toHaveLength(1);
    expect(second).toContain("https://stellar.expert/explorer/testnet/tx/abc");
    expect(second).toContain("| 2026-12-17T10:01:00.000Z |");
  });
});
