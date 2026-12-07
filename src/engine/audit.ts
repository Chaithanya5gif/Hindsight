import { buyHoldReturns, equityCurve, perf, strategyReturns, type Perf } from "./backtest";
import { mulberry32, shuffleInPlace } from "./prng";
import { EULER_GAMMA, moments, normCdf, normInv } from "./stats";
import { enumerateCombos, getStrategy, warmup, type Combo } from "./strategies";
import type { Series } from "./types";

export interface AuditConfig {
  strategyId: string;
  /** One-way trading cost in basis points. */
  costBps: number;
  /** Share of the most recent history sealed away until the end (the Vault). */
  vaultFraction: number;
  /** Other strategy ideas the user tried before this one (they count as hidden trials). */
  extraTrials: number;
  wfSegments: number;
  wfFirstTest: number;
  monkeySims: number;
  seed: number;
  /** How the naive backtester fills orders: at the signal close (common default) or the unshifted pandas bug. */
  naiveMode: "sameClose" | "lookahead";
}

export const DEFAULT_CONFIG: AuditConfig = {
  strategyId: "sma",
  costBps: 10,
  vaultFraction: 0.2,
  extraTrials: 0,
  wfSegments: 10,
  wfFirstTest: 3,
  monkeySims: 1000,
  seed: 7,
  naiveMode: "sameClose",
};

export interface Pick {
  ia: number;
  ib: number;
  a: number;
  b: number;
  label: string;
}

export interface Stage {
  key: "naive" | "noLookahead" | "withCosts" | "walkForward";
  label: string;
  explain: string;
  perf: Perf;
}

export interface Curve {
  t: number[];
  v: number[];
}

export interface WfSegment {
  start: number;
  end: number;
  pick: Pick;
  trainSharpe: number;
  testSharpe: number;
}

export interface ScorePart {
  key: string;
  label: string;
  points: number;
  max: number;
  detail: string;
}

export interface AuditResult {
  meta: {
    symbol: string;
    name: string;
    synthetic: boolean;
    periodsPerYear: number;
    strategy: { id: string; name: string; family: string; description: string };
    paramLabels: [string, string];
    aValues: number[];
    bValues: number[];
    costBps: number;
    combos: number;
    trials: number;
    dates: { start: number; studyStart: number; measureStart: number; vaultStart: number; end: number };
  };
  picks: { naive: Pick; bestHonest: Pick; hindsight: Pick };
  stages: Stage[];
  gap: { lookahead: number; costs: number; selection: number; total: number; lookaheadSharpe: number; costsSharpe: number; selectionSharpe: number };
  curves: { naive: Curve; naiveHonest: Curve; walkForward: Curve; buyHold: Curve };
  /** Annualized Sharpe by [ia][ib]; null where the combination is invalid. */
  surfaces: { naive: (number | null)[][]; honest: (number | null)[][]; smooth: (number | null)[][] };
  walkForward: { segments: WfSegment[]; drift: number };
  dsr: { sharpe: number; sr0: number; randomTiming: number; prob: number; trials: number; sdTrials: number };
  pbo: { pbo: number; splits: number; logits: { x0: number; x1: number; count: number }[] };
  monkey: { sims: number; actualSharpe: number; percentile: number; median: number; p95: number; hist: { x0: number; x1: number; count: number }[] };
  stability: { plateau: number; drift: number };
  vault: {
    promised: Perf;
    forecast: Perf;
    naive: Perf;
    hindsight: Perf;
    buyHold: Perf;
    curves: { naive: Curve; hindsight: Curve; buyHold: Curve };
  };
  score: { total: number; grade: string; parts: ScorePart[]; headline: string; verdict: string; biggestLeak: string };
  timingsMs: number;
}

export type Progress = (fraction: number, message: string) => void;

