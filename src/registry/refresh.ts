import type { Registry } from "./schema.js";

/** What a facilitator's public /supported endpoint told us (or why we got nothing). */
export type Supported = { signers: string[] } | { unavailable: string };

export type FacilitatorReport = {
  id: string;
  network: string;
  unavailable?: string;
  /** Listed by the facilitator but not in our registry: a candidate to add (after checking). */
  added: string[];
  /** In our registry but no longer listed: may be a fee account, or a retired signer. */
  notListed: string[];
};

const STELLAR_ADDRESS = /^[GCMW][A-Z2-7]{55,68}$/;

/**
 * Reads one network's signers out of a /supported body. Returns undefined when the body has no
 * signer list for it, which is not the same as an empty list.
 */
export function stellarSigners(body: unknown, network: string): string[] | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const signers = (body as { signers?: unknown }).signers;
  if (typeof signers !== "object" || signers === null) return undefined;
  const lists = Object.entries(signers).flatMap(([key, list]) =>
    (key === "stellar:*" || key === network) && Array.isArray(list) ? [list as unknown[]] : [],
  );
  if (lists.length === 0) return undefined;
  // Only address-shaped strings get through, so a reply cannot write its own lines to the terminal.
  const found = lists
    .flat()
    .filter((s): s is string => typeof s === "string" && STELLAR_ADDRESS.test(s));
  return [...new Set(found)];
}

/** Pure: our registry against what each facilitator says, without changing anything. */
export function compareSigners(
  registry: Registry,
  supported: ReadonlyMap<string, Supported>,
): FacilitatorReport[] {
  return registry.facilitators.map((f) => {
    const answer = supported.get(f.id);
    const ours = new Set(f.anchors.map((a) => a.account));
    if (!answer || "unavailable" in answer) {
      const reason = answer && "unavailable" in answer ? answer.unavailable : "not asked";
      return { id: f.id, network: f.network, unavailable: reason, added: [], notListed: [] };
    }
    const theirs = new Set(answer.signers);
    return {
      id: f.id,
      network: f.network,
      added: [...theirs].filter((s) => !ours.has(s)),
      notListed: [...ours].filter((s) => !theirs.has(s)),
    };
  });
}

/** Asks one facilitator's public /supported endpoint. Never throws. */
export async function fetchSupported(
  baseUrl: string,
  network: string,
  fetcher: (url: string, init: RequestInit) => Promise<Response> = (url, init) => fetch(url, init),
): Promise<Supported> {
  const url = `${baseUrl.replace(/\/+$/, "")}/supported`;
  if (!url.startsWith("https://")) return { unavailable: "not an https address" };
  try {
    // A redirect could leave https, so none is followed.
    const response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(10_000) });
    if (!response.ok) {
      await response.body?.cancel();
      return {
        unavailable:
          response.status === 401 || response.status === 403
            ? `HTTP ${response.status}: the endpoint needs credentials, which this tool never uses`
            : `HTTP ${response.status}`,
      };
    }
    const signers = stellarSigners(await response.json(), network);
    return signers ? { signers } : { unavailable: "the reply had no Stellar signer list" };
  } catch (error) {
    return { unavailable: error instanceof Error ? error.message : String(error) };
  }
}

export function formatReport(reports: FacilitatorReport[]): string[] {
  const lines: string[] = [];
  for (const r of reports) {
    if (r.unavailable !== undefined) {
      lines.push(`${r.id} (${r.network}): could not check: ${r.unavailable}`);
    } else if (r.added.length === 0 && r.notListed.length === 0) {
      lines.push(`${r.id} (${r.network}): signers match the registry`);
    } else {
      lines.push(`${r.id} (${r.network}): CHANGED`);
      for (const a of r.added) lines.push(`  + listed now, not in the registry: ${a}`);
      for (const a of r.notListed) lines.push(`  - in the registry, not listed now: ${a}`);
    }
  }
  return lines;
}
