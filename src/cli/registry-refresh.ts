import {
  compareSigners,
  fetchSupported,
  formatReport,
  type Supported,
} from "../registry/refresh.js";
import { loadRegistry } from "../registry/schema.js";

// Prints what changed. Edits nothing: a person checks each address on Horizon, then edits the registry.
const registry = loadRegistry();
const supported = new Map<string, Supported>();
for (const f of registry.facilitators) supported.set(f.id, await fetchSupported(f.url, f.network));
const reports = compareSigners(registry, supported);
for (const line of formatReport(reports)) console.log(line);
if (reports.some((r) => r.added.length > 0 || r.notListed.length > 0)) {
  console.log("\nNothing was changed. Check each address on Horizon before editing the registry.");
}
