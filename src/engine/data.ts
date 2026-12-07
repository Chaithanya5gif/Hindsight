import { gaussian, mulberry32 } from "./prng";
import type { RawSeries, Series } from "./types";

export function fromRaw(raw: RawSeries): Series {
  return {
    symbol: raw.symbol,
    name: raw.name,
    periodsPerYear: raw.periodsPerYear,
    t: Int32Array.from(raw.t),
    o: Float64Array.from(raw.o),
    h: Float64Array.from(raw.h),
    l: Float64Array.from(raw.l),
    c: Float64Array.from(raw.c),
  };
}

/**
 * Parse a CSV of daily bars. Needs a date column and a close column; open/high/low are optional
 * (missing ones fall back to the close). Accepts common header names from Yahoo, TradingView,
 * Binance and broker exports.
 */
export function parseCsv(text: string, name = "Uploaded data"): Series {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 3) throw new Error("The file has fewer than 3 rows.");
  const sep = lines[0].includes(";") && !lines[0].includes(",") ? ";" : lines[0].includes("\t") ? "\t" : ",";
  const header = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, "").toLowerCase());
  const find = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const iDate = find("date", "time", "datetime", "timestamp", "open time", "day");
  const iClose = find("adj close", "adj_close", "adjclose", "close", "price", "last");
  const iOpen = find("open");
  const iHigh = find("high");
  const iLow = find("low");
  if (iDate < 0 || iClose < 0) throw new Error("Need a 'date' column and a 'close' column in the header row.");
  const rows: [number, number, number, number, number][] = [];
  for (let k = 1; k < lines.length; k++) {
    const cells = lines[k].split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
    const day = parseDay(cells[iDate]);
    const c = parseFloat(cells[iClose]);
    if (!Number.isFinite(day) || !(c > 0)) continue;
    let o = iOpen >= 0 ? parseFloat(cells[iOpen]) : c;
    let h = iHigh >= 0 ? parseFloat(cells[iHigh]) : c;
    let l = iLow >= 0 ? parseFloat(cells[iLow]) : c;
    if (!(o > 0)) o = c;
    if (!(h > 0)) h = Math.max(o, c);
    if (!(l > 0)) l = Math.min(o, c);
    // If an adjusted close was picked but raw OHLC exist, scale them onto the adjusted basis.
    rows.push([day, o, h, l, c]);
  }
  rows.sort((a, b) => a[0] - b[0]);
  const dedup = rows.filter((r, i) => i === 0 || r[0] !== rows[i - 1][0]);
  if (dedup.length < 300) throw new Error(`Only ${dedup.length} usable daily rows; Hindsight needs at least 300 (ideally 1,500+).`);
  const weekendShare = dedup.filter((r) => {
    const dow = (r[0] + 4) % 7; // 1970-01-01 was a Thursday
    return dow === 0 || dow === 6;
  }).length / dedup.length;
  return {
    symbol: name,
    name,
    periodsPerYear: weekendShare > 0.1 ? 365 : 252,
    t: Int32Array.from(dedup.map((r) => r[0])),
    o: Float64Array.from(dedup.map((r) => r[1])),
    h: Float64Array.from(dedup.map((r) => r[2])),
    l: Float64Array.from(dedup.map((r) => r[3])),
    c: Float64Array.from(dedup.map((r) => r[4])),
  };
}

function parseDay(s: string | undefined): number {
  if (!s) return NaN;
  if (/^\d{10,13}$/.test(s)) {
    const ms = s.length === 13 ? Number(s) : Number(s) * 1000;
    return Math.floor(ms / 86400000);
  }
  const m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  const m2 = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m2) {
    // Ambiguous D/M vs M/D: treat a first field > 12 as a day.
    const a = +m2[1], b = +m2[2];
    const [mo, d] = a > 12 ? [b, a] : [a, b];
    return Math.floor(Date.UTC(+m2[3], mo - 1, d) / 86400000);
  }
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? Math.floor(ms / 86400000) : NaN;
}

export interface SyntheticOptions {
  seed: number;
  bars?: number;
  /** Annual drift and volatility of the underlying random walk. */
  drift?: number;
  vol?: number;
  /**
   * Strength of a hidden, persistent trend (0 = pure random walk, no edge exists).
   * The trend follows a slow mean-reverting process, so trend-following rules have a genuine edge.
   */
  trend?: number;
  /** Strength of planted short-term mean reversion (0..1): today's move partly undoes yesterday's. */
  reversion?: number;
  name?: string;
}

/** Synthetic market: a random walk, optionally with a planted, genuinely exploitable trend. */
export function synthetic(opts: SyntheticOptions): Series {
  const { seed, bars = 5000, drift = 0.07, vol = 0.18, trend = 0, reversion = 0 } = opts;
  const rand = mulberry32(seed);
  const z = gaussian(rand);
  const ppy = 252;
  const dvol = vol / Math.sqrt(ppy);
  const ddrift = drift / ppy;
  // Hidden trend: Ornstein-Uhlenbeck with ~60-day persistence; its scale is `trend` × daily vol.
  const phi = Math.exp(-1 / 60);
  const trendScale = trend * dvol * Math.sqrt(1 - phi * phi);
  let hidden = 0;
  const t = new Int32Array(bars), o = new Float64Array(bars), h = new Float64Array(bars), l = new Float64Array(bars), c = new Float64Array(bars);
  let day = Math.floor(Date.UTC(2005, 0, 3) / 86400000);
  let prev = 100;
  let lastShock = 0;
  for (let i = 0; i < bars; i++) {
    while ((day + 4) % 7 === 0 || (day + 4) % 7 === 6) day++;
    hidden = phi * hidden + trendScale * z();
    const shock = dvol * z();
    const ret = ddrift - 0.5 * dvol * dvol + hidden + shock - reversion * lastShock;
    lastShock = shock;
    const gapShare = 0.3; // part of the day's move happens overnight
    const open = prev * Math.exp(gapShare * ret + 0.1 * dvol * z());
    const close = prev * Math.exp(ret);
    const span = Math.abs(z()) * dvol * 0.6;
    t[i] = day;
    o[i] = open;
    c[i] = close;
    h[i] = Math.max(open, close) * Math.exp(span);
    l[i] = Math.min(open, close) * Math.exp(-span);
    prev = close;
    day++;
  }
  return {
    symbol: opts.name ?? (trend > 0 ? `TREND-${seed}` : reversion > 0 ? `REVERT-${seed}` : `NOISE-${seed}`),
    name:
      opts.name ??
      (trend > 0
        ? "Synthetic market with a planted trend edge"
        : reversion > 0
          ? "Synthetic market with planted mean reversion"
          : "Pure random walk (no edge exists)"),
    periodsPerYear: ppy,
    t, o, h, l, c,
    synthetic: true,
  };
}
