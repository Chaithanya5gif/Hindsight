import { useEffect, useState } from "react";
import { num, pct } from "../format";

interface Summary {
  n: number;
  avgScore: number;
  avgNaiveSharpe: number;
  avgWfSharpe: number;
  grades: Record<string, number>;
  passRate: number;
}

interface Calibration {
  generated: string;
  seeds: number;
  synthetic: {
    noise: { all: Summary };
    trend: { trend: Summary; meanReversion: Summary };
    revert: { trend: Summary; meanReversion: Summary };
  };
  real: {
    summary: {
      n: number;
      promiseBias: number;
      promiseMAE: number;
      forecastBias: number;
      forecastMAE: number;
      hindsightBeatsNaive: number;
      avgVaultNaive: number;
      avgVaultHindsight: number;
    };
  };
}

const GRADE_COLORS: Record<string, string> = { A: "#0f7b6c", B: "#3d9a8a", C: "#b7791f", D: "#d1344b", F: "#8f1d2e" };

export default function ProofPage() {
  const [c, setC] = useState<Calibration | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    fetch("data/calibration.json")
      .then((r) => r.json())
      .then(setC)
      .catch(() => setErr(true));
  }, []);
  if (err) return <p className="error">Could not load the calibration results. Refresh the page to try again.</p>;
  if (!c) return <p className="empty">Loading results…</p>;
  const s = c.synthetic;
  const r = c.real.summary;
  const rows: { label: string; sub: string; sm: Summary; truth: string }[] = [
    { label: "Random walk", sub: "No edge can exist", sm: s.noise.all, truth: "Should fail" },
    { label: "Planted trend", sub: "Trend-following strategies", sm: s.trend.trend, truth: "Should pass" },
    { label: "Planted mean reversion", sub: "Dip-buying strategies", sm: s.revert.meanReversion, truth: "Should pass" },
    { label: "Planted trend", sub: "Dip-buying strategies (wrong tool)", sm: s.trend.meanReversion, truth: "Should fail" },
  ];
  return (
    <div className="report" style={{ marginTop: 12 }}>
      <section className="intro" style={{ paddingBottom: 0 }}>
        <h1>Does Hindsight tell real edges from fake ones?</h1>
        <p>
          A lie detector is only useful if it can also say “this one is true”. We tested Hindsight on markets where we know the answer, then on{" "}
          {r.n} real backtests where the future was sealed away.
        </p>
      </section>

      <section className="panel" aria-labelledby="truth-h">
        <h2 id="truth-h">Markets where the truth is known</h2>
        <p className="panel-sub">
          We generated {c.seeds} synthetic markets of each kind and audited all five strategies on each: {(c.seeds * 15).toLocaleString()} audits.
          A random walk has no edge by construction, so every “winning” backtest on it is hindsight. The planted markets contain a real pattern
          that the right strategy can exploit.
        </p>
        <div style={{ marginTop: 18 }}>
          {rows.map((row) => (
            <div className="grade-row" key={row.label + row.sub}>
              <div>
                <strong>{row.label}</strong>
                <div className="panel-sub" style={{ marginTop: 0, fontSize: "0.9rem" }}>
                  {row.sub}. {row.truth}.
                </div>
              </div>
              <div>
                <div className="grade-bar" role="img" aria-label={`Grades: ${Object.entries(row.sm.grades).map(([g, n]) => `${n} ${g}`).join(", ")}`}>
                  {Object.entries(row.sm.grades)
                    .filter(([, n]) => n > 0)
                    .map(([g, n]) => (
                      <div key={g} style={{ width: `${(n / row.sm.n) * 100}%`, background: GRADE_COLORS[g] }}>
                        {n / row.sm.n > 0.06 ? g : ""}
                      </div>
                    ))}
                </div>
                <div className="panel-sub num" style={{ fontSize: "0.88rem", marginTop: 4 }}>
                  Backtester showed Sharpe {num(row.sm.avgNaiveSharpe)} on average. Average score {Math.round(row.sm.avgScore)}/100,{" "}
                  {pct(row.sm.passRate, 0)} graded C or better.
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="panel-sub" style={{ marginTop: 14 }}>
          On pure noise, an ordinary backtester still finds a “strategy” with a Sharpe of {num(s.noise.all.avgNaiveSharpe)}. Hindsight fails{" "}
          {pct(1 - s.noise.all.passRate, 0)} of them.
        </p>
      </section>

      <section className="panel" aria-labelledby="real-h">
        <h2 id="real-h">Real markets, sealed future</h2>
        <p className="panel-sub">
          {r.n} backtests: 12 real markets (stocks, ETFs, crypto, gold, bonds, FX, Nifty 50) × 5 strategies. For each, the last 20% of history was
          locked away. We compared what the backtester promised, and what Hindsight forecast, with what the strategy actually earned in the locked
          period.
        </p>
        <div className="big-compare" style={{ marginTop: 20 }}>
          <div>
            <div className="figure num" style={{ color: "var(--ghost)" }}>
              +{num(r.promiseBias)}
            </div>
            <p style={{ marginTop: 8 }}>
              How much the backtester overstated the future Sharpe ratio, on average. Off by {num(r.promiseMAE)} in either direction.
            </p>
          </div>
          <div>
            <div className="figure num" style={{ color: "var(--real)" }}>
              {r.forecastBias >= 0 ? "+" : ""}
              {num(r.forecastBias)}
            </div>
            <p style={{ marginTop: 8 }}>
              How much Hindsight's forecast overstated it. Off by {num(r.forecastMAE)} in either direction:{" "}
              {Math.round((r.promiseBias / Math.max(0.01, Math.abs(r.forecastBias))) * 10) / 10}× less biased.
            </p>
          </div>
        </div>
        <p className="panel-sub" style={{ marginTop: 18 }}>
          Picking settings: Hindsight's robust pick earned an average Sharpe of {num(r.avgVaultHindsight)} in the sealed period, against{" "}
          {num(r.avgVaultNaive)} for the backtester's best. It won {pct(r.hindsightBeatsNaive, 0)} of head-to-heads. We report that honestly:
          a better pick helps, but the bigger win is knowing what to expect before you risk money.
        </p>
      </section>

      <section className="panel prose" aria-labelledby="test-h">
        <h2 id="test-h">What testing changed</h2>
        <p className="panel-sub">These results come from the calibration script in the repository; anyone can re-run it.</p>
        <ul style={{ marginTop: 12, paddingLeft: 20, display: "grid", gap: 10 }}>
          <li>
            <strong>Noise was passing.</strong> The first version graded 39–50% of random-walk strategies C or better. Rising markets pay anyone who
            is invested part of the time, so we now deflate against random timing with the same time in the market, not against zero. Noise
            passes dropped to about 14%.
          </li>
          <li>
            <strong>Two tests gave free points.</strong> Parameter stability and overfitting probability scored noise almost as well as real edges.
            We reweighted the score toward the tests that separate them: the deflated Sharpe ratio and the random-trader race.
          </li>
          <li>
            <strong>The look-ahead model was too blunt.</strong> Modelling the unshifted pandas bug made dip-buying strategies look worse, not better,
            and picked settings that never traded. The default now models the common close-fill shortcut; the pandas bug is an option.
          </li>
          <li>
            <strong>Every engine change is checked.</strong> 13 automated tests rewrite the future of a price series and confirm that no indicator,
            strategy or fill model changes its past.
          </li>
        </ul>
      </section>
    </div>
  );
}
