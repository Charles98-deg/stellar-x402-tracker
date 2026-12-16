// Pays the demo seller on Stellar testnet and records each settlement hash.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { decodePaymentResponseHeader, x402Client, x402HTTPClient } from "@x402/fetch";
import { createEd25519Signer, getNetworkPassphrase } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import { explorerTxUrl } from "../src/config/networks.js";
import {
  buyerSecret,
  checkRequirement,
  NETWORK,
  parseCount,
  payToAddress,
  paymentsFileText,
  PORT,
  ROUTE,
} from "./lib.js";

const RPC_URL = "https://soroban-testnet.stellar.org";
const URL_PAID = `http://127.0.0.1:${PORT}${ROUTE}`;
const RECORD = fileURLToPath(new URL("./payments-made.md", import.meta.url));

/** The official quickstart sets the fee to 1 stroop to stay within the testnet facilitator's limit. */
function withMinimumFee(xdr: string): string {
  const networkPassphrase = getNetworkPassphrase(NETWORK);
  const tx = new Transaction(xdr, networkPassphrase);
  const envelope = tx.toEnvelope();
  if (envelope.type !== "envelopeTypeTx") throw new Error("Expected a v1 transaction envelope.");
  const ext = envelope.value.tx.ext;
  if (ext.type !== "sorobanData") return xdr;
  return TransactionBuilder.cloneFrom(tx, {
    fee: "1",
    sorobanData: ext.value,
    networkPassphrase,
  })
    .build()
    .toXDR();
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { count: { type: "string" } } });
  const count = parseCount(values.count);
  const payTo = payToAddress(process.env["DEMO_PAYTO_PUBLIC"]);
  const signer = createEd25519Signer(buyerSecret(process.env["DEMO_BUYER_SECRET"]), NETWORK);
  const client = new x402Client().register(
    "stellar:*",
    new ExactStellarScheme(signer, { url: RPC_URL }),
  );
  const http = new x402HTTPClient(client);

  for (let n = 1; n <= count; n++) {
    const first = await fetch(URL_PAID);
    if (first.status !== 402) throw new Error(`Expected 402 from the seller, got ${first.status}.`);
    const required = http.getPaymentRequiredResponse((name) => first.headers.get(name));
    for (const asked of required.accepts) checkRequirement(asked, payTo);
    const payload = await client.createPaymentPayload(required);
    const unsigned = payload.payload["transaction"];
    if (typeof unsigned !== "string") throw new Error("The payment has no transaction.");
    const headers = http.encodePaymentSignatureHeader({
      ...payload,
      payload: { ...payload.payload, transaction: withMinimumFee(unsigned) },
    });
    const paid = await fetch(URL_PAID, { headers });
    const receipt = paid.headers.get("payment-response");
    const settled = receipt ? decodePaymentResponseHeader(receipt) : undefined;
    if (!paid.ok || !settled?.success || !/^[0-9a-f]{64}$/.test(settled.transaction)) {
      throw new Error(`Payment ${n} was not settled (HTTP ${paid.status}).`);
    }
    const existing = existsSync(RECORD) ? readFileSync(RECORD, "utf8") : "";
    const time = new Date().toISOString();
    writeFileSync(RECORD, paymentsFileText(existing, settled.transaction, time));
    console.log(`payment ${n}/${count}: ${explorerTxUrl(NETWORK, settled.transaction)}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