export function runAudit(s: Series, cfgIn: Partial<AuditConfig> = {}, progress: Progress = () => {}): AuditResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const cfg = { ...DEFAULT_CONFIG, ...cfgIn };
  const def = getStrategy(cfg.strategyId);
  const combos = enumerateCombos(def);
  const N = combos.length;
  const T = s.c.length;
  const ppy = s.periodsPerYear;
  const w = warmup(def);
  const vaultStart = Math.floor(T * (1 - cfg.vaultFraction));
  if (vaultStart - w < 600) {
    throw new Error(`Not enough history: ${T} bars. Hindsight needs about ${Math.ceil((w + 600) / (1 - cfg.vaultFraction))} daily bars for this strategy.`);
  }
  const ann = Math.sqrt(ppy);
  const pickOf = (k: number): Pick => {
    const c = combos[k];
    return { ia: c.ia, ib: c.ib, a: c.a, b: c.b, label: def.format ? def.format(c.a, c.b) : `${c.a}/${c.b}` };
  };

  // 1. Every parameter combination: positions, naive returns, honest returns.
  progress(0.02, `Backtesting ${N} parameter combinations`);
  const pos: Float32Array[] = new Array(N);
  const naive: Float32Array[] = new Array(N);
  const honest: Float32Array[] = new Array(N);
  for (let k = 0; k < N; k++) {
    const p = new Float32Array(T);
    def.positions(s, combos[k].a, combos[k].b, p);
    for (let i = 0; i < w; i++) p[i] = 0;
    pos[k] = p;
    naive[k] = new Float32Array(T);
    strategyReturns(s, p, { mode: cfg.naiveMode, costBps: 0 }, naive[k]);
    honest[k] = new Float32Array(T);
    strategyReturns(s, p, { mode: "nextOpen", costBps: cfg.costBps }, honest[k]);
    if (k % 25 === 0) progress(0.02 + 0.3 * (k / N), `Backtesting ${N} parameter combinations`);
  }

  // Prefix sums of honest returns: O(1) Sharpe on any window.
  const P1: Float64Array[] = new Array(N);
  const P2: Float64Array[] = new Array(N);
  for (let k = 0; k < N; k++) {
    const a = new Float64Array(T + 1), b = new Float64Array(T + 1);
    const r = honest[k];
    for (let i = 0; i < T; i++) {
      a[i + 1] = a[i] + r[i];
      b[i + 1] = b[i] + r[i] * r[i];
    }
    P1[k] = a;
    P2[k] = b;
  }
  const srHonest = (k: number, from: number, to: number) => {
    const n = to - from;
    const m = (P1[k][to] - P1[k][from]) / n;
    const v = (P2[k][to] - P2[k][from]) / n - m * m;
    return v > 1e-14 ? m / Math.sqrt(v) : 0;
  };
  const srPlain = (r: ArrayLike<number>, from: number, to: number) => {
    let a = 0, b = 0;
    for (let i = from; i < to; i++) {
      a += r[i];
      b += r[i] * r[i];
    }
    const n = to - from;
    const m = a / n;
    const v = b / n - m * m;
    return v > 1e-14 ? m / Math.sqrt(v) : 0;
  };

  // 2. Surfaces over the study period (everything before the Vault).
  progress(0.34, "Mapping the parameter landscape");
  const naiveSR = new Float64Array(N);
  const honestSR = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    naiveSR[k] = srPlain(naive[k], w, vaultStart);
    honestSR[k] = srHonest(k, w, vaultStart);
  }
  const na = def.params[0].values.length, nb = def.params[1].values.length;
  const grid: number[][] = Array.from({ length: na }, () => new Array(nb).fill(-1));
  combos.forEach((c, k) => (grid[c.ia][c.ib] = k));
  const smoothSR = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const { ia, ib } = combos[k];
    let s0 = 0, n0 = 0;
    for (let da = -1; da <= 1; da++)
      for (let db = -1; db <= 1; db++) {
        const kk = grid[ia + da]?.[ib + db];
        if (kk !== undefined && kk >= 0) {
          s0 += honestSR[kk];
          n0++;
        }
      }
    smoothSR[k] = s0 / n0;
  }
  const argmax = (x: Float64Array) => {
    let best = 0;
    for (let k = 1; k < x.length; k++) if (x[k] > x[best]) best = k;
    return best;
  };
  const naiveK = argmax(naiveSR);
  const bestHonestK = argmax(honestSR);
  const hindsightK = argmax(smoothSR);
  const toSurface = (x: Float64Array): (number | null)[][] =>
    grid.map((row) => row.map((k) => (k >= 0 ? x[k] * ann : null)));

  // 3. Walk-forward: re-pick parameters using only the past, trade the next segment.
  progress(0.4, "Walking forward through time");
  const studyLen = vaultStart - w;
  const segLen = Math.floor(studyLen / cfg.wfSegments);
  const measureStart = w + cfg.wfFirstTest * segLen;
  const wfPos = new Float32Array(T);
  const segments: WfSegment[] = [];
  for (let sg = cfg.wfFirstTest; sg < cfg.wfSegments; sg++) {
    const a0 = w + sg * segLen;
    const b0 = sg === cfg.wfSegments - 1 ? vaultStart : a0 + segLen;
    let kBest = 0, srBest = -Infinity;
    for (let k = 0; k < N; k++) {
      const v = srHonest(k, w, a0);
      if (v > srBest) {
        srBest = v;
        kBest = k;
      }
    }
    // Decisions made from the close of bar a0-1 onward use the freshly chosen parameters.
    for (let i = a0 - 1; i < b0 - 1; i++) wfPos[i] = pos[kBest][i];
    segments.push({ start: s.t[a0], end: s.t[b0 - 1], pick: pickOf(kBest), trainSharpe: srBest * ann, testSharpe: 0 });
  }
  // Keep the last decision so the segment's final bar is held correctly.
  wfPos[vaultStart - 1] = wfPos[vaultStart - 2];
  const wfRet = new Float64Array(T);
  strategyReturns(s, wfPos, { mode: "nextOpen", costBps: cfg.costBps }, wfRet);
  for (let i = 0; i < measureStart; i++) wfRet[i] = 0;
  segments.forEach((seg, j) => {
    const a0 = w + (cfg.wfFirstTest + j) * segLen;
    const b0 = j === segments.length - 1 ? vaultStart : a0 + segLen;
    seg.testSharpe = srPlain(wfRet, a0, b0) * ann;
  });
  let drift = 0;
  for (let j = 1; j < segments.length; j++) {
    const p0 = segments[j - 1].pick, p1 = segments[j].pick;
    const da = (p1.ia - p0.ia) / Math.max(1, na - 1);
    const db = (p1.ib - p0.ib) / Math.max(1, nb - 1);
    drift += Math.sqrt((da * da + db * db) / 2);
  }
  drift = segments.length > 1 ? drift / (segments.length - 1) : 0;

  // 4. The waterfall: what the naive backtest claimed vs what was actually achievable.
  progress(0.48, "Measuring the hindsight gap");
  const noLookCost0 = new Float64Array(T);
  strategyReturns(s, pos[naiveK], { mode: "nextOpen", costBps: 0 }, noLookCost0);
  const bh = buyHoldReturns(s);
  const P = (r: ArrayLike<number>, from: number, to: number, p?: ArrayLike<number>) => perf(r, from, to, ppy, p);
  const stages: Stage[] = [
    {
      key: "naive",
      label: "What your backtester shows",
      explain: cfg.naiveMode === "lookahead" ? "Best of all combinations, earning the same bar's move that produced the signal (the unshifted-signal bug), with zero costs." : "Best of all combinations, filled at the same close that produced the signal, with zero costs.",
      perf: P(naive[naiveK], measureStart, vaultStart, pos[naiveK]),
    },
    {
      key: "noLookahead",
      label: "Filled when you could trade",
      explain:
        cfg.naiveMode === "lookahead"
          ? "Same parameters, but the position only earns returns after it is filled at the next open."
          : "Same parameters, but orders fill at the next open: a close-based signal only exists after the close has printed.",
      perf: P(noLookCost0, measureStart, vaultStart, pos[naiveK]),
    },
    {
      key: "withCosts",
      label: "With real trading costs",
      explain: `Adds ${cfg.costBps} bps per side for commission, spread and slippage.`,
      perf: P(honest[naiveK], measureStart, vaultStart, pos[naiveK]),
    },
    {
      key: "walkForward",
      label: "Without hindsight",
      explain: "Parameters re-chosen each period using only data available at the time, then traded on the unseen next period.",
      perf: P(wfRet, measureStart, vaultStart, wfPos),
    },
  ];
  const [A, B, C, D] = stages.map((x) => x.perf);
  const gap = {
    lookahead: A.cagr - B.cagr,
    costs: B.cagr - C.cagr,
    selection: C.cagr - D.cagr,
    total: A.cagr - D.cagr,
    lookaheadSharpe: A.sharpe - B.sharpe,
    costsSharpe: B.sharpe - C.sharpe,
    selectionSharpe: C.sharpe - D.sharpe,
  };
  const curves = {
    naive: equityCurve(naive[naiveK], s.t, measureStart, vaultStart),
    naiveHonest: equityCurve(honest[naiveK], s.t, measureStart, vaultStart),
    walkForward: equityCurve(wfRet, s.t, measureStart, vaultStart),
    buyHold: equityCurve(bh, s.t, measureStart, vaultStart),
  };

  // 5. Deflated Sharpe Ratio (Bailey & López de Prado, 2014).
  progress(0.52, "Deflating the Sharpe ratio for every trial");
  const trials = N + Math.max(0, cfg.extraTrials);
  let mu = 0;
  for (let k = 0; k < N; k++) mu += honestSR[k];
  mu /= N;
  let varSR = 0;
  for (let k = 0; k < N; k++) varSR += (honestSR[k] - mu) ** 2;
  varSR /= Math.max(1, N - 1);
  const sdTrials = Math.sqrt(varSR);
  // Null hypothesis: no timing skill. A long/flat trader with random timing and the same time in
  // the market still earns a share of the market's drift, so we deflate against that, not against 0.
  let exposureBest = 0;
  for (let i = w; i < vaultStart; i++) if (pos[bestHonestK][i] !== 0) exposureBest++;
  exposureBest /= vaultStart - w;
  const bhAll = buyHoldReturns(s);
  const randomTimingSR = Math.max(0, srPlain(bhAll, w, vaultStart) * Math.sqrt(exposureBest));
  const sr0 =
    randomTimingSR +
    (trials > 1 ? sdTrials * ((1 - EULER_GAMMA) * normInv(1 - 1 / trials) + EULER_GAMMA * normInv(1 - 1 / (trials * Math.E))) : 0);
  const mBest = moments(honest[bestHonestK], w, vaultStart);
  const srStar = honestSR[bestHonestK];
  const denom = Math.sqrt(Math.max(1e-9, 1 - mBest.skew * srStar + ((mBest.kurt - 1) / 4) * srStar * srStar));
  const dsrProb = normCdf(((srStar - sr0) * Math.sqrt(mBest.n - 1)) / denom);

  // 6. Probability of Backtest Overfitting via combinatorially symmetric cross-validation.
  progress(0.56, "Cross-validating 12,870 train/test splits");
  const pbo = cscv(honest, w, vaultStart, 16, (f) => progress(0.56 + 0.28 * f, "Cross-validating 12,870 train/test splits"));

  // 7. Monkey test: random timing with the same exposure and trade count.
  progress(0.85, `Racing ${cfg.monkeySims} random monkeys`);
  const monkey = monkeyTest(s, wfPos, measureStart, vaultStart, cfg.costBps, cfg.monkeySims, cfg.seed, ann, D.sharpe);

  // 8. Stability: is the best result a lonely spike or a broad plateau?
  const plateau = honestSR[bestHonestK] > 0 ? Math.max(0, Math.min(1, smoothSR[bestHonestK] / honestSR[bestHonestK])) : 0;

  // 9. The Vault: sealed recent data neither picker has seen.
  progress(0.95, "Opening the Vault");
  const vault = {
    promised: A,
    forecast: D,
    naive: P(honest[naiveK], vaultStart, T, pos[naiveK]),
    hindsight: P(honest[hindsightK], vaultStart, T, pos[hindsightK]),
    buyHold: P(bh, vaultStart, T),
    curves: {
      naive: equityCurve(honest[naiveK], s.t, vaultStart, T),
      hindsight: equityCurve(honest[hindsightK], s.t, vaultStart, T),
      buyHold: equityCurve(bh, s.t, vaultStart, T),
    },
  };

  // 10. Score.
  const retention = A.sharpe > 0 ? Math.max(0, Math.min(1, D.sharpe / A.sharpe)) : 0;
  const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
  const parts: ScorePart[] = [
    { key: "dsr", label: "Survives deflation", max: 35, points: 35 * dsrProb, detail: `${pct(dsrProb)} chance the best Sharpe is real after ${trials.toLocaleString()} trials` },
    { key: "pbo", label: "Not overfit", max: 15, points: 15 * (1 - pbo.pbo), detail: `${pct(pbo.pbo)} probability of backtest overfitting` },
    { key: "monkey", label: "Beats random timing", max: 30, points: 30 * clamp01((monkey.percentile - 0.5) / 0.45), detail: `Beats ${pct(monkey.percentile)} of ${cfg.monkeySims.toLocaleString("en-US")} random traders` },
    { key: "retention", label: "Edge survives reality", max: 15, points: 15 * retention, detail: `Keeps ${pct(retention)} of the Sharpe your backtester promised` },
    { key: "plateau", label: "Stable parameters", max: 5, points: 5 * plateau, detail: plateau > 0.8 ? "Best setting sits on a broad plateau" : "Best setting is a narrow spike" },
  ];
  const total = Math.round(parts.reduce((a, p) => a + p.points, 0));
  const grade = total >= 80 ? "A" : total >= 65 ? "B" : total >= 50 ? "C" : total >= 35 ? "D" : "F";
  const leaks: [string, number][] = [
    ["look-ahead fills (trading at prices you couldn't have traded)", gap.lookahead],
    ["trading costs", gap.costs],
    ["cherry-picking the best parameters", gap.selection],
  ];
  leaks.sort((a, b) => b[1] - a[1]);
  const biggestLeak = leaks[0][1] > 0 ? leaks[0][0] : "nothing in particular";
  const headline = `Promised ${signedPct(A.cagr)}/yr. Achievable: ${signedPct(D.cagr)}/yr.`;
  const verdict =
    grade === "A"
      ? "This edge holds up when you take hindsight away. It is rare. Size it carefully and keep watching it."
      : grade === "B"
        ? "There is probably something real here, but it is smaller than the backtest says."
        : grade === "C"
          ? "Mixed evidence. Some of this is edge, a lot of it is hindsight."
          : grade === "D"
            ? "Mostly hindsight. Expect live results far below the backtest."
            : "This backtest is lying to you. What looks like an edge is hindsight and luck.";

  progress(1, "Done");
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    meta: {
      symbol: s.symbol,
      name: s.name,
      synthetic: !!s.synthetic,
      periodsPerYear: ppy,
      strategy: { id: def.id, name: def.name, family: def.family, description: def.description },
      paramLabels: [def.params[0].label, def.params[1].label],
      aValues: def.params[0].values,
      bValues: def.params[1].values,
      costBps: cfg.costBps,
      combos: N,
      trials,
      dates: { start: s.t[0], studyStart: s.t[w], measureStart: s.t[measureStart], vaultStart: s.t[vaultStart], end: s.t[T - 1] },
    },
    picks: { naive: pickOf(naiveK), bestHonest: pickOf(bestHonestK), hindsight: pickOf(hindsightK) },
    stages,
    gap,
    curves,
    surfaces: { naive: toSurface(naiveSR), honest: toSurface(honestSR), smooth: toSurface(smoothSR) },
    walkForward: { segments, drift },
    dsr: { sharpe: srStar * ann, sr0: sr0 * ann, randomTiming: randomTimingSR * ann, prob: dsrProb, trials, sdTrials: sdTrials * ann },
    pbo,
    monkey,
    stability: { plateau, drift },
    vault,
    score: { total, grade, parts, headline, verdict, biggestLeak },
    timingsMs: Math.round(t1 - t0),
  };
}

