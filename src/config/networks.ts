import { Networks } from "@stellar/stellar-sdk";

export const NETWORK_IDS = ["stellar:pubnet", "stellar:testnet"] as const;
export type NetworkId = (typeof NETWORK_IDS)[number];

type NetworkConfig = {
  horizonDefault: string;
  horizonEnv: "HORIZON_PUBNET_URL" | "HORIZON_TESTNET_URL";
  passphrase: string;
  /** Stellar Asset Contract of Circle's USDC on this network. */
  usdcContract: string;
  /** Circle's classic account behind that contract. */
  usdcIssuer: string;
  /** Folder name under data/. */
  dataDir: string;
};

export const NETWORKS: Record<NetworkId, NetworkConfig> = {
  "stellar:pubnet": {
    horizonDefault: "https://horizon.stellar.org",
    horizonEnv: "HORIZON_PUBNET_URL",
    passphrase: Networks.PUBLIC,
    usdcContract: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    usdcIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    dataDir: "stellar-pubnet",
  },
  "stellar:testnet": {
    horizonDefault: "https://horizon-testnet.stellar.org",
    horizonEnv: "HORIZON_TESTNET_URL",
    passphrase: Networks.TESTNET,
    usdcContract: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    dataDir: "stellar-testnet",
  },
};

export function horizonUrl(
  network: NetworkId,
  env: Record<string, string | undefined> = process.env,
): string {
  const { horizonDefault, horizonEnv } = NETWORKS[network];
  const override = env[horizonEnv]?.trim();
  if (!override) return horizonDefault;
  const url = URL.canParse(override) ? new URL(override) : undefined;
  const local = url?.hostname === "localhost" || url?.hostname === "127.0.0.1";
  if (!url || !(url.protocol === "https:" || (url.protocol === "http:" && local))) {
    throw new Error(`${horizonEnv} must be an https URL`);
  }
  return override.replace(/\/+$/, "");
}

export { explorerAccountUrl, explorerTxUrl } from "./explorer.js";
