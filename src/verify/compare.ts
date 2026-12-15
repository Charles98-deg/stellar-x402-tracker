import { splitAddress } from "../decode/address.js";
import type { Payment } from "../decode/decodeTransaction.js";
import { NETWORKS } from "../config/networks.js";

/** What Horizon itself reports as money moved by an operation. */
export type BalanceChange = {
  type?: string;
  asset_code?: string;
  asset_issuer?: string;
  from?: string;
  to?: string;
  to_muxed_id?: string;
  amount?: string;
};

export type Check = { field: string; ours: string; horizon: string; same: boolean };

/** Horizon writes amounts as decimal text with up to 7 places. No floats. */
export function toStroops(amount: string): string | undefined {
  const parts = /^(\d+)(?:\.(\d{1,7}))?$/.exec(amount);
  if (!parts) return undefined;
  return BigInt(`${parts[1]}${(parts[2] ?? "").padEnd(7, "0")}`).toString();
}

/** Pure: our decoded payment against Horizon's one balance change. */
export function compareWithHorizon(payment: Payment, changes: BalanceChange[]): Check[] {
  const [change] = changes;
  const check = (field: string, ours: string, horizon: string | undefined): Check => ({
    field,
    ours,
    horizon: horizon ?? "(none)",
    same: ours === horizon,
  });
  const base = (address: string | undefined) =>
    address === undefined ? undefined : splitAddress(address).base;
  const checks = [
    check("balance changes", "1", String(changes.length)),
    check("type", "transfer", change?.type),
    check("payer", payment.payerBase, base(change?.from)),
    check("payee", payment.payToBase, base(change?.to)),
    check("amount (stroops)", payment.amount, toStroops(change?.amount ?? "")),
  ];
  if (payment.payToMuxedId !== undefined || change?.to_muxed_id !== undefined) {
    checks.push(check("payee mux id", payment.payToMuxedId ?? "(none)", change?.to_muxed_id));
  }
  if (payment.token.symbol === "USDC") {
    const { usdcIssuer } = NETWORKS[payment.network];
    checks.push(
      check("asset", `USDC:${usdcIssuer}`, change && `${change.asset_code}:${change.asset_issuer}`),
    );
  }
  return checks;
}
