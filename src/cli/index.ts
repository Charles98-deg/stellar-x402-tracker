import { parseArgs } from "node:util";
import { horizonUrl, NETWORK_IDS, type NetworkId } from "../config/networks.js";
import { createHorizonClient } from "../horizon/client.js";
import { parseSince } from "../index/indexer.js";
import { runIndex } from "../index/run.js";
import { loadRegistry } from "../registry/schema.js";

const USAGE =
  "usage: npm run index -- --network pubnet|testnet|all [--since 2026-03-01|30d] [--max-pages N]";

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      network: { type: "string", default: "all" },
      since: { type: "string" },
      "max-pages": { type: "string", default: "500" },
    },
  });
  const networks: readonly NetworkId[] | undefined =
    values.network === "all"
      ? NETWORK_IDS
      : NETWORK_IDS.filter((id) => id === `stellar:${values.network}`);
  if (networks.length === 0) throw new Error(USAGE);
  const maxPages = Number(values["max-pages"]);
  if (!Number.isInteger(maxPages) || maxPages < 1) throw new Error(USAGE);

  await runIndex({
    networks,
    registry: loadRegistry(),
    clientFor: (network) => createHorizonClient({ baseUrl: horizonUrl(network) }),
    dataDir: "data",
    ...(values.since !== undefined && { since: parseSince(values.since) }),
    maxPages,
    log: (line) => console.log(line),
  });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  console.error("Nothing was written.");
  process.exitCode = 1;
});
