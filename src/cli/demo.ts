import { spawnSync } from "node:child_process";
import { NETWORK_IDS, horizonUrl } from "../config/networks.js";
import { indexOrFallback } from "../demo/snapshot.js";
import { createHorizonClient } from "../horizon/client.js";
import { parseSince } from "../index/indexer.js";
import { runIndex } from "../index/run.js";
import { loadRegistry } from "../registry/schema.js";

const DATA = "data";

async function main(): Promise<void> {
  const registry = loadRegistry();
  await indexOrFallback(
    DATA,
    () =>
      runIndex({
        networks: NETWORK_IDS,
        registry,
        clientFor: (network) => createHorizonClient({ baseUrl: horizonUrl(network) }),
        dataDir: DATA,
        since: parseSince("30d"),
        maxPages: 10,
        log: (line) => console.log(line),
      }),
    (line) => console.log(line),
  );
  const run = (args: string[]) => spawnSync("npx", args, { stdio: "inherit" }).status ?? 1;
  if (run(["vite", "build", "web", "--base", "./", "--outDir", "../dist", "--emptyOutDir"]) !== 0) {
    throw new Error("The site did not build.");
  }
  console.log("Serving the site. Press Ctrl+C to stop.");
  process.exitCode = run(["vite", "preview", "web", "--outDir", "../dist", "--host", "127.0.0.1"]);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
