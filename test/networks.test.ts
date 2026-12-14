import { Asset } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { explorerAccountUrl, explorerTxUrl, horizonUrl, NETWORKS } from "../src/config/networks.js";

const USDC_ISSUER = {
  "stellar:pubnet": "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
  "stellar:testnet": "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
} as const;

describe("network config", () => {
  it.each(["stellar:pubnet", "stellar:testnet"] as const)(
    "has the USDC contract id the SDK derives for %s",
    (id) => {
      const derived = new Asset("USDC", USDC_ISSUER[id]).contractId(NETWORKS[id].passphrase);
      expect(NETWORKS[id].usdcContract).toBe(derived);
    },
  );

  it("builds explorer links", () => {
    expect(explorerTxUrl("stellar:pubnet", "abc")).toBe(
      "https://stellar.expert/explorer/public/tx/abc",
    );
    expect(explorerAccountUrl("stellar:testnet", "GABC")).toBe(
      "https://stellar.expert/explorer/testnet/account/GABC",
    );
  });

  it.each(["/", "horizon.stellar.org", "http://horizon.example", "ftp://x"])(
    "rejects the override %s",
    (value) => {
      expect(() => horizonUrl("stellar:pubnet", { HORIZON_PUBNET_URL: value })).toThrow(
        /HORIZON_PUBNET_URL/,
      );
    },
  );

  it("allows plain http only on this machine", () => {
    expect(horizonUrl("stellar:pubnet", { HORIZON_PUBNET_URL: "http://localhost:8000" })).toBe(
      "http://localhost:8000",
    );
  });

  it("uses an override only when it is not blank", () => {
    expect(horizonUrl("stellar:pubnet", {})).toBe("https://horizon.stellar.org");
    expect(horizonUrl("stellar:pubnet", { HORIZON_PUBNET_URL: " " })).toBe(
      "https://horizon.stellar.org",
    );
    expect(horizonUrl("stellar:testnet", { HORIZON_TESTNET_URL: "https://h.example/" })).toBe(
      "https://h.example",
    );
  });
});
