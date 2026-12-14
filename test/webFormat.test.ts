import { describe, expect, it } from "vitest";
import { fillDays, share, shortAddress, usdc, when } from "../web/format.js";

describe("website formatting", () => {
  it.each([
    ["0", "0.00"],
    ["1", "0.0000001"],
    ["100000", "0.01"],
    ["1831732", "0.1831732"],
    ["10000000", "1.00"],
    ["90071992547409930000001", "9,007,199,254,740,993.0000001"],
  ])("writes %s stroops as %s USDC", (stroops, text) => {
    expect(usdc(stroops)).toBe(text);
  });

  it("never rounds a part up to all or down to nothing", () => {
    expect(share(1, 1000)).toBe("under 1%");
    expect(share(999, 1000)).toBe("over 99%");
    expect(share(177, 197)).toBe("90%");
    expect(share(0, 0)).toBe("0%");
  });

  it("shortens addresses and writes times in UTC", () => {
    expect(shortAddress("GA5SXMFJTUPTZRIEKM6XZLCYOZRMUEE6KGAHL3GXDBG64DYOUIWYIF3M")).toBe(
      "GA5S…IF3M",
    );
    expect(when("2026-12-14T10:30:53Z")).toBe("14 Dec 2026, 10:30 UTC");
  });

  it("fills quiet days and keeps only the newest ones", () => {
    const row = (day: string, raw: number, organic: number) => ({
      day,
      raw: { count: raw },
      organic: { count: organic },
    });
    const rows = [row("2026-12-01", 5, 1), row("2026-12-04", 2, 2)];
    expect(fillDays(rows, 3)).toEqual([
      { day: "2026-12-02", organic: 0, self: 0 },
      { day: "2026-12-03", organic: 0, self: 0 },
      { day: "2026-12-04", organic: 2, self: 0 },
    ]);
    expect(fillDays(rows, 2, "2026-12-06")).toEqual([
      { day: "2026-12-05", organic: 0, self: 0 },
      { day: "2026-12-06", organic: 0, self: 0 },
    ]);
    expect(fillDays([], 3)).toEqual([]);
  });
});
