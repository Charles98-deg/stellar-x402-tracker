import { writeFileSync } from "node:fs";
import { x402scanDocument } from "../export/x402scan.js";
import { loadRegistry } from "../registry/schema.js";

writeFileSync(
  new URL("../../docs/x402scan-facilitator.md", import.meta.url),
  x402scanDocument(loadRegistry()),
);
console.log("wrote docs/x402scan-facilitator.md");
