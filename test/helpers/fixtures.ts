import { readFileSync } from "node:fs";

/** The fields of a Horizon transaction record that the tests read. */
export type TxRecord = {
  hash: string;
  successful: boolean;
  fee_account: string;
  source_account: string;
  envelope_xdr: string;
  created_at: string;
  ledger: number;
  fee_charged: string;
};
export type Page = { _embedded: { records: TxRecord[] } };

export const fixture = <T>(name: string): T =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8")) as T;
