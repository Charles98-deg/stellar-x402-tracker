// Pins down the @stellar/stellar-sdk 17 calls the decoder relies on (see docs/method.md).
import {
  Address,
  FeeBumpTransaction,
  Networks,
  scValToNative,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { fixture, type TxRecord } from "./helpers/fixtures.js";

const HASH = "8d05f7e38ed616d215c19de99200a217f42b06d5f9fc00ba799fb083511ed4d6";

describe("SDK 17 shape of a fee-bumped x402 settlement", () => {
  it("parses the envelope down to the transfer arguments", () => {
    const record = fixture<TxRecord>(`tx/${HASH}.json`);
    const parsed = TransactionBuilder.fromXdr(record.envelope_xdr, Networks.PUBLIC);
    if (!(parsed instanceof FeeBumpTransaction)) throw new Error("expected a fee bump");

    expect(parsed.feeSource).toBe(record.fee_account);
    const inner = parsed.innerTransaction;
    expect(inner.source).toBe(record.source_account);
    expect(inner.operations).toHaveLength(1);

    const op = inner.operations[0]!;
    expect(op.type).toBe("invokeHostFunction");
    if (op.type !== "invokeHostFunction") return;
    expect(op.func.type).toBe("hostFunctionTypeInvokeContract");
    if (op.func.type !== "hostFunctionTypeInvokeContract") return;

    const call = op.func.invokeContract;
    expect(Address.fromScAddress(call.contractAddress).toString()).toBe(
      "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    );
    expect(call.functionName.toString()).toBe("transfer");
    expect(call.args.map((a) => a.type)).toEqual(["scvAddress", "scvAddress", "scvI128"]);
    expect(Address.fromScVal(call.args[0]!).toString()).toBe(
      "GCEOU7BSH7RIVZXYQJUYBS76YCTNVB63XWZGT5ZNPWMJW6MUQKN2KX7C",
    );
    expect(Address.fromScVal(call.args[1]!).toString()).toBe(
      "GBIX2M7HNL2G2VYU5KZ446OSN55ZWHS3WBEUP4JTLS6R34VXIGTDOAFI",
    );
    expect(scValToNative(call.args[2]!)).toBe(20000n);
  });
});
