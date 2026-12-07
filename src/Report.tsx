import { useState } from "react";
import GhostChart from "./charts/GhostChart";
import Heatmap from "./charts/Heatmap";
import Histogram from "./charts/Histogram";
import LineChart from "./charts/LineChart";
import LuckLine from "./charts/LuckLine";
import Waterfall from "./charts/Waterfall";
import type { AuditResult } from "./engine/audit";
import { fmtMonth, gradeTone, num, pct, spct } from "./format";
import { renderCard, tweetText } from "./share";

export default function Report({ r, runKey }: { r: AuditResult; runKey: string }) {
  const [A, B, C, D] = r.stages.map((s) => s.perf);
  return (
    <div className="report">
      <Verdict r={r} runKey={runKey} />

      <section className="panel" aria-labelledby="ghost-h">
        <div className="panel-head">
          <div>
            <h2 id="ghost-h">The curve you were shown, and the one you'd have got</h2>
            <p className="panel-sub">
              $10,000 traded from {fmtMonth(r.meta.dates.measureStart)} to {fmtMonth(r.meta.dates.vaultStart)}. The dashed ghost is your
              backtester's best result. The solid line is the same idea traded with no knowledge of the future. The hatched area is hindsight.
            </p>
          </div>
        </div>
        <GhostChart
          ghost={r.curves.naive}
          real={r.curves.walkForward}
          benchmark={r.curves.buyHold}
          ghostCagr={A.cagr}
          realCagr={D.cagr}
          runKey={runKey}
        />
        <div className="legend">
          <span style={{ color: "var(--ghost)" }}>
            <i className="swatch dashed" /> Backtester's best ({r.picks.naive.label})
          </span>
          <span style={{ color: "var(--real)" }}>
            <i className="swatch" /> Without hindsight
          </span>
          <span style={{ color: "#9aa5b4" }}>
            <i className="swatch" /> Buy and hold {r.meta.symbol}
          </span>
        </div>
      </section>

      <section className="panel" aria-labelledby="gap-h">
        <div className="panel-head">
          <div>
            <h2 id="gap-h">Where the return went</h2>
            <p className="panel-sub">Each bar removes one thing a real trader could not have had.</p>
          </div>
        </div>
        <Waterfall r={r} />
        <div className="leaks">
          {r.stages.map((s, i) => (
            <div className="leak" key={s.key} style={{ borderColor: i === 0 ? "var(--ghost)" : i === 3 ? "var(--real)" : "var(--lie)" }}>
              <strong>{s.label}</strong>
              <span className="num">{spct(s.perf.cagr)}</span> <span className="num">/yr, Sharpe {num(s.perf.sharpe)}</span>
              <p style={{ marginTop: 6 }}>{s.explain}</p>
            </div>
          ))}
        </div>
        <p className="panel-sub" style={{ marginTop: 16 }}>
          Max drawdown went from {pct(A.maxDrawdown, 0)} on paper to {pct(D.maxDrawdown, 0)} without hindsight.
          {B.trades > 0 && ` The backtester's pick made ${B.trades} trades, each paying ${r.meta.costBps} bps on the way in and out.`}
          {C.sharpe <= 0 && " After honest fills and costs, its best setting no longer made money at all."}
        </p>
      </section>

      <section className="panel" aria-labelledby="land-h">
        <div className="panel-head">
          <div>
            <h2 id="land-h">The best setting keeps moving</h2>
            <p className="panel-sub">
              All {r.meta.combos} settings of {r.meta.strategy.name}, coloured by Sharpe ratio. Numbers mark the setting you
              would have chosen at the start of each period, using only data you had then.
              {r.stability.drift > 0.25
                ? " The pick jumps around: there is no stable best setting, only a best setting in hindsight."
                : r.stability.drift > 0.1
                  ? " The pick drifts as time passes, so today's best setting is unlikely to stay best."
                  : " The pick stays in one region, which is what a real edge looks like."}
            </p>
          </div>
        </div>
        <div className="two" style={{ alignItems: "start" }}>
          <Heatmap r={r} />
          <WalkForwardTable r={r} />
        </div>
      </section>

      <section className="three" aria-label="Luck tests">
        <div className="panel">
          <h3>Could luck do this?</h3>
          <div className="stat-line">
            <strong className="num">{pct(r.dsr.prob, 0)}</strong>
            <span>chance the edge is real</span>
          </div>
          <LuckLine r={r} />
          <p className="panel-sub">
            Try {r.dsr.trials.toLocaleString()} settings and the best one clears a Sharpe of {num(r.dsr.sr0)} by luck alone. This is the
            deflated Sharpe ratio (Bailey and López de Prado).
          </p>
        </div>
        <div className="panel">
          <h3>Against 1,000 random traders</h3>
          <div className="stat-line">
            <strong className="num">{pct(r.monkey.percentile, 0)}</strong>
            <span>of them beaten</span>
          </div>
          <Histogram
            bins={r.monkey.hist}
            marker={{ value: r.monkey.actualSharpe, label: `You ${num(r.monkey.actualSharpe)}` }}
            xLabel="Sharpe ratio of each random trader"
            ariaLabel={`Your strategy beat ${pct(r.monkey.percentile, 0)} of random traders.`}
          />
          <p className="panel-sub">Each random trader holds for exactly as long and trades exactly as often as you, but picks its moments at random.</p>
        </div>
        <div className="panel">
          <h3>Does the winner keep winning?</h3>
          <div className="stat-line">
            <strong className="num">{pct(r.pbo.pbo, 0)}</strong>
            <span>chance it's overfit</span>
          </div>
          <Histogram
            bins={r.pbo.logits}
            shadeBelow={0}
            xLabel="Where the in-sample winner ranks out of sample"
            ticks={[-3, 0, 3]}
            format={(v) => (v === 0 ? "median" : v < 0 ? "worse" : "better")}
            ariaLabel={`Probability of backtest overfitting: ${pct(r.pbo.pbo, 0)}.`}
          />
          <p className="panel-sub">
            Across {r.pbo.splits.toLocaleString()} ways to split the history in half, how often the best setting on one half lands in the bottom
            half on the other.
          </p>
        </div>
      </section>

      <Vault r={r} key={runKey} />

      <section className="panel" aria-labelledby="score-h">
        <div className="panel-head">
          <h2 id="score-h">How the score adds up</h2>
          <span className="num" style={{ fontWeight: 600 }}>
            {r.score.total}/100
          </span>
        </div>
        <div className="parts">
          {r.score.parts.map((p) => (
            <div className="part" key={p.key}>
              <div>
                {p.label}
                <small>{p.detail}</small>
              </div>
              <div className="track">
                <div className="fill" style={{ width: `${(p.points / p.max) * 100}%` }} />
              </div>
              <div className="num" style={{ textAlign: "right" }}>
                {Math.round(p.points)} / {p.max}
              </div>
            </div>
          ))}
        </div>
        <p className="panel-sub" style={{ marginTop: 14 }}>
          Ran {(r.meta.combos * 2).toLocaleString()} backtests of {r.meta.combos} settings, {r.pbo.splits.toLocaleString()} cross-validation splits
          and {r.monkey.sims.toLocaleString()} random traders in {(r.timingsMs / 1000).toFixed(1)} seconds, in your browser.
        </p>
      </section>
    </div>
  );
}

