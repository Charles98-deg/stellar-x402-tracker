import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { FEED_FILES, FEED_NETWORKS } from "../export/feed.js";
import { HorizonError } from "../horizon/client.js";

const folder = (network: string) => `stellar-${network}`;
const SNAPSHOT = "snapshot";

export type SnapshotInfo = { schemaVersion: 1; generatedAt: string };

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

function generatedAt(dir: string): string {
  const file = join(dir, folder("pubnet"), "summary.json");
  if (!existsSync(file)) throw new Error(`${file} is missing. Run "npm run index" first.`);
  const at = (readJson(file) as { generatedAt?: unknown }).generatedAt;
  if (typeof at !== "string") throw new Error(`${file} has no generatedAt`);
  return at;
}

/**
 * Copies the current output to data/snapshot/, to be committed by hand. It refuses output that is
 * not a full run: one cut short by --since, or one that is itself a restored snapshot.
 */
export function takeSnapshot(dataDir: string): SnapshotInfo {
  if (existsSync(join(dataDir, "notice.json"))) {
    throw new Error('data/ holds an old snapshot, not a fresh run. Run "npm run index" first.');
  }
  const info: SnapshotInfo = { schemaVersion: 1, generatedAt: generatedAt(dataDir) };
  for (const network of FEED_NETWORKS) {
    for (const file of FEED_FILES) {
      if (!existsSync(join(dataDir, folder(network), file))) {
        throw new Error(`data/${folder(network)}/${file} is missing. Run "npm run index" first.`);
      }
    }
    const coverage = readJson(join(dataDir, folder(network), "coverage.json")) as {
      since?: unknown;
    };
    if (coverage.since !== null) {
      throw new Error(
        `The ${network} run was limited by --since. Run "npm run index -- --network all" for a full history.`,
      );
    }
  }
  // Build the new snapshot beside the old one, then swap, so a failed copy loses nothing.
  const staging = mkdtempSync(join(dataDir, ".tmp-snapshot-"));
  try {
    for (const network of FEED_NETWORKS) {
      mkdirSync(join(staging, folder(network)));
      for (const file of FEED_FILES) {
        cpSync(join(dataDir, folder(network), file), join(staging, folder(network), file));
      }
    }
    writeFileSync(join(staging, "snapshot.json"), `${JSON.stringify(info, null, 2)}\n`);
    const target = join(dataDir, SNAPSHOT);
    rmSync(target, { recursive: true, force: true });
    renameSync(staging, target);
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    throw error;
  }
  return info;
}

/** Puts the committed snapshot where the site reads its data, and leaves a notice saying so. */
export function restoreSnapshot(dataDir: string): SnapshotInfo {
  const source = join(dataDir, SNAPSHOT);
  const infoFile = join(source, "snapshot.json");
  if (!existsSync(infoFile)) throw new Error("There is no saved snapshot to fall back to.");
  const info = readJson(infoFile) as Partial<SnapshotInfo>;
  if (typeof info.generatedAt !== "string" || Number.isNaN(Date.parse(info.generatedAt))) {
    throw new Error("The saved snapshot has no valid generation time, so it was not used.");
  }
  for (const network of FEED_NETWORKS) {
    for (const file of FEED_FILES) {
      if (!existsSync(join(source, folder(network), file))) {
        throw new Error(`The saved snapshot is incomplete (${folder(network)}/${file}).`);
      }
    }
  }
  // The notice goes first: if anything fails after it, the data is never shown as live.
  writeFileSync(
    join(dataDir, "notice.json"),
    `${JSON.stringify({ schemaVersion: 1, offlineSnapshotFrom: info.generatedAt })}\n`,
  );
  for (const network of FEED_NETWORKS) {
    cpSync(join(source, folder(network)), join(dataDir, folder(network)), { recursive: true });
  }
  return { schemaVersion: 1, generatedAt: info.generatedAt };
}

export function clearNotice(dataDir: string): void {
  rmSync(join(dataDir, "notice.json"), { force: true });
}

/**
 * Runs the index. If Horizon cannot be reached, falls back to the saved snapshot and says so.
 * Any other failure (a bad registry, a full disk, a bug) is not an outage and is passed on.
 */
export async function indexOrFallback(
  dataDir: string,
  index: () => Promise<unknown>,
  log: (line: string) => void = () => {},
): Promise<{ offlineFrom: string | null }> {
  try {
    await index();
    clearNotice(dataDir);
    return { offlineFrom: null };
  } catch (error) {
    if (!(error instanceof HorizonError)) throw error;
    log(`Could not read Horizon: ${error.message}`);
    const info = restoreSnapshot(dataDir);
    log(`Using the offline snapshot from ${info.generatedAt}.`);
    return { offlineFrom: info.generatedAt };
  }
}
