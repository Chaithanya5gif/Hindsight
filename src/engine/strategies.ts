import { priorMax, priorMin, rollingStd, rsi, sma } from "./indicators";
import type { Series } from "./types";

export interface ParamDef {
  key: string;
  label: string;
  values: number[];
}

export interface StrategyDef {
  id: string;
  name: string;
  family: string;
  description: string;
  params: [ParamDef, ParamDef];
  valid?: (a: number, b: number) => boolean;
  /**
   * Target position decided at the CLOSE of bar i, using only data up to bar i.
   * 1 = long, 0 = flat. The execution model decides when that position is actually filled.
   */
  positions: (s: Series, a: number, b: number, out: Float32Array) => void;
  format?: (a: number, b: number) => string;
}

const range = (from: number, to: number, step: number) => {
  const out: number[] = [];
  for (let v = from; v <= to + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
};

export const STRATEGIES: StrategyDef[] = [
  {
    id: "sma",
    name: "Moving-average crossover",
    family: "Trend following",
    description: "Long when the fast moving average is above the slow one, flat otherwise.",
    params: [
      { key: "fast", label: "Fast MA (days)", values: range(5, 60, 5) },
      { key: "slow", label: "Slow MA (days)", values: range(20, 250, 10) },
    ],
    valid: (f, s) => f < s,
    positions: (s, fast, slow, out) => {
      const f = sma(s.c, fast), sl = sma(s.c, slow);
      for (let i = 0; i < out.length; i++) out[i] = f[i] > sl[i] ? 1 : 0;
    },
    format: (a, b) => `SMA ${a}/${b}`,
  },
  {
    id: "donchian",
    name: "Breakout (Donchian channel)",
    family: "Trend following",
    description: "Buy when price closes above its N-day high; sell when it closes below its M-day low.",
    params: [
      { key: "entry", label: "Entry high (days)", values: range(10, 120, 10) },
      { key: "exit", label: "Exit low (days)", values: range(5, 60, 5) },
    ],
    positions: (s, entry, exit, out) => {
      const hi = priorMax(s.h, entry), lo = priorMin(s.l, exit);
      let pos = 0;
      for (let i = 0; i < out.length; i++) {
        if (pos === 0 && s.c[i] > hi[i]) pos = 1;
        else if (pos === 1 && s.c[i] < lo[i]) pos = 0;
        out[i] = pos;
      }
    },
    format: (a, b) => `Breakout ${a}/${b}`,
  },
  {
    id: "momentum",
    name: "Time-series momentum",
    family: "Trend following",
    description: "Long while the return over the last N days is above a threshold.",
    params: [
      { key: "lookback", label: "Lookback (days)", values: range(10, 250, 10) },
      { key: "threshold", label: "Threshold (%)", values: range(0, 10, 1) },
    ],
    positions: (s, lb, thr, out) => {
      for (let i = 0; i < out.length; i++) out[i] = i >= lb && s.c[i] / s.c[i - lb] - 1 > thr / 100 ? 1 : 0;
    },
    format: (a, b) => `Momentum ${a}d > ${b}%`,
  },
  {
    id: "rsi",
    name: "RSI dip buying",
    family: "Mean reversion",
    description: "Buy when RSI drops below a level; sell when RSI recovers above 65.",
    params: [
      { key: "period", label: "RSI period (days)", values: range(2, 24, 2) },
      { key: "entry", label: "Buy below RSI", values: range(10, 45, 5) },
    ],
    positions: (s, period, entry, out) => {
      const r = rsi(s.c, period);
      let pos = 0;
      for (let i = 0; i < out.length; i++) {
        if (pos === 0 && r[i] < entry) pos = 1;
        else if (pos === 1 && r[i] > 65) pos = 0;
        out[i] = pos;
      }
    },
    format: (a, b) => `RSI(${a}) < ${b}`,
  },
  {
    id: "bollinger",
    name: "Bollinger band reversion",
    family: "Mean reversion",
    description: "Buy when price falls K standard deviations below its N-day average; sell back at the average.",
    params: [
      { key: "period", label: "Band period (days)", values: range(10, 60, 5) },
      { key: "k", label: "Band width (σ)", values: range(1, 3, 0.25) },
    ],
    positions: (s, period, k, out) => {
      const m = sma(s.c, period), sd = rollingStd(s.c, period);
      let pos = 0;
      for (let i = 0; i < out.length; i++) {
        if (pos === 0 && s.c[i] < m[i] - k * sd[i]) pos = 1;
        else if (pos === 1 && s.c[i] > m[i]) pos = 0;
        out[i] = pos;
      }
    },
    format: (a, b) => `Bollinger ${a}d ${b}σ`,
  },
];

export function getStrategy(id: string): StrategyDef {
  const s = STRATEGIES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown strategy ${id}`);
  return s;
}

export interface Combo {
  /** Index into params[0].values / params[1].values. */
  ia: number;
  ib: number;
  a: number;
  b: number;
}

export function enumerateCombos(def: StrategyDef): Combo[] {
  const out: Combo[] = [];
  def.params[0].values.forEach((a, ia) =>
    def.params[1].values.forEach((b, ib) => {
      if (!def.valid || def.valid(a, b)) out.push({ ia, ib, a, b });
    }),
  );
  return out;
}

/** Bars needed before every combination's indicators are defined. */
export function warmup(def: StrategyDef): number {
  const maxA = Math.max(...def.params[0].values);
  const maxB = Math.max(...def.params[1].values);
  return Math.ceil(Math.max(maxA, maxB, 30)) + 2;
}