/**
 * Combinatorially Symmetric Cross-Validation (Bailey, Borwein, López de Prado & Zhu, 2015).
 * Split the study period into S blocks; for every choice of S/2 blocks as "in-sample", pick the
 * best combination in-sample and see where it ranks out-of-sample. PBO is the share of splits
 * where the in-sample winner lands in the bottom half out-of-sample.
 */
export function cscv(
  rets: ArrayLike<number>[],
  from: number,
  to: number,
  S = 16,
  onProgress: (f: number) => void = () => {},
): { pbo: number; splits: number; logits: { x0: number; x1: number; count: number }[] } {
  const N = rets.length;
  if (N < 2) return { pbo: 0, splits: 0, logits: [] };
  const len = Math.floor((to - from) / S);
  const B1 = new Float64Array(N * S), B2 = new Float64Array(N * S);
  const cnt = new Float64Array(S);
  for (let b = 0; b < S; b++) {
    const a0 = from + b * len;
    const b0 = b === S - 1 ? to : a0 + len;
    cnt[b] = b0 - a0;
    for (let k = 0; k < N; k++) {
      let x = 0, y = 0;
      const r = rets[k];
      for (let i = a0; i < b0; i++) {
        x += r[i];
        y += r[i] * r[i];
      }
      B1[k * S + b] = x;
      B2[k * S + b] = y;
    }
  }
  const half = S / 2;
  const masks: number[] = [];
  for (let m = 0; m < 1 << S; m++) if (popcount(m) === half) masks.push(m);
  const logits: number[] = [];
  const oos = new Float64Array(N);
  let below = 0;
  for (let mi = 0; mi < masks.length; mi++) {
    const m = masks[mi];
    let nIS = 0, nOOS = 0;
    for (let b = 0; b < S; b++) (m >> b) & 1 ? (nIS += cnt[b]) : (nOOS += cnt[b]);
    let best = 0, bestSR = -Infinity;
    for (let k = 0; k < N; k++) {
      let x = 0, y = 0, xo = 0, yo = 0;
      const base = k * S;
      for (let b = 0; b < S; b++) {
        if ((m >> b) & 1) {
          x += B1[base + b];
          y += B2[base + b];
        } else {
          xo += B1[base + b];
          yo += B2[base + b];
        }
      }
      const mu = x / nIS, v = y / nIS - mu * mu;
      const sr = v > 1e-14 ? mu / Math.sqrt(v) : 0;
      if (sr > bestSR) {
        bestSR = sr;
        best = k;
      }
      const muo = xo / nOOS, vo = yo / nOOS - muo * muo;
      oos[k] = vo > 1e-14 ? muo / Math.sqrt(vo) : 0;
    }
    let rank = 0;
    const target = oos[best];
    for (let k = 0; k < N; k++) {
      if (oos[k] < target) rank += 1;
      else if (oos[k] === target && k !== best) rank += 0.5;
    }
    const omega = (rank + 1) / (N + 1);
    const lambda = Math.log(omega / (1 - omega));
    logits.push(lambda);
    if (lambda <= 0) below++;
    if (mi % 1000 === 0) onProgress(mi / masks.length);
  }
  return { pbo: below / masks.length, splits: masks.length, logits: histogram(logits, -4, 4, 24) };
}