function Verdict({ r, runKey }: { r: AuditResult; runKey: string }) {
  const tone = gradeTone(r.score.grade);
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const blob = await renderCard(r);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `hindsight-${r.meta.symbol}-${r.meta.strategy.id}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } finally {
      setBusy(false);
    }
  };
  const tweet = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText(r))}&url=${encodeURIComponent(location.href)}`;
  return (
    <section className="panel verdict" aria-labelledby="verdict-h">
      <div className={`stamp ${tone} animate`} key={runKey} aria-label={`Grade ${r.score.grade}, ${r.score.total} out of 100`}>
        {r.score.grade}
        <small className="num">{r.score.total}/100</small>
      </div>
      <div>
        <p className="who">
          {r.meta.name}, {r.meta.strategy.name}
          {r.meta.synthetic ? " (test market)" : ""}
        </p>
        <h2 id="verdict-h" className="num">
          {r.score.headline}
        </h2>
        <p className="says">
          {r.score.verdict} The biggest leak was {r.score.biggestLeak}.
        </p>
        {r.meta.symbol.startsWith("NOISE") && r.score.total >= 50 && (
          <p className="says" style={{ color: "var(--lie)" }}>
            This market is a pure random walk, so no edge exists: this grade is a false pass. It happens on about 1 in 7 random markets (see the
            Proof page). Try another market and watch how often the audit catches it.
          </p>
        )}
      </div>
      <div className="verdict-actions">
        <button className="btn primary" onClick={download} disabled={busy}>
          {busy ? "Drawing…" : "Download report card"}
        </button>
        <a className="btn" href={tweet} target="_blank" rel="noreferrer">
          Post on X
        </a>
      </div>
    </section>
  );
}

