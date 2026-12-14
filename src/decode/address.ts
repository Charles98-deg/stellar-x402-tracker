import { StrKey } from "@stellar/stellar-sdk";

/** An address split into the account or contract it belongs to and its mux id, if any. */
export type AddressParts = { address: string; base: string; muxedId?: string };

/** Handles G (account), C (contract), M (muxed account) and W (muxed contract). */
export function splitAddress(address: string): AddressParts {
  const muxedAccount = StrKey.isValidMed25519PublicKey(address);
  if (!muxedAccount && !StrKey.isValidMuxedContract(address)) return { address, base: address };

  // Both muxed kinds are the 32-byte key or contract id followed by an 8-byte big-endian id.
  const raw = muxedAccount
    ? StrKey.decodeMed25519PublicKey(address)
    : StrKey.decodeMuxedContract(address);
  const key = Buffer.from(raw.subarray(0, 32));
  const base = muxedAccount ? StrKey.encodeEd25519PublicKey(key) : StrKey.encodeContract(key);
  const muxedId = Buffer.from(raw.subarray(32, 40)).readBigUInt64BE().toString();
  return { address, base, muxedId };
}
