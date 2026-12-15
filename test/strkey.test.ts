import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { splitAddress } from "../src/decode/address.js";
import { looksLikeSecret, parseAddress } from "../web/strkey.js";

const G = "GA5SXMFJTUPTZRIEKM6XZLCYOZRMUEE6KGAHL3GXDBG64DYOUIWYIF3M";
const C = "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";
const muxed = (id: bigint) => {
  const raw = Buffer.alloc(40);
  raw.set(StrKey.decodeEd25519PublicKey(G));
  raw.writeBigUInt64BE(id, 32);
  return StrKey.encodeMed25519PublicKey(raw);
};
const muxedContract = (id: bigint) => {
  const raw = Buffer.alloc(40);
  raw.set(StrKey.decodeContract(C));
  raw.writeBigUInt64BE(id, 32);
  return StrKey.encodeMuxedContract(raw);
};

describe("reading addresses on the website", () => {
  it.each([G, C, muxed(0n), muxed(2n ** 64n - 1n), muxedContract(7n)])(
    "agrees with the SDK about %s",
    (address) => {
      const mine = parseAddress(address);
      expect(mine?.base).toBe(splitAddress(address).base);
      expect(mine?.address).toBe(address);
    },
  );

  it("agrees with the SDK on random accounts", () => {
    for (let i = 0; i < 50; i++) {
      const key = Keypair.random().publicKey();
      expect(parseAddress(key)?.base).toBe(key);
    }
  });

  it("rejects a wrong checksum, a wrong length, wrong letters and other kinds", () => {
    const flipped = `${G.slice(0, -1)}${G.endsWith("A") ? "B" : "A"}`;
    for (const bad of [flipped, G.slice(1), `${G}A`, G.toLowerCase(), "", " ", `${G} `, "hello"]) {
      expect(parseAddress(bad)).toBeUndefined();
    }
    expect(parseAddress(Keypair.random().secret())).toBeUndefined();
    expect(parseAddress(StrKey.encodeSha256Hash(Buffer.alloc(32)))).toBeUndefined();
  });

  it("rejects an M or W string that differs only in its spare last bit", () => {
    for (const address of [muxed(5n), muxedContract(5n)]) {
      const last = address.at(-1)!;
      const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
      const other = alphabet[alphabet.indexOf(last) ^ 1]!;
      expect(parseAddress(`${address.slice(0, -1)}${other}`)).toBeUndefined();
      expect(StrKey.isValidMed25519PublicKey(`${address.slice(0, -1)}${other}`)).toBe(false);
    }
  });

  it("spots a secret seed, however it is padded, cased or mistyped", () => {
    const secret = Keypair.random().secret();
    for (const text of [
      secret,
      ` ${secret} `,
      secret.toLowerCase(),
      `${secret.slice(0, 30)}0${secret.slice(31)}`,
    ]) {
      expect(looksLikeSecret(text)).toBe(true);
    }
    expect(looksLikeSecret(G)).toBe(false);
    expect(looksLikeSecret(C)).toBe(false);
  });
});
