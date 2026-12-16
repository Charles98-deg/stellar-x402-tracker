// Small hand-written checks for the public feed, so docs/feed.md can be tested against the code.
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => typeof v === "string";
const stroops = (v: unknown) => typeof v === "string" && /^(0|[1-9]\d*)$/.test(v);
const when = (v: unknown) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
const address = (v: unknown) =>
  typeof v === "string" && /^(?:[GC][A-Z2-7]{55}|[MW][A-Z2-7]{68})$/.test(v);
const count = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;

/** Returns what is wrong with `value`, or an empty list. */
function check(value: unknown, rules: Record<string, (v: unknown) => boolean>, name: string) {
  if (!isObj(value)) return [`${name} is not an object`];
  const problems = Object.entries(rules)
    .filter(([key, ok]) => !(key in value) || !ok(value[key]))
    .map(([key]) => `${name}.${key} is missing or has the wrong type`);
  const extra = Object.keys(value).filter((key) => !(key in rules));
  return [...problems, ...extra.map((key) => `${name}.${key} is not documented`)];
}

const amounts = (v: unknown) => check(v, { count, volume: stroops }, "amounts").length === 0;
const totals = (v: unknown) =>
  check(v, { count, volume: stroops, payers: count, sellers: count }, "totals").length === 0;
const account = (v: unknown) =>
  check(
    v,
    {
      account: address,
      count,
      volume: stroops,
      organicCount: count,
      organicVolume: stroops,
      firstSeen: when,
      lastSeen: when,
    },
    "account",
  ).length === 0;

export const PAYMENT_RULES: Record<string, (v: unknown) => boolean> = {
  hash: (v) => typeof v === "string" && /^[0-9a-f]{64}$/.test(v),
  network: (v) => v === "stellar:pubnet" || v === "stellar:testnet",
  ledger: count,
  createdAt: when,
  facilitatorId: str,
  protocol: (v) => v === "x402",
  scheme: (v) => v === "exact",
  token: (v) =>
    isObj(v) &&
    Object.keys(v).length === 3 &&
    address(v["contract"]) &&
    ((v["symbol"] === "USDC" && v["decimals"] === 7) ||
      (v["symbol"] === "UNKNOWN" && v["decimals"] === null)),
  payer: address,
  payTo: address,
  payerBase: address,
  payToBase: address,
  payerMuxedId: stroops,
  payToMuxedId: stroops,
  amount: stroops,
  feeCharged: stroops,
  feeAccount: address,
  innerSource: address,
  flags: (v) => isObj(v) && Object.keys(v).length === 1 && typeof v["selfPayment"] === "boolean",
};
const OPTIONAL = new Set(["payerMuxedId", "payToMuxedId"]);

export function validatePayment(value: unknown): string[] {
  if (!isObj(value)) return ["payment is not an object"];
  const rules = Object.fromEntries(
    Object.entries(PAYMENT_RULES).filter(([key]) => key in value || !OPTIONAL.has(key)),
  );
  return check(value, rules, "payment");
}

const LATEST_RULES: Record<string, (v: unknown) => boolean> = {
  hash: PAYMENT_RULES["hash"]!,
  createdAt: when,
  facilitatorId: str,
  payer: address,
  payTo: address,
  payerBase: address,
  payToBase: address,
  amount: stroops,
  selfPayment: (v) => typeof v === "boolean",
};

const head = { schemaVersion: (v: unknown) => v === 1, generatedAt: when, network: str };

export function validateSummary(value: unknown): string[] {
  const problems = check(
    value,
    {
      ...head,
      raw: totals,
      organic: totals,
      self: amounts,
      unknownTokenPayments: count,
      topPayerShare: (v) =>
        isObj(v) && typeof v["raw"] === "number" && typeof v["organic"] === "number",
      byDay: (v) =>
        Array.isArray(v) &&
        v.every((d) => isObj(d) && str(d["day"]) && amounts(d["raw"]) && amounts(d["organic"])),
      byFacilitator: (v) =>
        Array.isArray(v) &&
        v.every(
          (f) =>
            isObj(f) &&
            str(f["facilitatorId"]) &&
            totals(f["raw"]) &&
            totals(f["organic"]) &&
            count(f["failed"]),
        ),
      sellers: (v) => Array.isArray(v) && v.every(account),
      payers: (v) => Array.isArray(v) && v.every(account),
      latest: (v) =>
        Array.isArray(v) && v.every((p) => check(p, LATEST_RULES, "latest").length === 0),
    },
    "summary",
  );
  return problems;
}

export function validateIndex(value: unknown): string[] {
  return check(
    value,
    {
      schemaVersion: (v) => v === 1,
      generatedAt: when,
      networks: isObj,
      facilitators: str,
    },
    "index",
  );
}

export function validateCoverage(value: unknown): string[] {
  return check(
    value,
    {
      anchorTxSeen: count,
      payments: count,
      failed: count,
      other: (v) => isObj(v) && Object.values(v).every(count),
      pagesFetched: count,
      oldestSeen: (v) => v === null || when(v),
      newestSeen: (v) => v === null || when(v),
      startDate: str,
      since: (v) => v === null || when(v),
      warnings: (v) => Array.isArray(v) && v.every(str),
      ...head,
    },
    "coverage",
  );
}
