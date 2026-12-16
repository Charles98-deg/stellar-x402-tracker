// Checks shared by the testnet seller and buyer. Nothing here touches the network.
import { StrKey } from "@stellar/stellar-sdk";
import { explorerTxUrl, NETWORKS } from "../src/config/networks.js";

export const NETWORK = "stellar:testnet";
export const FACILITATOR_URL = "https://www.x402.org/facilitator";
export const PORT = 3001;
export const ROUTE = "/weather";
export const PRICE = "$0.01";
/** $0.01 of USDC, which has 7 decimals. */
export const PRICE_STROOPS = "100000";

type Requirement = {
  scheme: string;
  network: string;
  asset: string;
  amount: string;
  payTo: string;
};

/** The buyer signs nothing unless the server asks for exactly this payment to our seller. */
export function checkRequirement(asked: Requirement, payTo: string): void {
  const same =
    asked.scheme === "exact" &&
    asked.network === NETWORK &&
    asked.asset === NETWORKS[NETWORK].usdcContract &&
    asked.amount === PRICE_STROOPS &&
    asked.payTo === payTo;
  if (!same) throw new Error("The server asked for something else: refusing to pay.");
}

export function buyerSecret(value: string | undefined): string {
  const secret = value?.trim() ?? "";
  // The value is never put in the message.
  if (!StrKey.isValidEd25519SecretSeed(secret)) {
    throw new Error("Set DEMO_BUYER_SECRET in .env to a funded testnet secret key.");
  }
  return secret;
}

export function payToAddress(value: string | undefined): string {
  const address = value?.trim() ?? "";
  if (!StrKey.isValidEd25519PublicKey(address)) {
    throw new Error("Set DEMO_PAYTO_PUBLIC in .env to the seller's public key (G...).");
  }
  return address;
}

export function parseCount(value: string | undefined): number {
  const count = Number(value ?? "1");
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    throw new Error("--count must be a whole number from 1 to 20.");
  }
  return count;
}

const HEADING = `# Testnet payments we made

| Time (UTC) | Transaction |
|---|---|
`;

export function paymentsFileText(existing: string, hash: string, time: string): string {
  return `${existing || HEADING}| ${time} | [${hash}](${explorerTxUrl(NETWORK, hash)}) |\n`;
}
