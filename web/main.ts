import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "./style.css";
import { explorerAccountUrl, explorerTxUrl } from "../src/config/explorer.js";
import type { AccountRow, Summary } from "../src/metrics/aggregate.js";
import registry from "../src/registry/facilitators.json";
import { dailyChart } from "./chart.js";
import { el, table } from "./dom.js";
import { count, fillDays, share, shortAddress, usdc, when } from "./format.js";
import { load, type Coverage, type Network, type Page } from "./load.js";
import { lookupForm, networkParam, sellerPage, sellerUrl } from "./seller.js";
import { parseAddress } from "./strkey.js";

const CHART_DAYS = 90;
const FIRST_ROWS = 20;

const facilitatorName = (id: string) => registry.facilitators.find((f) => f.id === id)?.name ?? id;

/** Shows the address as paid, and links to the account or contract behind it. */
const account = (network: Network, address: string, base = address) =>
  el(
    "a",
    {
      href: explorerAccountUrl(network, base),
      class: "address",
      title: address,
    },
    shortAddress(address),
  );

function headline({ raw, self }: Summary, name: string): string {
  if (raw.count === 0) return `No x402 payments found on ${name} yet.`;
  const payments = `${count(raw.count)} x402 ${raw.count === 1 ? "payment" : "payments"} on ${name}.`;
  if (self.count === 0) return `${payments} None was an account paying itself.`;
  return `${payments} ${share(self.count, raw.count)} were an account paying itself.`;
}

function split(summary: Summary): HTMLElement[] {
  const { raw, organic, self } = summary;
  const part = (className: string, n: number) => {
    const span = el("span", { class: className });
    span.style.flexGrow = String(n);
    return span;
  };
  const key = (className: string, label: string) =>
    el("li", {}, el("span", { class: `key ${className}`, "aria-hidden": "true" }), label);
  return [
    el(
      "div",
      { class: "split", "aria-hidden": "true" },
      part("organic", organic.count),
      part("self", self.count),
    ),
    el(
      "ul",
      { class: "legend" },
      key("organic", `${count(organic.count)} organic, ${usdc(organic.volume)} USDC`),
      key("self", `${count(self.count)} self-payments, ${usdc(self.volume)} USDC`),
    ),
    table(
      "All payments compared with organic ones (self-payments removed)",
      [
        { head: "Measure", cell: (r) => r.label },
        { head: "All", cell: (r) => r.raw, className: "num" },
        { head: "Organic", cell: (r) => r.organic, className: "num" },
      ],
      [
        {
          label: "Payments",
          raw: count(raw.count),
          organic: count(organic.count),
        },
        { label: "USDC", raw: usdc(raw.volume), organic: usdc(organic.volume) },
        {
          label: "Paying accounts",
          raw: count(raw.payers),
          organic: count(organic.payers),
        },
        {
          label: "Paid accounts",
          raw: count(raw.sellers),
          organic: count(organic.sellers),
        },
        {
          label: "Busiest payer's share",
          raw: share(summary.topPayerShare.raw, 1),
          organic: share(summary.topPayerShare.organic, 1),
        },
      ],
    ),
  ];
}

/** A table of the first rows, with a button that shows the rest. */
function folded<T>(
  rows: T[],
  first: number,
  noun: string,
  build: (shown: T[]) => HTMLElement,
): HTMLElement[] {
  const short = build(rows.slice(0, first));
  if (rows.length <= first) return [short];
  const more = el(
    "button",
    { type: "button", class: "more" },
    `Show all ${count(rows.length)} ${noun}`,
  );
  more.addEventListener("click", () => {
    const all = build(rows);
    short.replaceWith(all);
    more.remove();
    all.focus();
  });
  return [short, more];
}

function sellers(network: Network, rows: AccountRow[]): HTMLElement[] {
  const build = (shown: AccountRow[]) =>
    table(
      "Accounts that were paid, most organic payments first",
      [
        {
          head: "Seller",
          cell: (r: AccountRow) =>
            el(
              "a",
              {
                href: sellerUrl(network, r.account),
                class: "address",
                title: r.account,
              },
              shortAddress(r.account),
            ),
        },
        {
          head: "Organic",
          cell: (r) => count(r.organicCount),
          className: "num",
        },
        { head: "All", cell: (r) => count(r.count), className: "num wide" },
        {
          head: "Organic USDC",
          cell: (r) => usdc(r.organicVolume),
          className: "num",
        },
        { head: "Last paid", cell: (r) => when(r.lastSeen) },
      ],
      shown,
    );
  return folded(rows, FIRST_ROWS, "sellers", build);
}

/** What the numbers on this page do and do not cover. */
function scope(network: Network, coverage: Coverage): string {
  const tracked = registry.facilitators.filter((f) => f.network === network);
  const from = [coverage.since?.slice(0, 10), tracked.map((f) => f.startDate).sort()[0]]
    .filter((d) => d !== undefined)
    .sort()
    .at(-1);
  const who = `${count(tracked.length)} tracked ${tracked.length === 1 ? "facilitator" : "facilitators"}`;
  return `Counts USDC payments sent by ${who}${from ? ` since ${from}` : ""}, not all of x402.`;
}

