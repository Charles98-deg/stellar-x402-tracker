// No imports here: the website bundles this file, and must not pull in the Stellar SDK.
const EXPLORER = "https://stellar.expert/explorer";
type Network = "stellar:pubnet" | "stellar:testnet";

const root = (network: Network) =>
  `${EXPLORER}/${network === "stellar:pubnet" ? "public" : "testnet"}`;

export const explorerTxUrl = (network: Network, hash: string): string =>
  `${root(network)}/tx/${encodeURIComponent(hash)}`;

export const explorerAccountUrl = (network: Network, address: string): string =>
  `${root(network)}/${address.startsWith("C") ? "contract" : "account"}/${encodeURIComponent(address)}`;
