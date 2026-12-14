import {
  Address,
  FeeBumpTransaction,
  scValToNative,
  TransactionBuilder,
  type xdr,
} from "@stellar/stellar-sdk";
import { NETWORKS, type NetworkId } from "../config/networks.js";
import type { HorizonTransaction } from "../horizon/types.js";
import { splitAddress } from "./address.js";

export type Payment = {
  hash: string;
  network: NetworkId;
  ledger: number;
  createdAt: string;
  facilitatorId: string;
  protocol: "x402";
  scheme: "exact";
  /** `decimals` is null for any token but USDC: we have not read it from the token. */
  token:
    | { contract: string; symbol: "USDC"; decimals: 7 }
    | { contract: string; symbol: "UNKNOWN"; decimals: null };
  /** Address as it appears on chain (G, C, M or W). */
  payer: string;
  payTo: string;
  /** The G or C address behind `payer` and `payTo`. Totals are grouped by these. */
  payerBase: string;
  payToBase: string;
  payerMuxedId?: string;
  payToMuxedId?: string;
  /** Integer stroops. 1 USDC = 10,000,000. */
  amount: string;
  /** XLM stroops paid by the facilitator. */
  feeCharged: string;
  feeAccount: string;
  innerSource: string;
};

export type OtherReason =
  | "not_anchor"
  | "bad_xdr"
  | "multi_op"
  | "not_invoke"
  | "not_transfer"
  | "bad_args"
  | "zero_amount"
  | "record_mismatch"
  | "facilitator_funds";

export type Decoded =
  | { kind: "payment"; payment: Payment }
  | { kind: "failed_settlement"; payment: Payment }
  | { kind: "other"; reason: OtherReason };

export type DecodeContext = {
  network: NetworkId;
  /** Facilitator account → facilitator id, for this network. */
  anchors: ReadonlyMap<string, string>;
};

type Transfer = {
  contract: string;
  from: string;
  to: string;
  amount: bigint;
  /** Accounts that pay for or send the transaction, as written in the envelope. */
  feeSource: string;
  source: string;
  operationSource: string;
};

const other = (reason: OtherReason): Decoded => ({ kind: "other", reason });

function readTransfer(envelope: string, passphrase: string): Transfer | OtherReason {
  const parsed = TransactionBuilder.fromXdr(envelope, passphrase);
  const tx = parsed instanceof FeeBumpTransaction ? parsed.innerTransaction : parsed;
  const [op, ...rest] = tx.operations;
  if (rest.length > 0) return "multi_op";
  if (op?.type !== "invokeHostFunction") return "not_invoke";
  if (op.func.type !== "hostFunctionTypeInvokeContract") return "not_invoke";

  const call = op.func.invokeContract;
  if (call.functionName.toString() !== "transfer") return "not_transfer";
  const [from, to, amount, ...extra] = call.args;
  const isAddress = (v: xdr.ScVal | undefined): v is xdr.ScVal => v?.type === "scvAddress";
  if (!isAddress(from) || !isAddress(to) || amount?.type !== "scvI128" || extra.length > 0) {
    return "bad_args";
  }
  const sender = Address.fromScVal(from).toString();
  // The token contract allows a muxed destination only.
  if (splitAddress(sender).muxedId !== undefined) return "bad_args";
  const value = scValToNative(amount) as bigint;
  if (value < 0n) return "bad_args";
  if (value === 0n) return "zero_amount";

  return {
    contract: Address.fromScAddress(call.contractAddress).toString(),
    from: sender,
    to: Address.fromScVal(to).toString(),
    amount: value,
    feeSource: parsed instanceof FeeBumpTransaction ? parsed.feeSource : tx.source,
    source: tx.source,
    operationSource: op.source ?? tx.source,
  };
}

/** Pure: one Horizon record in, one verdict out. Never throws on bad data. */
export function decodeTransaction(record: HorizonTransaction, context: DecodeContext): Decoded {
  const { network, anchors } = context;
  if (typeof record !== "object" || record === null) return other("bad_xdr");
  const facilitatorId = anchors.get(record.fee_account) ?? anchors.get(record.source_account);
  if (facilitatorId === undefined) return other("not_anchor");

  let transfer: Transfer | OtherReason;
  try {
    transfer = readTransfer(record.envelope_xdr, NETWORKS[network].passphrase);
  } catch {
    return other("bad_xdr");
  }
  if (typeof transfer === "string") return other(transfer);

  const payer = splitAddress(transfer.from);
  const payTo = splitAddress(transfer.to);
  const base = (address: string) => splitAddress(address).base;
  // The facilitator test above used Horizon's fields; the envelope must say the same.
  if (
    base(transfer.feeSource) !== record.fee_account ||
    base(transfer.source) !== record.source_account
  ) {
    return other("record_mismatch");
  }
  // In an x402 settlement the payer only signs an authorisation. A facilitator (or whoever sends
  // the transaction) moving its own funds is not a payment to count.
  const senders = [transfer.feeSource, transfer.source, transfer.operationSource].map(base);
  if (anchors.has(payer.base) || senders.includes(payer.base)) return other("facilitator_funds");
  const isUsdc = transfer.contract === NETWORKS[network].usdcContract;
  const payment: Payment = {
    hash: record.hash,
    network,
    ledger: record.ledger,
    createdAt: record.created_at,
    facilitatorId,
    protocol: "x402",
    scheme: "exact",
    token: isUsdc
      ? { contract: transfer.contract, symbol: "USDC", decimals: 7 }
      : { contract: transfer.contract, symbol: "UNKNOWN", decimals: null },
    payer: payer.address,
    payTo: payTo.address,
    payerBase: payer.base,
    payToBase: payTo.base,
    ...(payer.muxedId !== undefined && { payerMuxedId: payer.muxedId }),
    ...(payTo.muxedId !== undefined && { payToMuxedId: payTo.muxedId }),
    amount: transfer.amount.toString(),
    feeCharged: String(record.fee_charged),
    feeAccount: record.fee_account,
    innerSource: transfer.source,
  };
  return { kind: record.successful === true ? "payment" : "failed_settlement", payment };
}
