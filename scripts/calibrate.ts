/**
 * Calibration: does Hindsight separate fake edges from real ones?
 *  1. Synthetic markets where the truth is known: pure random walks (no edge can exist) and
 *     random walks with a planted trend (trend-following has a real edge).
 *  2. Real assets: how far was each backtest's promise from what happened in the sealed Vault,
 *     compared with Hindsight's honest forecast?
 * Writes public/data/calibration.json for the app's Proof page.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { runAudit } from "../src/engine/audit";
import { fromRaw, synthetic } from "../src/engine/data";
import { STRATEGIES } from "../src/engine/strategies";

const seeds = Number(process.argv[2] ?? 12);
const trendStrength = Number(process.argv[3] ?? 0.25);
const reversionStrength = Number(process.argv[4] ?? 0.2);
const quick = { monkeySims: 300 };

type Row = { market: string; kind: string; strategy: string; score: number; grade: string; naiveSharpe: number; wfSharpe: number; dsr: number; pbo: number; monkey: number };
const synth: Row[] = [];
for (let seed = 1; seed <= seeds; seed++) {
  for (const kind of ["noise", "trend", "revert"] as const) {
    const s = synthetic({ seed: 1000 + seed, trend: kind === "trend" ? trendStrength : 0, reversion: kind === "revert" ? reversionStrength : 0 });
    for (const st of STRATEGIES) {
      const r = runAudit(s, { strategyId: st.id, ...quick });
      synth.push({ market: s.symbol, kind, strategy: st.id, score: r.score.total, grade: r.score.grade, naiveSharpe: r.stages[0].perf.sharpe, wfSharpe: r.stages[3].perf.sharpe, dsr: r.dsr.prob, pbo: r.pbo.pbo, monkey: r.monkey.percentile });
    }
  }
  process.stderr.write(`synthetic seed ${seed}/${seeds}\n`);
}

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
const summary = (rows: Row[]) => ({
  n: rows.length,
  avgScore: mean(rows.map((r) => r.score)),
  avgNaiveSharpe: mean(rows.map((r) => r.naiveSharpe)),
  avgWfSharpe: mean(rows.map((r) => r.wfSharpe)),
  grades: Object.fromEntries(["A", "B", "C", "D", "F"].map((g) => [g, rows.filter((r) => r.grade === g).length])),
  passRate: rows.filter((r) => r.score >= 50).length / Math.max(1, rows.length),
});
console.log("\nSYNTHETIC");
for (const kind of ["noise", "trend", "revert"]) {
  for (const fam of ["Trend following", "Mean reversion"]) {
    const ids = STRATEGIES.filter((s) => s.family === fam).map((s) => s.id);
    const rows = synth.filter((r) => r.kind === kind && ids.includes(r.strategy));
    const sm = summary(rows);
    console.log(kind.padEnd(6), fam.padEnd(16), `score ${sm.avgScore.toFixed(1)}`, `naiveSR ${sm.avgNaiveSharpe.toFixed(2)}`, `wfSR ${sm.avgWfSharpe.toFixed(2)}`, `pass ${(sm.passRate * 100).toFixed(0)}%`, JSON.stringify(sm.grades));
  }
}

const index = JSON.parse(readFileSync("public/data/index.json", "utf8")) as { file: string; symbol: string }[];
type Real = { symbol: string; strategy: string; promised: number; forecast: number; vaultNaive: number; vaultHindsight: number; vaultBuyHold: number; score: number; grade: string };
const real: Real[] = [];
for (const a of index) {
  const s = fromRaw(JSON.parse(readFileSync(`public/data/${a.file}`, "utf8")));
  for (const st of STRATEGIES) {
    try {
      const r = runAudit(s, { strategyId: st.id, ...quick });
      real.push({ symbol: a.symbol, strategy: st.id, promised: r.vault.promised.sharpe, forecast: r.vault.forecast.sharpe, vaultNaive: r.vault.naive.sharpe, vaultHindsight: r.vault.hindsight.sharpe, vaultBuyHold: r.vault.buyHold.sharpe, score: r.score.total, grade: r.score.grade });
    } catch (e) {
      process.stderr.write(`skip ${a.symbol} ${st.id}: ${(e as Error).message}\n`);
    }
  }
  process.stderr.write(`real ${a.symbol}\n`);
}
const mae = (x: number[]) => mean(x.map(Math.abs));
const realSummary = {
  n: real.length,
  promiseBias: mean(real.map((r) => r.promised - r.vaultNaive)),
  promiseMAE: mae(real.map((r) => r.promised - r.vaultNaive)),
  forecastBias: mean(real.map((r) => r.forecast - r.vaultNaive)),
  forecastMAE: mae(real.map((r) => r.forecast - r.vaultNaive)),
  hindsightBeatsNaive: real.filter((r) => r.vaultHindsight > r.vaultNaive).length / Math.max(1, real.length),
  avgVaultNaive: mean(real.map((r) => r.vaultNaive)),
  avgVaultHindsight: mean(real.map((r) => r.vaultHindsight)),
};
console.log("\nREAL ASSETS (Sharpe, vault = last 20%)");
console.log(JSON.stringify(realSummary, null, 1));

const bySynth = (kind: string, fam: string) => summary(synth.filter((r) => r.kind === kind && STRATEGIES.find((s) => s.id === r.strategy)!.family === fam));
writeFileSync(
  "public/data/calibration.json",
  JSON.stringify(
    {
      generated: new Date().toISOString().slice(0, 10),
      seeds,
      trendStrength,
      reversionStrength,
      synthetic: {
        noise: { all: summary(synth.filter((r) => r.kind === "noise")), trend: bySynth("noise", "Trend following"), meanReversion: bySynth("noise", "Mean reversion") },
        trend: { all: summary(synth.filter((r) => r.kind === "trend")), trend: bySynth("trend", "Trend following"), meanReversion: bySynth("trend", "Mean reversion") },
        revert: { all: summary(synth.filter((r) => r.kind === "revert")), trend: bySynth("revert", "Trend following"), meanReversion: bySynth("revert", "Mean reversion") },
        rows: synth,
      },
      real: { summary: realSummary, rows: real },
    },
    null,
    0,
  ),
);
