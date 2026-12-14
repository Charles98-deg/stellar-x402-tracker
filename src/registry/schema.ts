import { readFileSync } from "node:fs";
import { StrKey } from "@stellar/stellar-sdk";
import { NETWORK_IDS, type NetworkId } from "../config/networks.js";

/** "signer" means the facilitator publishes the account without saying which part it plays. */
const ROLES = ["fee", "source", "signer"] as const;

export type Anchor = {
  account: string;
  role: (typeof ROLES)[number];
  evidence: string;
  verifiedOn: string;
};

export type Facilitator = {
  id: string;
  name: string;
  url: string;
  network: NetworkId;
  anchors: Anchor[];
  startDate: string;
  active: boolean;
};

export type Registry = { schemaVersion: 1; facilitators: Facilitator[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string" && value !== "";
const isHttps = (value: unknown): boolean =>
  isText(value) &&
  !/[\s"'<>]/.test(value) &&
  URL.canParse(value) &&
  !!new URL(value).hostname &&
  new URL(value).protocol === "https:";
const isDate = (value: unknown): boolean => {
  if (!isText(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
};

/** Checks untrusted registry data and throws one error listing every problem. */
export function parseRegistry(input: unknown): Registry {
  const problems: string[] = [];
  const need = (ok: boolean, where: string) => {
    if (!ok) problems.push(where);
  };

  if (!isRecord(input) || input["schemaVersion"] !== 1 || !Array.isArray(input["facilitators"])) {
    throw new Error("invalid registry: need schemaVersion 1 and a facilitators array");
  }

  if (input["facilitators"].length === 0) {
    throw new Error("invalid registry: the facilitators array is empty");
  }
  const today = new Date().toISOString().slice(0, 10);

  const ids = new Set<string>();
  const claimed = new Map<string, string>();
  (input["facilitators"] as unknown[]).forEach((f, i) => {
    if (!isRecord(f)) return problems.push(`facilitators[${i}] is not an object`);
    const at = isText(f["id"]) ? f["id"] : `facilitators[${i}]`;
    need(isText(f["id"]), `${at}: id`);
    need(isText(f["name"]), `${at}: name`);
    need(isHttps(f["url"]), `${at}: url`);
    need(NETWORK_IDS.includes(f["network"] as NetworkId), `${at}: network`);
    need(isDate(f["startDate"]), `${at}: startDate`);
    need(typeof f["active"] === "boolean", `${at}: active`);
    need(!ids.has(at), `${at}: duplicate id`);
    ids.add(at);

    const anchors = f["anchors"];
    if (!Array.isArray(anchors) || anchors.length === 0) return problems.push(`${at}: anchors`);
    (anchors as unknown[]).forEach((a, j) => {
      const here = `${at}.anchors[${j}]`;
      if (!isRecord(a)) return problems.push(`${here} is not an object`);
      const account = a["account"];
      const valid = isText(account) && StrKey.isValidEd25519PublicKey(account);
      need(valid, `${here}: account`);
      need(ROLES.includes(a["role"] as Anchor["role"]), `${here}: role`);
      need(isHttps(a["evidence"]), `${here}: evidence`);
      need(isDate(a["verifiedOn"]) && String(a["verifiedOn"]) <= today, `${here}: verifiedOn`);
      if (valid) {
        const key = `${String(f["network"])} ${account}`;
        need(!claimed.has(key), `${here}: account already claimed by ${claimed.get(key)}`);
        claimed.set(key, at);
      }
    });
  });

  if (problems.length > 0) throw new Error(`invalid registry: ${problems.join("; ")}`);
  return input as Registry;
}

export function loadRegistry(): Registry {
  const file = new URL("./facilitators.json", import.meta.url);
  return parseRegistry(JSON.parse(readFileSync(file, "utf8")));
}

/**
 * Anchor account → facilitator id for one network. Retired (inactive) facilitators are included:
 * every run rebuilds from the ledger, so leaving them out would erase their past payments.
 */
export function anchorsFor(registry: Registry, network: NetworkId): Map<string, string> {
  return new Map(
    registry.facilitators
      .filter((f) => f.network === network)
      .flatMap((f) => f.anchors.map((a) => [a.account, f.id] as const)),
  );
}
