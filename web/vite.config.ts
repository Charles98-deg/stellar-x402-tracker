import { cpSync, createReadStream, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const DATA = fileURLToPath(new URL("../data/", import.meta.url));
const FOLDERS = ["stellar-pubnet", "stellar-testnet"];
const FILES = ["summary.json", "coverage.json", "payments.json", "failed.json"];
// Only these files are ever served or published, whatever else lies in data/.
const PUBLISHED = new Set(FOLDERS.flatMap((folder) => FILES.map((file) => `${folder}/${file}`)));

/** Serves the indexer's output at ./data/ in development, and copies it into the built site. */
function trackerData(): Plugin {
  return {
    name: "tracker-data",
    configureServer(server) {
      server.middlewares.use("/data", (request, response, next) => {
        const file = (request.url ?? "").split("?")[0]!.slice(1);
        if (!PUBLISHED.has(file)) return next();
        const notFound = () => {
          response.statusCode = 404;
          response.end();
        };
        if (!existsSync(`${DATA}${file}`)) return notFound();
        response.setHeader("Content-Type", "application/json");
        createReadStream(`${DATA}${file}`).on("error", notFound).pipe(response);
      });
    },
    writeBundle(output) {
      for (const file of PUBLISHED) {
        if (!existsSync(`${DATA}${file}`)) {
          this.error(`data/${file} is missing. Run "npm run index" first.`);
        }
        cpSync(`${DATA}${file}`, `${output.dir}/data/${file}`);
      }
    },
  };
}

export default defineConfig({ plugins: [trackerData()] });
