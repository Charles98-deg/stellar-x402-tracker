import type { NetworkId } from "../config/networks.js";
import type { HorizonClient } from "../horizon/client.js";
import type { Registry } from "../registry/schema.js";
import { indexNetwork, type NetworkResult } from "./indexer.js";
import { writeResults } from "./write.js";

export type RunOptions = {
  networks: readonly NetworkId[];
  registry: Registry;
  clientFor: (network: NetworkId) => HorizonClient;
  dataDir: string;
  since?: Date;
  maxPages: number;
  log: (line: string) => void;
};

/** Indexes every network before writing anything, so a failure leaves the old data as it was. */
export async function runIndex(options: RunOptions): Promise<NetworkResult[]> {
  const { networks, clientFor, dataDir, since, ...rest } = options;
  const results: NetworkResult[] = [];
  for (const network of networks) {
    const result = await indexNetwork({
      ...rest,
      network,
      client: clientFor(network),
      ...(since !== undefined && { since }),
    });
    const { coverage } = result;
    rest.log(
      `${network}: ${coverage.anchorTxSeen} tx seen, ${coverage.payments} payments, ` +
        `${coverage.failed} failed, ${coverage.anchorTxSeen - coverage.payments - coverage.failed} other`,
    );
    for (const warning of coverage.warnings) rest.log(`warning: ${warning}`);
    results.push(result);
  }
  writeResults(results, dataDir, new Date().toISOString());
  return results;
}
