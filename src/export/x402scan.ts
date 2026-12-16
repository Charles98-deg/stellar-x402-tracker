import { NETWORKS } from "../config/networks.js";
import type { Registry } from "../registry/schema.js";

const q = (text: string) => JSON.stringify(text);
const oneLine = (text: string) => text.replace(/\s+/g, " ");

/** An x402scan `Facilitator` entry (packages/external/facilitators) for each mainnet facilitator. */
export function x402scanSnippet(registry: Registry): string {
  const usdc = NETWORKS["stellar:pubnet"].usdcContract;
  const entries = registry.facilitators
    .filter((f) => f.network === "stellar:pubnet")
    .map((f) => {
      const addresses = f.anchors
        .map(
          (a) => `        {
          address: ${q(a.account)}, // ${oneLine(a.role)} account; evidence: ${oneLine(a.evidence)}
          tokens: [{ address: ${q(usdc)}, decimals: 7, symbol: "USDC" }],
          dateOfFirstTransaction: new Date(${q(f.startDate)}),
        },`,
        )
        .join("\n");
      return `export const ${f.id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())}: Facilitator = {
  id: ${q(f.id)},
  metadata: {
    name: ${q(f.name)},
    image: "", // TODO: the operator's logo
    docsUrl: ${q(f.url)},
    color: "#000000", // TODO: the operator's colour
  },
  config: { url: ${q(f.url)} },
  addresses: {
    [Network.STELLAR]: [
${addresses}
    ],
  },
};`;
    });
  return entries.join("\n\n");
}

/** The whole page docs/x402scan-facilitator.md. Rewritten by `npm run export:x402scan`. */
export function x402scanDocument(registry: Registry): string {
  return `# x402scan facilitator entry for Stellar

x402scan lists facilitators in its \`facilitators\` package
(\`packages/external/facilitators/src/types.ts\`). When this page was written (15 Dec 2026) its
\`Network\` enum had \`BASE\`, \`POLYGON\` and \`SOLANA\` only. A Stellar entry would need at least one more
member, and whatever else the package keys by network. Check the current file before copying:

\`\`\`ts
export enum Network {
  // ...
  STELLAR = "stellar",
}
\`\`\`

Below is an entry in that shape for each facilitator this tracker follows on Stellar mainnet, made from
\`src/registry/facilitators.json\` by \`npm run export:x402scan\`. Each address was checked on Horizon on
the date in the registry, with the evidence link in the comment. Two things are placeholders for
the operator to fill in: \`image\` and \`color\`. The entry lists USDC only; the tracker also sees
transfers of other tokens through these facilitators, which it does not count.

\`dateOfFirstTransaction\` is the day this tracker starts counting that facilitator, which may be
earlier than its first payment. The first payment this tracker actually read is in the feed's
\`coverage.json\` (\`oldestSeen\`).

\`\`\`ts
${x402scanSnippet(registry)}
\`\`\`

The live numbers behind these entries are in the open feed: see [feed.md](feed.md).
`;
}
