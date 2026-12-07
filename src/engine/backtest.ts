import type { Series } from "./types";

export type ExecMode =
  /**
   * The classic pandas bug (no .shift()): the position decided at bar i's close also earns bar i's
   * return, so the strategy profits from the very move that produced its signal.
   */
  | "lookahead"
  /**
   * What most backtesters do by default: fill at the same close that produced the signal. You cannot
   * know a close-based signal until the close has printed, so this quietly assumes perfect timing.
   */
  | "sameClose"
  /** Honest: decided at bar i's close, filled at bar i+1's open. */
  | "nextOpen";

export interface ExecConfig {
  mode: ExecMode;
  /** One-way cost (commission + spread + slippage) in basis points of traded value. */
  costBps: number;
}

/**
 * Daily strategy returns for a position series. `out[i]` is the return earned on bar i.
 * Simple (arithmetic) returns; compounding happens in the metrics.
 */
export function strategyReturns(s: Series, pos: ArrayLike<number>, cfg: ExecConfig, out: Float64Array | Float32Array): void {
  const { c, o } = s;
  const cost = cfg.costBps / 10000;
  const T = c.length;
  out[0] = 0;
  if (cfg.mode === "lookahead") {
    for (let i = 1; i < T; i++) {
      out[i] = pos[i] * (c[i] / c[i - 1] - 1) - cost * Math.abs(pos[i] - pos[i - 1]);
    }
  } else if (cfg.mode === "sameClose") {
    for (let i = 1; i < T; i++) {
      const prev = i >= 2 ? pos[i - 2] : 0;
      out[i] = pos[i - 1] * (c[i] / c[i - 1] - 1) - cost * Math.abs(pos[i - 1] - prev);
    }
  } else {
    if (T > 1) out[1] = pos[0] * (c[1] / o[1] - 1) - cost * Math.abs(pos[0]);
    for (let i = 2; i < T; i++) {
      const held = pos[i - 2]; // held through the overnight gap
      const now = pos[i - 1]; // entered at this bar's open
      out[i] = held * (o[i] / c[i - 1] - 1) + now * (c[i] / o[i] - 1) - cost * Math.abs(now - held);
    }
  }
}

/** Buy-and-hold returns of the underlying (close to close). */
export function buyHoldReturns(s: Series): Float64Array {
  const out = new Float64Array(s.c.length);
  for (let i = 1; i < s.c.length; i++) out[i] = s.c[i] / s.c[i - 1] - 1;
  return out;
}

export interface Perf {
  totalReturn: number;
  cagr: number;
  sharpe: number;
  vol: number;
  maxDrawdown: number;
  exposure: number;
  trades: number;
  bars: number;
}

export function perf(ret: ArrayLike<number>, from: number, to: number, ppy: number, pos?: ArrayLike<number>): Perf {
  const n = Math.max(0, to - from);
  let logEq = 0, peak = 0, maxDD = 0, s = 0, s2 = 0;
  for (let i = from; i < to; i++) {
    const r = ret[i];
    logEq += Math.log(Math.max(1e-9, 1 + r));
    if (logEq > peak) peak = logEq;
    const dd = 1 - Math.exp(logEq - peak);
    if (dd > maxDD) maxDD = dd;
    s += r;
    s2 += r * r;
  }
  const mean = n ? s / n : 0;
  const sd = n ? Math.sqrt(Math.max(0, s2 / n - mean * mean)) : 0;
  let exposure = 0, trades = 0;
  if (pos) {
    for (let i = from; i < to; i++) {
      if (pos[i] !== 0) exposure++;
      if (i > 0 && pos[i] !== 0 && pos[i - 1] === 0) trades++;
    }
    exposure = n ? exposure / n : 0;
  }
  return {
    totalReturn: Math.exp(logEq) - 1,
    cagr: n ? Math.exp((logEq * ppy) / n) - 1 : 0,
    sharpe: sd > 1e-12 ? (mean / sd) * Math.sqrt(ppy) : 0,
    vol: sd * Math.sqrt(ppy),
    maxDrawdown: maxDD,
    exposure,
    trades,
    bars: n,
  };
}

/** Equity curve (starting at 1) over [from, to), downsampled to at most maxPoints. */
export function equityCurve(ret: ArrayLike<number>, t: Int32Array, from: number, to: number, maxPoints = 900): { t: number[]; v: number[] } {
  const step = Math.max(1, Math.ceil((to - from) / maxPoints));
  const tt: number[] = [], vv: number[] = [];
  let eq = 1;
  for (let i = from; i < to; i++) {
    eq *= 1 + ret[i];
    if ((i - from) % step === 0 || i === to - 1) {
      tt.push(t[i]);
      vv.push(eq);
    }
  }
  return { t: tt, v: vv };
}
