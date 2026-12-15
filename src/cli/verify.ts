import { parseArgs } from "node:util";
import { explorerTxUrl, horizonUrl, NETWORK_IDS } from "../config/networks.js";
import { createHorizonClient, HorizonError } from "../horizon/client.js";
import { loadRegistry } from "../registry/schema.js";
import { verifyTransaction } from "../verify/verify.js";

const USAGE = "usage: npm run verify -- <transaction hash> [--network pubnet|testnet]";

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    options: { network: { type: "string", default: "pubnet" } },
    allowPositionals: true,
  });
  const network = NETWORK_IDS.find((id) => id === `stellar:${values.network}`);
  const [hash, ...extra] = positionals;
  if (!network || !hash || extra.length > 0) throw new Error(USAGE);

  const verdict = await verifyTransaction({
    hash: hash.toLowerCase(),
    network,
    registry: loadRegistry(),
    client: createHorizonClient({ baseUrl: horizonUrl(network) }),
  });
  console.log(explorerTxUrl(network, hash.toLowerCase()));
  if (verdict.result === "NOT_COUNTED") {
    console.log(`NOT COUNTED: the tracker does not count this transaction (${verdict.reason}).`);
    process.exitCode = 2;
    return;
  }
  for (const c of verdict.checks) {
    console.log(`${c.same ? "ok  " : "DIFF"} ${c.field}: ours ${c.ours} | Horizon ${c.horizon}`);
  }
  console.log(verdict.failed ? `${verdict.result} (a failed settlement)` : verdict.result);
  if (verdict.result === "MISMATCH") process.exitCode = 1;
}

main().catch((error: unknown) => {
  const notFound = error instanceof HorizonError && error.status === 404;
  console.error(
    notFound
      ? "That transaction was not found on this network."
      : error instanceof Error
        ? error.message
        : error,
  );
  process.exitCode = 1;
});
