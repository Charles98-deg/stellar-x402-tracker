import type { FlaggedPayment } from "./flags.js";

/** Volumes are integer stroops of USDC, as strings. */
export type Amounts = { count: number; volume: string };
export type Totals = Amounts & { payers: number; sellers: number };

export type AccountRow = {
  account: string;
  count: number;
  volume: string;
  organicCount: number;
  organicVolume: string;
  firstSeen: string;
  lastSeen: string;
};

export type Summary = {
  raw: Totals;
  /** Raw minus self-payments. */
  organic: Totals;
  self: Amounts;
  /** Transfers of some other token. They are left out of every other number here. */
  unknownTokenPayments: number;
  /** Fraction of payments made by the busiest payer. */
  topPayerShare: { raw: number; organic: number };
  byDay: { day: string; raw: Amounts; organic: Amounts }[];
  byFacilitator: { facilitatorId: string; raw: Totals; organic: Totals; failed: number }[];
  sellers: AccountRow[];
  payers: AccountRow[];
};

const volumeOf = (payments: FlaggedPayment[]) =>
  payments.reduce((total, p) => total + BigInt(p.amount), 0n).toString();

const amounts = (payments: FlaggedPayment[]): Amounts => ({
  count: payments.length,
  volume: volumeOf(payments),
});

const totals = (payments: FlaggedPayment[]): Totals => ({
  ...amounts(payments),
  payers: new Set(payments.map((p) => p.payerBase)).size,
  sellers: new Set(payments.map((p) => p.payToBase)).size,
});

const organicOnly = (payments: FlaggedPayment[]) => payments.filter((p) => !p.flags.selfPayment);

function groupBy(payments: FlaggedPayment[], key: (p: FlaggedPayment) => string) {
  const groups = new Map<string, FlaggedPayment[]>();
  for (const payment of payments) {
    const id = key(payment);
    const group = groups.get(id);
    if (group) group.push(payment);
    else groups.set(id, [payment]);
  }
  return groups;
}

function accountRows(payments: FlaggedPayment[], key: (p: FlaggedPayment) => string): AccountRow[] {
  return [...groupBy(payments, key)]
    .map(([account, group]) => {
      const organic = organicOnly(group);
      const times = group.map((p) => p.createdAt).sort();
      return {
        account,
        ...amounts(group),
        organicCount: organic.length,
        organicVolume: volumeOf(organic),
        firstSeen: times[0]!,
        lastSeen: times.at(-1)!,
      };
    })
    .sort(
      (a, b) =>
        b.organicCount - a.organicCount || b.count - a.count || a.account.localeCompare(b.account),
    );
}

function topShare(payments: FlaggedPayment[]): number {
  if (payments.length === 0) return 0;
  const sizes = [...groupBy(payments, (p) => p.payerBase).values()].map((g) => g.length);
  return sizes.reduce((most, n) => Math.max(most, n), 0) / payments.length;
}

export function aggregate(all: FlaggedPayment[], failed: { facilitatorId: string }[]): Summary {
  const payments = all.filter((p) => p.token.symbol === "USDC");
  const organic = organicOnly(payments);
  const failures = (id: string) => failed.filter((f) => f.facilitatorId === id).length;
  const facilitators = groupBy(payments, (p) => p.facilitatorId);
  const ids = new Set([...facilitators.keys(), ...failed.map((f) => f.facilitatorId)]);

  return {
    raw: totals(payments),
    organic: totals(organic),
    self: amounts(payments.filter((p) => p.flags.selfPayment)),
    unknownTokenPayments: all.length - payments.length,
    topPayerShare: { raw: topShare(payments), organic: topShare(organic) },
    byDay: [...groupBy(payments, (p) => p.createdAt.slice(0, 10))]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, group]) => ({ day, raw: amounts(group), organic: amounts(organicOnly(group)) })),
    byFacilitator: [...ids].sort().map((facilitatorId) => {
      const group = facilitators.get(facilitatorId) ?? [];
      return {
        facilitatorId,
        raw: totals(group),
        organic: totals(organicOnly(group)),
        failed: failures(facilitatorId),
      };
    }),
    sellers: accountRows(payments, (p) => p.payToBase),
    payers: accountRows(payments, (p) => p.payerBase),
  };
}
