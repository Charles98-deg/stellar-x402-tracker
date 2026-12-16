import { takeSnapshot } from "../demo/snapshot.js";

try {
  const info = takeSnapshot("data");
  console.log(`saved data/snapshot/ from the run of ${info.generatedAt}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