function WalkForwardTable({ r }: { r: AuditResult }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="wf num">
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">Traded from</th>
            <th scope="col">Setting picked</th>
            <th scope="col" style={{ textAlign: "right" }}>
              Sharpe then
            </th>
          </tr>
        </thead>
        <tbody>
          {r.walkForward.segments.map((s, i) => (
            <tr key={i}>
              <td>
                <span className="dot">{i + 1}</span>
              </td>
              <td>{fmtMonth(s.start)}</td>
              <td>{s.pick.label}</td>
              <td className="n" style={{ color: s.testSharpe < 0 ? "var(--lie)" : undefined }}>
                {num(s.testSharpe)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="panel-sub" style={{ marginTop: 10, fontSize: "0.9rem" }}>
        Sharpe then: what each pick earned in the period after it was chosen. In hindsight, the backtester's best was {r.picks.naive.label} all
        along.
      </p>
    </div>
  );
}

function Vault({ r }: { r: AuditResult }) {
  const [open, setOpen] = useState(false);
  const v = r.vault;
  const rows = [
    { label: "Your backtester promised", value: v.promised.sharpe, color: "var(--ghost)" },
    { label: "Hindsight forecast", value: v.forecast.sharpe, color: "var(--real-bright)" },
    { label: "What actually happened", value: v.naive.sharpe, color: "var(--ink)" },
  ];
  const maxAbs = Math.max(0.5, ...rows.map((x) => Math.abs(x.value)), Math.abs(v.hindsight.sharpe), Math.abs(v.buyHold.sharpe));
  const errNaive = Math.abs(v.promised.sharpe - v.naive.sharpe);
  const errHs = Math.abs(v.forecast.sharpe - v.naive.sharpe);
  return (
    <section className="panel" aria-labelledby="vault-h">
      <div className="panel-head">
        <div>
          <h2 id="vault-h">The Vault</h2>
          <p className="panel-sub">
            Everything after {fmtMonth(r.meta.dates.vaultStart)} was sealed before the audit started. No setting was chosen with it, no score
            used it. It is the closest thing to trading the strategy live.
          </p>
        </div>
      </div>
      {!open ? (
        <div className="vault-sealed">
          <p>
            Hindsight has made its forecast: a Sharpe of <strong className="num">{num(v.forecast.sharpe)}</strong>. Your backtester promised{" "}
            <strong className="num">{num(v.promised.sharpe)}</strong>. Open the vault to see who was right.
          </p>
          <button className="btn primary" onClick={() => setOpen(true)}>
            Open the vault
          </button>
        </div>
      ) : (
        <div>
          <div className="vault-rows">
            {rows.map((row) => (
              <div className="vault-row" key={row.label}>
                <span>{row.label}</span>
                <div style={{ position: "relative", height: 26 }}>
                  <div style={{ position: "absolute", left: "50%", top: -4, bottom: -4, borderLeft: "1px solid var(--rule)" }} />
                  <div
                    className="bar"
                    style={{
                      position: "absolute",
                      background: row.color,
                      left: row.value >= 0 ? "50%" : `${50 - (Math.abs(row.value) / maxAbs) * 50}%`,
                      width: `${(Math.abs(row.value) / maxAbs) * 50}%`,
                    }}
                  />
                </div>
                <span className="val num">Sharpe {num(row.value)}</span>
              </div>
            ))}
          </div>
          <p className="vault-note">
            {errHs < errNaive
              ? `Hindsight's forecast missed by ${num(errHs)}. Your backtester's promise missed by ${num(errNaive)}.`
              : `This time the backtester's promise was closer (off by ${num(errNaive)} vs ${num(errHs)}). It happens: the Proof page shows how often across 60 real backtests.`}{" "}
            {v.naive.trades === 0 && `The backtester's favourite setting never triggered a single trade in the vault. `}
            Hindsight's robust pick ({r.picks.hindsight.label}) earned a Sharpe of {num(v.hindsight.sharpe)} in the vault; buy and hold earned{" "}
            {num(v.buyHold.sharpe)}.
          </p>
          <div style={{ marginTop: 18 }}>
            <LineChart
              ariaLabel="Growth inside the vault period"
              series={[
                { curve: v.curves.naive, color: "var(--ghost)", label: "Backtester's pick", dashed: true },
                { curve: v.curves.hindsight, color: "var(--real)", label: "Hindsight's pick" },
                { curve: v.curves.buyHold, color: "#9aa5b4", label: "Buy and hold", width: 1.5 },
              ]}
            />
          </div>
          <p className="panel-sub" style={{ marginTop: 6 }}>
            Inside the vault: backtester's pick {spct(v.naive.cagr)}/yr, Hindsight's pick {spct(v.hindsight.cagr)}/yr, buy and hold{" "}
            {spct(v.buyHold.cagr)}/yr.
          </p>
        </div>
      )}
    </section>
  );
}
