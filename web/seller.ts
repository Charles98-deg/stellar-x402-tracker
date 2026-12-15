import { explorerAccountUrl, explorerTxUrl } from "../src/config/explorer.js";
import { el, table } from "./dom.js";
import { count, shortAddress, usdc, when } from "./format.js";
import { loadPayments, type Network, type Page, type PaymentRow } from "./load.js";
import { looksLikeSecret, parseAddress } from "./strkey.js";

const SHOWN = 20;
export const networkParam = (network: Network) => network.replace("stellar:", "");
export const sellerUrl = (network: Network, base: string) =>
  `?network=${networkParam(network)}&address=${encodeURIComponent(base)}`;

/** The box on the front page that sends a visitor to a seller's page. */
export function lookupForm(network: Network): HTMLElement {
  const problem = el("p", { class: "note", role: "alert" });
  const form = el(
    "form",
    { method: "get", class: "lookup" },
    el("input", { type: "hidden", name: "network", value: networkParam(network) }),
    el("label", { for: "address" }, "Look up a seller by address (G…, C…, M… or W…)"),
    el(
      "div",
      { class: "row" },
      el("input", {
        id: "address",
        name: "address",
        type: "text",
        autocomplete: "off",
        spellcheck: "false",
        required: "",
        maxlength: "100",
      }),
      el("button", { type: "submit", class: "more" }, "Look up"),
    ),
    problem,
  );
  // Check the text here, so that nothing but a valid public address ever leaves the page.
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = form.elements.namedItem("address") as HTMLInputElement;
    const text = input.value.trim();
    const parsed = parseAddress(text);
    if (parsed) {
      location.assign(sellerUrl(network, parsed.address));
      return;
    }
    input.value = "";
    problem.textContent = looksLikeSecret(text)
      ? "That looks like a secret key. It was not sent anywhere. Never type one into a website."
      : "That is not a valid Stellar address. Check for a missing or extra character.";
  });
  return form;
}

const notice = (title: string, text: string): Node[] => [
  el("h1", {}, title),
  el("p", { class: "note" }, text),
];

function payments(network: Network, rows: PaymentRow[]): HTMLElement {
  return table(
    "Payments to this seller, newest first",
    [
      {
        head: "Time",
        cell: (r: PaymentRow) =>
          el("a", { href: explorerTxUrl(network, r.hash) }, when(r.createdAt)),
      },
      {
        head: "From",
        cell: (r) =>
          r.flags.selfPayment
            ? el("span", { class: "tag" }, "itself")
            : el(
                "a",
                {
                  href: explorerAccountUrl(network, r.payerBase),
                  class: "address",
                  title: r.payer,
                },
                shortAddress(r.payer),
              ),
      },
      { head: "USDC", cell: (r) => usdc(r.amount), className: "num" },
    ],
    rows,
  );
}

/** The page for one seller. `input` is what the visitor typed; it is never shown back. */
export async function sellerPage(
  network: Network,
  input: string,
  summary: Page["summary"],
): Promise<Node[]> {
  if (looksLikeSecret(input)) {
    history.replaceState(null, "", `?network=${networkParam(network)}`);
    return notice(
      "That looks like a secret key.",
      "Never type a secret key into a website. If you shared it, treat it as lost and move your funds. Look up a public address instead: it starts with G, C, M or W.",
    );
  }
  const parsed = parseAddress(input.trim());
  if (!parsed) {
    return notice(
      "That is not a valid Stellar address.",
      "A public address is 56 letters and digits and starts with G (account), C (contract), M or W (muxed). Check for a missing or extra character.",
    );
  }
  const row = summary.sellers.find((s) => s.account === parsed.base);
  const link = el(
    "a",
    { href: explorerAccountUrl(network, parsed.base), class: "address" },
    shortAddress(parsed.base),
  );
  if (!row) {
    return [
      el("h1", {}, "No payments seen to this address."),
      el(
        "p",
        { class: "note" },
        "The tracker saw no USDC payments to ",
        link,
        " through its tracked facilitators. The address may still have been paid some other way.",
      ),
    ];
  }
  const all = (await loadPayments(network)).payments
    .filter((p) => p.payToBase === parsed.base && p.token.symbol === "USDC")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const self = row.count - row.organicCount;
  return [
    el("h1", {}, `${count(row.count)} ${row.count === 1 ? "payment" : "payments"} to this seller.`),
    el(
      "p",
      { class: "note" },
      link,
      parsed.kind === "M" || parsed.kind === "W"
        ? " is the account behind the address you gave; payments to any of its muxed addresses are counted together. "
        : ": ",
      `${count(row.organicCount)} organic, ${count(self)} from the seller to itself. ` +
        `First seen ${when(row.firstSeen)}, last ${when(row.lastSeen)}.`,
    ),
    table(
      "Totals for this seller",
      [
        { head: "Measure", cell: (r: [string, string, string]) => r[0] },
        { head: "All", cell: (r) => r[1], className: "num" },
        { head: "Organic", cell: (r) => r[2], className: "num" },
      ],
      [
        ["Payments", count(row.count), count(row.organicCount)],
        ["USDC", usdc(row.volume), usdc(row.organicVolume)],
      ],
    ),
    el("h2", {}, "Payments"),
    ...(all.length > SHOWN
      ? [
          payments(network, all.slice(0, SHOWN)),
          el("p", { class: "note" }, `The newest ${SHOWN} of ${count(all.length)}.`),
        ]
      : [payments(network, all)]),
  ];
}