function popcount(x: number): number {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
}

/**
 * Compare the strategy's out-of-sample timing against random traders that hold for exactly the same
 * stretches and stay out for exactly the same stretches, just in a shuffled order.
 */
export function monkeyTest(
  s: Series,
  decisions: Float32Array,
  from: number,
  to: number,
  costBps: number,
  sims: number,
  seed: number,
  ann: number,
  actualSharpe: number,
) {
  // Runs of identical decisions over the decision window [from-1, to-1).
  const inRuns: number[] = [], outRuns: number[] = [];
  let startVal = decisions[from - 1];
  let i = from - 1;
  while (i < to - 1) {
    let j = i;
    while (j < to - 1 && decisions[j] === decisions[i]) j++;
    (decisions[i] !== 0 ? inRuns : outRuns).push(j - i);
    i = j;
  }
  const rand = mulberry32(seed);
  const T = s.c.length;
  const p = new Float32Array(T);
  const r = new Float64Array(T);
  const results: number[] = [];
  for (let n = 0; n < sims; n++) {
    shuffleInPlace(inRuns, rand);
    shuffleInPlace(outRuns, rand);
    // Randomly start in or out so the monkey's first move is not fixed.
    let cur = inRuns.length && outRuns.length ? (rand() < 0.5 ? 1 : 0) : startVal !== 0 ? 1 : 0;
    let ii = 0, oi = 0, k = from - 1;
    p.fill(0, Math.max(0, from - 2), to);
    while (k < to - 1 && (ii < inRuns.length || oi < outRuns.length)) {
      const run = cur === 1 ? inRuns[ii++] : outRuns[oi++];
      if (run === undefined) {
        cur = 1 - cur;
        continue;
      }
      for (let q = 0; q < run && k < to - 1; q++) p[k++] = cur;
      cur = 1 - cur;
    }
    strategyReturnsRange(s, p, costBps, r, from, to);
    let a = 0, b = 0;
    for (let q = from; q < to; q++) {
      a += r[q];
      b += r[q] * r[q];
    }
    const nn = to - from, mu = a / nn, v = b / nn - mu * mu;
    results.push(v > 1e-14 ? (mu / Math.sqrt(v)) * ann : 0);
  }
  results.sort((x, y) => x - y);
  let beaten = 0;
  for (const x of results) if (x < actualSharpe) beaten++;
  const lo = Math.min(results[0], actualSharpe) - 0.1;
  const hi = Math.max(results[results.length - 1], actualSharpe) + 0.1;
  void T;
  return {
    sims,
    actualSharpe,
    percentile: beaten / sims,
    median: results[Math.floor(sims / 2)],
    p95: results[Math.floor(sims * 0.95)],
    hist: histogram(results, lo, hi, 30),
  };
}

function strategyReturnsRange(s: Series, pos: Float32Array, costBps: number, out: Float64Array, from: number, to: number) {
  const cost = costBps / 10000;
  for (let i = from; i < to; i++) {
    const held = pos[i - 2], now = pos[i - 1];
    out[i] = held * (s.o[i] / s.c[i - 1] - 1) + now * (s.c[i] / s.o[i] - 1) - cost * Math.abs(now - held);
  }
}

function histogram(x: number[], lo: number, hi: number, bins: number) {
  const out = Array.from({ length: bins }, (_, b) => ({ x0: lo + ((hi - lo) * b) / bins, x1: lo + ((hi - lo) * (b + 1)) / bins, count: 0 }));
  for (const v of x) {
    const b = Math.min(bins - 1, Math.max(0, Math.floor(((v - lo) / (hi - lo)) * bins)));
    out[b].count++;
  }
  return out;
}

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

function signedPct(x: number): string {
  const v = (x * 100).toFixed(1);
  return `${x >= 0 ? "+" : ""}${v}%`;
}

export type { Combo };
