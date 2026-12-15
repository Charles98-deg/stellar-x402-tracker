// A small, dependency-free reader for Stellar addresses, so the website stays free of the SDK.
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const KINDS = { G: 6 << 3, C: 2 << 3, M: 12 << 3, W: 22 << 3 } as const;

export type Parsed = { address: string; base: string; kind: keyof typeof KINDS };

function crc16(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++)
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

function decode(text: string): Uint8Array | undefined {
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of text) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) return undefined;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >> bits) & 0xff);
      value &= (1 << bits) - 1;
    }
  }
  return value === 0 ? Uint8Array.from(bytes) : undefined; // leftover bits must be zero
}

function encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += ALPHABET[(value >> bits) & 31];
    }
    value &= (1 << bits) - 1;
  }
  return bits > 0 ? out + ALPHABET[(value << (5 - bits)) & 31] : out;
}

const withChecksum = (payload: Uint8Array): string => {
  const sum = crc16(payload);
  return encode(Uint8Array.from([...payload, sum & 0xff, sum >> 8]));
};

/** A valid G, C, M or W address, with the G or C account behind it. Anything else: undefined. */
export function parseAddress(text: string): Parsed | undefined {
  const kind = text[0] as keyof typeof KINDS | undefined;
  if (kind === undefined || !(kind in KINDS) || !/^[A-Z2-7]+$/.test(text)) return undefined;
  const bytes = decode(text);
  const body = kind === "G" || kind === "C" ? 32 : 40;
  if (bytes?.length !== 1 + body + 2 || bytes[0] !== KINDS[kind]) return undefined;
  if (encode(bytes) !== text) return undefined; // no extra or missing letters
  const payload = bytes.subarray(0, 1 + body);
  if (crc16(payload) !== (bytes[1 + body]! | (bytes[2 + body]! << 8))) return undefined;
  if (kind === "G" || kind === "C") return { address: text, base: text, kind };
  const key = Uint8Array.from([KINDS[kind === "M" ? "G" : "C"], ...bytes.subarray(1, 33)]);
  return { address: text, base: withChecksum(key), kind };
}

/** True for a secret seed (starts with S): such text must never be shown or kept. */
export const looksLikeSecret = (text: string): boolean => /^s[a-z0-9]{20,}$/i.test(text.trim());
