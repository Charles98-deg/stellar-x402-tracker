/** The fields of a Horizon transaction record that the tracker reads. */
export type HorizonTransaction = {
  hash: string;
  ledger: number;
  created_at: string;
  successful: boolean;
  source_account: string;
  fee_account: string;
  fee_charged: string;
  envelope_xdr: string;
};
