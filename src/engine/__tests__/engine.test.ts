import { describe, expect, it } from "vitest";
import { runAudit, cscv } from "../audit";
import { perf, strategyReturns } from "../backtest";
import { parseCsv, synthetic } from "../data";
import { priorMax, priorMin, rsi, sma } from "../indicators";
import { gaussian, mulberry32 } from "../prng";
import { normCdf, normInv } from "../stats";
import { STRATEGIES, enumerateCombos } from "../strategies";
import type { Series } from "../types";

function clone(s: Series): Series {
  return { ...s, o: s.o.slice(), h: s.h.slice(), l: s.l.slice(), c: s.c.slice(), t: s.t.slice() };
}

/** Change everything after bar `cut` and return the modified copy. */
function rewriteFuture(s: Series, cut: number): Series {
  const x = clone(s);
  for (let i = cut + 1; i < x.c.length; i++) {
    x.o[i] *= 1.5;
    x.h[i] *= 1.7;
    x.l[i] *= 1.2;
    x.c[i] *= 1.6;
  }
  return x;
}

describe("no look-ahead", () => {
  const s = synthetic({ seed: 3, bars: 1500 });
  const cut = 900;
  const f = rewriteFuture(s, cut);

  it("indicators only use the past", () => {
    for (const [a, b] of [
      [sma(s.c, 20), sma(f.c, 20)],
      [rsi(s.c, 14), rsi(f.c, 14)],
      [priorMax(s.h, 30), priorMax(f.h, 30)],
      [priorMin(s.l, 30), priorMin(f.l, 30)],
    ]) {
      for (let i = 0; i <= cut; i++) expect(Number.isNaN(a[i]) ? NaN : a[i]).toEqual(Number.isNaN(b[i]) ? NaN : b[i]);
    }
  });

  it("every strategy's decisions only use the past", () => {
    for (const def of STRATEGIES) {
      for (const c of enumerateCombos(def).filter((_, k) => k % 7 === 0)) {
        const p1 = new Float32Array(s.c.length), p2 = new Float32Array(s.c.length);
        def.positions(s, c.a, c.b, p1);
        def.positions(f, c.a, c.b, p2);
        expect(Array.from(p1.slice(0, cut + 1))).toEqual(Array.from(p2.slice(0, cut + 1)));
      }
    }
  });

  it("honest execution never earns returns from a bar it has not reached", () => {
    const pos = new Float32Array(s.c.length).map((_, i) => (Math.sin(i / 10) > 0 ? 1 : 0));
    const r1 = new Float64Array(s.c.length), r2 = new Float64Array(s.c.length);
    strategyReturns(s, pos, { mode: "nextOpen", costBps: 10 }, r1);
    strategyReturns(f, pos, { mode: "nextOpen", costBps: 10 }, r2);
    expect(Array.from(r1.slice(0, cut + 1))).toEqual(Array.from(r2.slice(0, cut + 1)));
  });

  it("the unshifted-signal bug is detected as look-ahead", () => {
    // A 'strategy' that is long exactly on up days is perfect under the bug and ordinary when honest.
    const pos = new Float32Array(s.c.length).map((_, i) => (i > 0 && s.c[i] > s.c[i - 1] ? 1 : 0));
    const bug = new Float64Array(s.c.length), fair = new Float64Array(s.c.length);
    strategyReturns(s, pos, { mode: "lookahead", costBps: 0 }, bug);
    strategyReturns(s, pos, { mode: "nextOpen", costBps: 0 }, fair);
    const bugSR = perf(bug, 2, s.c.length, 252).sharpe;
    const fairSR = perf(fair, 2, s.c.length, 252).sharpe;
    expect(bugSR).toBeGreaterThan(5);
    expect(bugSR - fairSR).toBeGreaterThan(5);
  });
});

