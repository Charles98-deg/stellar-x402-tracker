import { Networks } from "@stellar/stellar-sdk";

export const NETWORK_IDS = ["stellar:pubnet", "stellar:testnet"] as const;
export type NetworkId = (typeof NETWORK_IDS)[number];

type NetworkConfig = {
  horizonDefault: string;
  horizonEnv: "HORIZON_PUBNET_URL" | "HORIZON_TESTNET_URL";
  passphrase: string;
  /** Stellar Asset Contract of Circle's USDC on this network. */
  usdcContract: string;
  explorerPath: "public" | "testnet";
  /** Folder name under data/. */
  dataDir: string;
};

export const NETWORKS: Record<NetworkId, NetworkConfig> = {
  "stellar:pubnet": {
    horizonDefault: "https://horizon.stellar.org",
    horizonEnv: "HORIZON_PUBNET_URL",
    passphrase: Networks.PUBLIC,
    usdcContract: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    explorerPath: "public",
    dataDir: "stellar-pubnet",
  },
  "stellar:testnet": {
    horizonDefault: "https://horizon-testnet.stellar.org",
    horizonEnv: "HORIZON_TESTNET_URL",
    passphrase: Networks.TESTNET,
    usdcContract: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    explorerPath: "testnet",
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

const EXPLORER = "https://stellar.expert/explorer";

export const explorerTxUrl = (network: NetworkId, hash: string): string =>
  `${EXPLORER}/${NETWORKS[network].explorerPath}/tx/${hash}`;

export const explorerAccountUrl = (network: NetworkId, account: string): string =>
  `${EXPLORER}/${NETWORKS[network].explorerPath}/account/${account}`;
