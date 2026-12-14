// Saves real Horizon responses, byte for byte, for the tests. Run with: npm run fixtures
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { horizonUrl, type NetworkId } from "../src/config/networks.js";

const PUBNET_ANCHOR = "GA5SXMFJTUPTZRIEKM6XZLCYOZRMUEE6KGAHL3GXDBG64DYOUIWYIF3M";
const TESTNET_ANCHOR = "GC5OLUZ4WANPN6VT7YGTK2SRMZG762KOVKJXHWIO4K57UBASO2FMNRET";
const SINGLES = [
  "8d05f7e38ed616d215c19de99200a217f42b06d5f9fc00ba799fb083511ed4d6", // normal payment
  "5774d138e1939646abffa4ebbf355492dbf112285890b4faff53893e71728359", // self-payment
  "90deeecfc14b8c078b29a9256bc49a2b5d10813f783de9840ffbd82d5657cdcb", // dust spam, not a payment
];

const OUT = new URL("../test/fixtures/", import.meta.url);

const TESTNET_PAGE = "testnet-anchor-page.json";
const TESTNET_RESET = "2026-12-16T00:00:00Z";
const refreshTestnet = process.argv.includes("--testnet");

// Everything is downloaded before anything is written, so a failed run changes nothing.
const pending: { file: string; body: string; url: string }[] = [];

async function get(network: NetworkId, path: string, file: string): Promise<void> {
  const url = `${horizonUrl(network, {})}${path}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  pending.push({ file, body: await response.text(), url });
}

const page = (account: string, limit: number) =>
  `/accounts/${account}/transactions?order=desc&limit=${limit}&include_failed=true`;

await get("stellar:pubnet", page(PUBNET_ANCHOR, 200), "pubnet-anchor-page.json");
// The testnet page from before the reset cannot be fetched again, so keep it unless asked.
const testnetPath = new URL(TESTNET_PAGE, OUT);
if (refreshTestnet || !existsSync(testnetPath)) {
  await get("stellar:testnet", page(TESTNET_ANCHOR, 50), TESTNET_PAGE);
}
for (const hash of SINGLES) {
  await get("stellar:pubnet", `/transactions/${hash}`, `tx/${hash}.json`);
  await get("stellar:pubnet", `/transactions/${hash}/operations`, `tx/${hash}.operations.json`);
}

mkdirSync(new URL("tx/", OUT), { recursive: true });
for (const { file, body } of pending) {
  writeFileSync(new URL(file, OUT), body);
  console.log(`saved ${file}`);
}

const testnet = JSON.parse(readFileSync(testnetPath, "utf8")) as {
  _embedded: { records: { created_at: string }[] };
};
const newest = testnet._embedded.records[0]?.created_at ?? "unknown";
const testnetNote =
  newest < TESTNET_RESET
    ? "was fetched **before the Stellar testnet reset of 16 Dec 2026**. Its hashes cannot be\nchecked on an explorer after the reset. It is for unit tests only."
    : "was fetched after the Stellar testnet reset of 16 Dec 2026.";
const testnetUrl = `${horizonUrl("stellar:testnet", {})}${page(TESTNET_ANCHOR, 50)}`;
const sources = new Map(pending.map(({ file, url }) => [file, url]));
sources.set(TESTNET_PAGE, testnetUrl);

writeFileSync(
  new URL("README.md", OUT),
  `# Fixtures

Real responses from SDF's public Horizon servers, saved byte for byte by
\`scripts/fetch-fixtures.ts\` (\`npm run fixtures\`). Last run ${new Date().toISOString()}.

The payments in them are other people's, observed on the public ledger.

\`${TESTNET_PAGE}\` ${testnetNote}
Its newest transaction is dated ${newest}. \`npm run fixtures -- --testnet\` fetches it again.

| File | Source |
|---|---|
${[...sources].map(([file, url]) => `| \`${file}\` | ${url} |`).join("\n")}
`,
);