describe("statistics", () => {
  it("normal CDF and its inverse agree", () => {
    for (const p of [0.001, 0.025, 0.3, 0.5, 0.8, 0.975, 0.999]) expect(normCdf(normInv(p))).toBeCloseTo(p, 6);
  });

  it("PBO is about 0.5 when no combination has any skill", () => {
    // Average over several independent universes of 40 pure-noise strategies: the in-sample
    // winner should land in the bottom half out of sample about half the time.
    const pbos: number[] = [];
    for (let u = 0; u < 8; u++) {
      const z = gaussian(mulberry32(100 + u));
      const rets = Array.from({ length: 40 }, () => Float64Array.from({ length: 1500 }, () => 0.01 * z()));
      pbos.push(cscv(rets, 0, 1500, 10).pbo);
    }
    const avg = pbos.reduce((a, b) => a + b, 0) / pbos.length;
    expect(avg).toBeGreaterThan(0.35);
    expect(avg).toBeLessThan(0.65);
  });

  it("PBO is near 0 when one combination is genuinely better", () => {
    const n = 2000;
    const rets = Array.from({ length: 20 }, (_, k) => {
      const r = new Float64Array(n);
      for (let i = 0; i < n; i++) r[i] = Math.sin(i * (k + 1) * 78.233) * 0.01 + (k === 0 ? 0.004 : 0);
      return r;
    });
    expect(cscv(rets, 0, n, 10).pbo).toBeLessThan(0.05);
  });
});

describe("audit", () => {
  it("flags an edge planted in the data and fails pure noise", () => {
    const trend = runAudit(synthetic({ seed: 21, trend: 0.25 }), { strategyId: "sma", monkeySims: 200 });
    const noise = runAudit(synthetic({ seed: 21 }), { strategyId: "sma", monkeySims: 200 });
    expect(trend.score.total).toBeGreaterThan(70);
    expect(noise.score.total).toBeLessThan(50);
    expect(trend.score.total - noise.score.total).toBeGreaterThan(30);
  });

  it("the waterfall adds up and the naive stage is the most optimistic in-sample", () => {
    const r = runAudit(synthetic({ seed: 5 }), { strategyId: "donchian", monkeySims: 100 });
    const [a, , , d] = r.stages.map((x) => x.perf.cagr);
    expect(r.gap.lookahead + r.gap.costs + r.gap.selection).toBeCloseTo(a - d, 10);
    expect(r.gap.costs).toBeGreaterThanOrEqual(0);
  });

  it("more hidden trials make the deflated Sharpe stricter", () => {
    const s = synthetic({ seed: 8, trend: 0.15 });
    const few = runAudit(s, { strategyId: "momentum", monkeySims: 50 });
    const many = runAudit(s, { strategyId: "momentum", monkeySims: 50, extraTrials: 5000 });
    expect(many.dsr.sr0).toBeGreaterThan(few.dsr.sr0);
    expect(many.dsr.prob).toBeLessThanOrEqual(few.dsr.prob);
  });

  it("is deterministic", () => {
    const s = synthetic({ seed: 2 });
    const a = runAudit(s, { strategyId: "rsi", monkeySims: 100 });
    const b = runAudit(s, { strategyId: "rsi", monkeySims: 100 });
    expect(a.score).toEqual(b.score);
  });
});

describe("CSV import", () => {
  it("reads a Yahoo-style export", () => {
    const rows = ["Date,Open,High,Low,Close,Adj Close,Volume"];
    let p = 100;
    for (let d = 0; d < 400; d++) {
      const date = new Date(Date.UTC(2020, 0, 1) + d * 86400000).toISOString().slice(0, 10);
      p *= 1.001;
      rows.push(`${date},${p},${p * 1.01},${p * 0.99},${p},${p},1000`);
    }
    const s = parseCsv(rows.join("\n"), "TEST");
    expect(s.c.length).toBe(400);
    expect(s.periodsPerYear).toBe(365);
  });

  it("explains what is wrong with a bad file", () => {
    expect(() => parseCsv("a,b\n1,2\n3,4", "x")).toThrow(/date/);
  });
});
