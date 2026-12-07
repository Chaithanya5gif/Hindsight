import { readFileSync } from "node:fs";
import { runAudit } from "../src/engine/audit";
import { fromRaw, synthetic } from "../src/engine/data";
import { STRATEGIES } from "../src/engine/strategies";

const sym = process.argv[2] ?? "SPY";
const strat = process.argv[3] ?? "sma";
const s = sym.startsWith("NOISE") ? synthetic({ seed: 1 }) : sym.startsWith("EDGE") ? synthetic({ seed: 1, trend: 1.5 }) : fromRaw(JSON.parse(readFileSync(`public/data/${sym}.json`, "utf8")));
const ids = strat === "all" ? STRATEGIES.map((x) => x.id) : [strat];
for (const id of ids) {
  const r = runAudit(s, { strategyId: id });
  const f = (x: number) => (x * 100).toFixed(1) + "%";
  console.log(`\n== ${s.symbol} ${id} N=${r.meta.combos} ${r.timingsMs}ms  score ${r.score.total} ${r.score.grade}`);
  for (const st of r.stages) console.log(st.key.padEnd(12), "cagr", f(st.perf.cagr).padStart(7), "sharpe", st.perf.sharpe.toFixed(2), "dd", f(st.perf.maxDrawdown));
  console.log("dsr", r.dsr.prob.toFixed(2), "sr*", r.dsr.sharpe.toFixed(2), "sr0", r.dsr.sr0.toFixed(2), "| pbo", r.pbo.pbo.toFixed(2), "| monkey pct", r.monkey.percentile.toFixed(2), "| plateau", r.stability.plateau.toFixed(2), "drift", r.stability.drift.toFixed(2));
  console.log("picks naive", r.picks.naive.label, "hindsight", r.picks.hindsight.label);
  console.log("vault: naive", r.vault.naive.sharpe.toFixed(2), "hindsight", r.vault.hindsight.sharpe.toFixed(2), "bh", r.vault.buyHold.sharpe.toFixed(2), "| promised", r.vault.promised.sharpe.toFixed(2), "forecast", r.vault.forecast.sharpe.toFixed(2));
  console.log(r.score.parts.map((p) => `${p.key}:${p.points.toFixed(1)}`).join(" "));
}
