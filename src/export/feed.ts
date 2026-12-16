// No SDK imports: the site's build tool loads this file.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const FEED_VERSION = 1;
export const FEED_NETWORKS = ["pubnet", "testnet"] as const;
export const FEED_FILES = [
  "summary.json",
  "coverage.json",
  "payments.json",
  "failed.json",
] as const;
type Entry = { path: string; content: string | Buffer };

/** The folder the indexer wrote for a network. */
const folder = (network: string) => `stellar-${network}`;

/**
 * Every file of the public feed, by path under `data/v1/`. Only files named here are ever
 * published, whatever else lies in the data folder.
 */
export function feedEntries(dataDir: string, registryJson: string): Entry[] {
  const entries: Entry[] = [];
  const networks: Record<string, Record<string, string>> = {};
  let generatedAt = "";
  for (const network of FEED_NETWORKS) {
    networks[network] = {};
    for (const file of FEED_FILES) {
      const source = join(dataDir, folder(network), file);
      if (!existsSync(source)) {
        throw new Error(`data/${folder(network)}/${file} is missing. Run "npm run index" first.`);
      }
      const content = readFileSync(source);
      if (file === "summary.json") {
        const at = (JSON.parse(content.toString("utf8")) as { generatedAt?: string }).generatedAt;
        if (typeof at === "string" && at > generatedAt) generatedAt = at;
      }
      entries.push({ path: `${network}/${file}`, content });
      networks[network][file.replace(".json", "")] = `${network}/${file}`;
    }
  }
  entries.push({ path: "facilitators.json", content: registryJson });
  const index = {
    schemaVersion: FEED_VERSION,
    generatedAt,
    networks,
    facilitators: "facilitators.json",
  };
  entries.push({ path: "index.json", content: `${JSON.stringify(index, null, 2)}\n` });
  return entries;
}

/**
 * The notice the page reads. The offline demo leaves one when it fell back to a saved snapshot;
 * otherwise it says there is none, so a normal page load asks for no missing file.
 */
export function noticeEntry(dataDir: string): Entry {
  const file = join(dataDir, "notice.json");
  const content = existsSync(file)
    ? readFileSync(file)
    : `${JSON.stringify({ schemaVersion: FEED_VERSION, offlineSnapshotFrom: null })}\n`;
  return { path: "notice.json", content };
}
