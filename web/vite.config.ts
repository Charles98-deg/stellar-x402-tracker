import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { feedEntries, noticeEntry } from "../src/export/feed.js";

const DATA = fileURLToPath(new URL("../data/", import.meta.url));
const REGISTRY = fileURLToPath(new URL("../src/registry/facilitators.json", import.meta.url));

/** The public feed, as `data/v1/...` paths. Only these files are served or published. */
function feed() {
  const entries = feedEntries(DATA, readFileSync(REGISTRY, "utf8"));
  const notice = noticeEntry(DATA);
  return notice ? [...entries, notice] : entries;
}

/** Serves the feed at ./data/v1/ in development, and writes it into the built site. */
function trackerData(): Plugin {
  return {
    name: "tracker-data",
    configureServer(server) {
      server.middlewares.use("/data/v1", (request, response, next) => {
        const path = (request.url ?? "").split("?")[0]!.slice(1);
        let found;
        try {
          found = feed().find((entry) => entry.path === path);
        } catch (error) {
          console.error(`data/v1 feed: ${error instanceof Error ? error.message : String(error)}`);
          found = undefined;
        }
        if (!found) return next();
        response.setHeader("Content-Type", "application/json");
        response.end(found.content);
      });
    },
    writeBundle(output) {
      for (const entry of feed()) {
        const target = `${output.dir}/data/v1/${entry.path}`;
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, entry.content);
      }
    },
  };
}

export default defineConfig({ plugins: [trackerData()] });
