// Hand-built transactions for cases with no real example on the ledger.
import {
  Account,
  Address,
  nativeToScVal,
  Networks,
  Operation,
  TransactionBuilder,
  type xdr,
} from "@stellar/stellar-sdk";
import type { HorizonTransaction } from "../../src/horizon/types.js";

export const ANCHOR = "GA5SXMFJTUPTZRIEKM6XZLCYOZRMUEE6KGAHL3GXDBG64DYOUIWYIF3M";
export const PAYER = "GCEOU7BSH7RIVZXYQJUYBS76YCTNVB63XWZGT5ZNPWMJW6MUQKN2KX7C";
export const SELLER = "GBIX2M7HNL2G2VYU5KZ446OSN55ZWHS3WBEUP4JTLS6R34VXIGTDOAFI";
export const USDC = "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";

export const transferArgs = (from: string, to: string, amount: bigint): xdr.ScVal[] => [
  new Address(from).toScVal(),
  new Address(to).toScVal(),
  nativeToScVal(amount, { type: "i128" }),
];

export const call = (args: xdr.ScVal[], fn = "transfer", contract = USDC) =>
  Operation.invokeContractFunction({ contract, function: fn, args });

/** A record and its envelope. A different `feeSource` makes it a fee-bump transaction. */
export function record(
  operations: xdr.Operation[],
  over: Partial<HorizonTransaction> = {},
  { source = ANCHOR, feeSource = source }: { source?: string; feeSource?: string } = {},
): HorizonTransaction {
  const builder = new TransactionBuilder(new Account(source, "1"), {
    fee: "100",
    networkPassphrase: Networks.PUBLIC,
  });
  for (const operation of operations) builder.addOperation(operation);
  const inner = builder.setTimeout(0).build();
  const envelope =
    feeSource === source
      ? inner
      : TransactionBuilder.buildFeeBumpTransaction(feeSource, "200", inner, Networks.PUBLIC);
  return {
    hash: "synthetic",
    ledger: 1,
    created_at: "2026-12-14T00:00:00Z",
    successful: true,
    source_account: source,
    fee_account: feeSource,
    fee_charged: "100",
    envelope_xdr: envelope.toXdr(),
    ...over,
  };
}
