export const pct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;
export const spct = (x: number, digits = 1) => {
  const s = Math.abs(x * 100).toFixed(digits);
  const zero = Number(s) === 0;
  return `${zero ? "" : x > 0 ? "+" : "−"}${s}%`;
};

/** One tick per year (thinned to fit), as UTC dates. Avoids repeated year labels on short ranges. */
export function yearTicks(fromDay: number, toDay: number, maxTicks: number): Date[] {
  const y0 = new Date(fromDay * 86400000).getUTCFullYear() + 1;
  const y1 = new Date(toDay * 86400000).getUTCFullYear();
  const years: number[] = [];
  for (let y = y0; y <= y1; y++) years.push(y);
  const step = Math.max(1, Math.ceil(years.length / Math.max(1, maxTicks)));
  return years.filter((_, i) => i % step === 0).map((y) => new Date(Date.UTC(y, 0, 1)));
}
export const num = (x: number, digits = 2) => (x < 0 ? "−" : "") + Math.abs(x).toFixed(digits);
export const pts = (x: number, digits = 1) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x * 100).toFixed(digits)} pts`;
export const dayToDate = (d: number) => new Date(d * 86400000);
export const fmtDay = (d: number) => dayToDate(d).toISOString().slice(0, 10);
export const fmtMonth = (d: number) => dayToDate(d).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
export const fmtYear = (d: number) => String(dayToDate(d).getUTCFullYear());

export function gradeTone(grade: string): "good" | "mid" | "bad" {
  return grade === "A" || grade === "B" ? "good" : grade === "C" ? "mid" : "bad";
}