function coverageNote(coverage: Coverage, otherTokens: number): HTMLElement[] {
  const other = coverage.anchorTxSeen - coverage.payments - coverage.failed;
  const range =
    coverage.oldestSeen && coverage.newestSeen
      ? ` They date from ${when(coverage.oldestSeen)} to ${when(coverage.newestSeen)}.`
      : "";
  const tokens =
    otherTokens === 0
      ? ""
      : ` ${count(otherTokens)} of the payments were in other tokens and are not counted above.`;
  return [
    el(
      "p",
      { class: "note" },
      `Read ${count(coverage.anchorTxSeen)} transactions of facilitator accounts: ` +
        `${count(coverage.payments)} payments, ${count(coverage.failed)} failed and ` +
        `${count(other)} other.${tokens}${range}`,
    ),
  ];
}

function latestPayments(network: Network, rows: Page["summary"]["latest"]): HTMLElement[] {
  return folded(rows, 10, "of the newest payments", (shown) =>
    table(
      "The newest USDC payments, each linked to the ledger explorer",
      [
        {
          head: "Time",
          cell: (r: Page["summary"]["latest"][number]) =>
            el(
              "a",
              { href: explorerTxUrl(network, r.hash) },
              ...when(r.createdAt)
                .split(", ")
                .map((part) => el("span", { class: "nobreak" }, part)),
            ),
        },
        { head: "From", cell: (r) => account(network, r.payer, r.payerBase) },
        {
          head: "To",
          cell: (r) =>
            r.selfPayment
              ? el("span", { class: "tag" }, "itself")
              : account(network, r.payTo, r.payToBase),
        },
        { head: "USDC", cell: (r) => usdc(r.amount), className: "num" },
        {
          head: "Facilitator",
          cell: (r) => facilitatorName(r.facilitatorId),
          className: "wide",
        },
      ],
      shown,
    ),
  );
}

/** Every registered facilitator of the network, with zeros for those that have nothing yet. */
function facilitatorRows(network: Network, summary: Summary): Summary["byFacilitator"] {
  const none = { count: 0, volume: "0", payers: 0, sellers: 0 };
  const seen = new Set(summary.byFacilitator.map((r) => r.facilitatorId));
  const quiet = registry.facilitators
    .filter((f) => f.network === network && !seen.has(f.id))
    .map((f) => ({ facilitatorId: f.id, raw: none, organic: none, failed: 0 }));
  return [...summary.byFacilitator, ...quiet];
}

const day = (iso: string) => iso.slice(0, 10);

function chart(summary: Page["summary"]): Element[] {
  if (summary.byDay.length === 0) return [el("p", { class: "note" }, "No days to show yet.")];
  const days = fillDays(summary.byDay, CHART_DAYS, day(summary.generatedAt));
  const busiest = days.reduce((a, b) => (b.organic + b.self > a.organic + a.self ? b : a));
  return [
    dailyChart(days),
    el("div", { class: "axis" }, el("span", {}, days[0]!.day), el("span", {}, days.at(-1)!.day)),
    el(
      "p",
      { class: "note" },
      `The last ${count(days.length)} days. Busiest: ${busiest.day}, with ` +
        `${count(busiest.organic + busiest.self)} payments.`,
    ),
  ];
}

function render(network: Network, { summary, coverage }: Page): Node[] {
  const name = network === "stellar:pubnet" ? "Stellar mainnet" : "Stellar testnet";
  return [
    el("h1", {}, headline(summary, name)),
    el(
      "p",
      { class: "note" },
      `${scope(network, coverage)} Data as of ${when(summary.generatedAt)}.`,
    ),
    ...coverage.warnings.map((w) => el("p", { class: "note" }, `Warning: ${w}`)),
    ...split(summary),
    el("h2", {}, "Payments per day"),
    ...chart(summary),
    el("h2", {}, "Facilitators"),
    table(
      "Services that submit x402 payments to the ledger",
      [
        {
          head: "Facilitator",
          cell: (r: Summary["byFacilitator"][number]) => facilitatorName(r.facilitatorId),
        },
        { head: "All", cell: (r) => count(r.raw.count), className: "num" },
        {
          head: "Organic",
          cell: (r) => count(r.organic.count),
          className: "num",
        },
        {
          head: "Organic USDC",
          cell: (r) => usdc(r.organic.volume),
          className: "num wide",
        },
        { head: "Failed", cell: (r) => count(r.failed), className: "num" },
      ],
      facilitatorRows(network, summary),
    ),
    el("h2", {}, "Sellers"),
    lookupForm(network),
    ...sellers(network, summary.sellers),
    el("h2", {}, "Latest payments"),
    ...latestPayments(network, summary.latest),
    el("h2", {}, "What was read"),
    ...coverageNote(coverage, summary.unknownTokenPayments),
  ];
}

async function start(): Promise<void> {
  const query = new URLSearchParams(location.search);
  const network: Network =
    query.get("network") === "testnet" ? "stellar:testnet" : "stellar:pubnet";
  const address = query.get("address");
  // Anything that is not a public address must not stay in the address bar or the history.
  if (address !== null && !parseAddress(address.trim())) {
    history.replaceState(null, "", `?network=${networkParam(network)}`);
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-network]")) {
    if (`stellar:${link.dataset["network"]}` === network) link.setAttribute("aria-current", "page");
  }
  const app = document.querySelector("#app")!;
  try {
    const page = await load(network);
    const nodes =
      address === null
        ? render(network, page)
        : [
            el("p", {}, el("a", { href: `?network=${networkParam(network)}` }, "← All sellers")),
            ...(await sellerPage(network, address, page.summary)),
          ];
    app.replaceChildren(...nodes);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    app.replaceChildren(el("h1", {}, "The data could not be loaded."), el("p", {}, reason));
  }
}

void start();
