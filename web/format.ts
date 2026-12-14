const STROOPS = 10_000_000n;

/** Exact USDC text from integer stroops: at least 2 decimals, at most 7. */
export function usdc(stroops: string): string {
  const value = BigInt(stroops);
  const whole = (value / STROOPS).toLocaleString("en-US");
  const fraction = (value % STROOPS)
    .toString()
    .padStart(7, "0")
    .replace(/0{1,5}$/, "");
  return `${whole}.${fraction}`;
}

export const count = (n: number): string => n.toLocaleString("en-US");

export const share = (part: number, whole: number): string => {
  if (whole === 0 || part === 0) return "0%";
  const percent = (100 * part) / whole;
  if (percent < 1) return "under 1%";
  if (percent > 99 && part < whole) return "over 99%";
  return `${Math.round(percent)}%`;
};

export const shortAddress = (address: string): string =>
  address.length > 12 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address;

/** "14 Dec 2026, 10:30 UTC" */
export function when(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${day}, ${date.toISOString().slice(11, 16)} UTC`;
}

export type Day = { day: string; organic: number; self: number };

/** Every calendar day up to `until`, so quiet days show as gaps. */
export function fillDays(
  rows: { day: string; raw: { count: number }; organic: { count: number } }[],
  limit: number,
  until?: string,
): Day[] {
  if (rows.length === 0) return [];
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const newest = rows.at(-1)!.day;
  const end = until !== undefined && until > newest ? until : newest;
  const last = Date.parse(`${end}T00:00:00Z`);
  const first = Math.max(Date.parse(`${rows[0]!.day}T00:00:00Z`), last - (limit - 1) * 86_400_000);
  const days: Day[] = [];
  for (let time = first; time <= last; time += 86_400_000) {
    const day = new Date(time).toISOString().slice(0, 10);
    const row = byDay.get(day);
    const organic = row?.organic.count ?? 0;
    days.push({ day, organic, self: (row?.raw.count ?? 0) - organic });
  }
  return days;
}
