import type { HorizonTransaction } from "./types.js";

const TIMEOUT_MS = 15_000;
const MAX_TRIES = 5;
const MIN_GAP_MS = 200; // at most 5 requests a second
const MAX_RETRY_AFTER_MS = 60_000;

export class HorizonError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "HorizonError";
  }
}

export type ClientOptions = {
  baseUrl: string;
  fetch?: (url: string, init: { signal: AbortSignal }) => Promise<Response>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

export type HorizonClient = {
  getJson(pathOrUrl: string): Promise<unknown>;
  /** An account's transactions, newest first, one page at a time. */
  transactions(account: string): AsyncGenerator<HorizonTransaction[], void, undefined>;
};

type Page = {
  _embedded?: { records?: unknown };
  _links?: { next?: { href?: string } };
};

const retryable = (status: number) => status === 429 || (status >= 500 && status <= 504);

export function createHorizonClient(options: ClientOptions): HorizonClient {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const {
    fetch: fetcher = (url, init) => fetch(url, init),
    sleep = (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    now = () => Date.now(),
  } = options;
  let nextSlot = 0;

  async function pace(): Promise<void> {
    const time = now();
    const slot = Math.max(time, nextSlot);
    nextSlot = slot + MIN_GAP_MS;
    if (slot > time) await sleep(slot - time);
  }

  function retryAfterMs(response: Response): number | undefined {
    const header = response.headers.get("retry-after");
    if (header === null) return undefined;
    const ms = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - now();
    return Number.isFinite(ms) && ms >= 0 ? Math.min(ms, MAX_RETRY_AFTER_MS) : undefined;
  }

  async function getJson(pathOrUrl: string): Promise<unknown> {
    const url = pathOrUrl.startsWith("/") ? `${baseUrl}${pathOrUrl}` : pathOrUrl;
    for (let attempt = 1; ; attempt++) {
      await pace();
      let problem: string;
      let wait: number | undefined;
      let status: number | undefined;
      try {
        const response = await fetcher(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (response.ok) return await response.json();
        status = response.status;
        await response.body?.cancel();
        problem = `HTTP ${status}`;
        if (!retryable(status)) throw new HorizonError(`${problem} for ${url}`, status);
        wait = retryAfterMs(response);
      } catch (error) {
        if (error instanceof HorizonError) throw error;
        problem = error instanceof Error ? error.message : String(error);
      }
      if (attempt === MAX_TRIES) {
        throw new HorizonError(`gave up after ${MAX_TRIES} tries: ${problem} for ${url}`, status);
      }
      await sleep(wait ?? 1000 * 2 ** (attempt - 1));
    }
  }

  // A next link is only followed on the server we were told to use.
  function onOurServer(href: string): string {
    const link = new URL(href, `${baseUrl}/`);
    return link.origin === new URL(baseUrl).origin
      ? link.href
      : `${baseUrl}${link.pathname}${link.search}`;
  }

  async function* transactions(account: string) {
    let url = `/accounts/${encodeURIComponent(account)}/transactions?order=desc&limit=200&include_failed=true`;
    for (;;) {
      const page = (await getJson(url)) as Page;
      const records = page?._embedded?.records;
      if (!Array.isArray(records)) throw new HorizonError(`unexpected page from ${url}`);
      if (records.length === 0) return;
      yield records as HorizonTransaction[];
      // Horizon always links a next page, and history ends with an empty one. Anything else
      // would cut history short without saying so.
      const next = page._links?.next?.href;
      if (!next) throw new HorizonError(`no next link on a page from ${url}`);
      const following = onOurServer(next);
      if (following === url || following === `${baseUrl}${url}`) {
        throw new HorizonError(`next link repeats ${url}`);
      }
      url = following;
    }
  }

  return { getJson, transactions };
}
