import { describe, expect, it } from "vitest";
import { fixture, type Page, type TxRecord } from "./helpers/fixtures.js";

describe("saved Horizon fixtures", () => {
  it.each([
    ["pubnet-anchor-page.json", 200],
    ["testnet-anchor-page.json", 50],
  ])("%s holds %i distinct transactions", (file, count) => {
    const { records } = fixture<Page>(file)._embedded;
    expect(records).toHaveLength(count);
    expect(new Set(records.map((r) => r.hash)).size).toBe(count);
  });

  it.each(["8d05f7e3", "5774d138", "90deeecf"])("holds transaction %s", (prefix) => {
    const hash = {
      "8d05f7e3": "8d05f7e38ed616d215c19de99200a217f42b06d5f9fc00ba799fb083511ed4d6",
      "5774d138": "5774d138e1939646abffa4ebbf355492dbf112285890b4faff53893e71728359",
      "90deeecf": "90deeecfc14b8c078b29a9256bc49a2b5d10813f783de9840ffbd82d5657cdcb",
    }[prefix]!;
    expect(fixture<TxRecord>(`tx/${hash}.json`).hash).toBe(hash);
    expect(
      fixture<{ _embedded: { records: unknown[] } }>(`tx/${hash}.operations.json`)._embedded.records
        .length,
    ).toBeGreaterThan(0);
  });
});
