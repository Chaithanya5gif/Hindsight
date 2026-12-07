import { useEffect, useMemo, useRef, useState } from "react";
import { STRATEGIES } from "./engine/strategies";
import type { RawSeries } from "./engine/types";
import { TEST_MARKETS, type IndexEntry } from "./markets";
import HowPage from "./pages/How";
import ProofPage from "./pages/Proof";
import Report from "./Report";
import { useAudit } from "./useAudit";
import type { MarketInput } from "./worker";

type Route = "audit" | "proof" | "how";

interface Params {
  m: string;
  s: string;
  c: number;
  x: number;
  bug: boolean;
  /** Seed for the synthetic test markets, so a test-market link reproduces the same market. */
  seed: number;
}

const DEFAULTS: Params = { m: "TSLA", s: "rsi", c: 10, x: 0, bug: false, seed: 42 };

function readHash(): { route: Route; params: Params } {
  const [path, query = ""] = location.hash.replace(/^#\/?/, "").split("?");
  const route: Route = path === "proof" ? "proof" : path === "how" ? "how" : "audit";
  const q = new URLSearchParams(query);
  return {
    route,
    params: {
      m: q.get("m") ?? DEFAULTS.m,
      s: STRATEGIES.some((x) => x.id === q.get("s")) ? q.get("s")! : DEFAULTS.s,
      c: clampNum(q.get("c"), 0, 200, DEFAULTS.c),
      x: clampNum(q.get("x"), 0, 100000, DEFAULTS.x),
      bug: q.get("bug") === "1",
      seed: clampNum(q.get("seed"), 1, 1e9, DEFAULTS.seed),
    },
  };
}

function clampNum(v: string | null, lo: number, hi: number, d: number) {
  const n = Number(v);
  return v !== null && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
}

function writeHash(route: Route, p: Params) {
  const q = new URLSearchParams({ m: p.m, s: p.s, c: String(p.c), x: String(p.x) });
  if (p.bug) q.set("bug", "1");
  if (TEST_MARKETS.some((t) => t.id === p.m)) q.set("seed", String(p.seed));
  const next = route === "audit" ? `#/audit?${q}` : `#/${route}`;
  if (location.hash !== next) history.replaceState(null, "", next);
}

export default function App() {
  const initial = useMemo(readHash, []);
  const [route, setRoute] = useState<Route>(initial.route);
  const [params, setParams] = useState<Params>(initial.params);
  const [index, setIndex] = useState<IndexEntry[]>([]);
  const [upload, setUpload] = useState<{ name: string; text: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { state, run } = useAudit();
  const fileInput = useRef<HTMLInputElement>(null);
  const autoRan = useRef(false);

  useEffect(() => {
    const onHash = () => setRoute(readHash().route);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    fetch("data/index.json")
      .then((r) => r.json())
      .then(setIndex)
      .catch(() => setLoadError("Could not load the market list. Refresh the page to try again."));
  }, []);

  useEffect(() => writeHash(route, params), [route, params]);

  const marketBlurb = TEST_MARKETS.find((t) => t.id === params.m)?.blurb;
  const entry = index.find((e) => e.symbol === params.m);

  async function start(p: Params = params) {
    setLoadError(null);
    let market: MarketInput;
    const test = TEST_MARKETS.find((t) => t.id === p.m);
    if (p.m === "upload" && upload) market = { kind: "csv", text: upload.text, name: upload.name };
    else if (test) market = { kind: "synthetic", preset: test.preset!, seed: p.seed };
    else {
      const e = index.find((x) => x.symbol === p.m) ?? index[0];
      if (!e) return;
      try {
        const raw = (await (await fetch(`data/${e.file}`)).json()) as RawSeries;
        market = { kind: "raw", raw };
      } catch {
        setLoadError(`Could not load price data for ${e.symbol}. Check your connection and run the audit again.`);
        return;
      }
    }
    run(market, { strategyId: p.s, costBps: p.c, extraTrials: p.x, naiveMode: p.bug ? "lookahead" : "sameClose" });
  }

  // Show a finished audit straight away on the first visit.
  useEffect(() => {
    if (route === "audit" && index.length && !autoRan.current && params.m !== "upload") {
      autoRan.current = true;
      start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, route]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    const name = f.name.replace(/\.[^.]+$/, "");
    setUpload({ name, text });
    const next = { ...params, m: "upload" };
    setParams(next);
  };

  const running = state.status === "running";
  const go = (r: Route) => (e: React.MouseEvent) => {
    e.preventDefault();
    setRoute(r);
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      <div className="wrap">
        <header className="topbar">
          <a className="brand" href="#/audit" onClick={go("audit")}>
            <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
              <rect width="32" height="32" rx="7" fill="#16202E" />
              <path d="M5 22 C11 8 17 20 27 6" stroke="#8C7CF0" strokeWidth="3" fill="none" strokeDasharray="3 3" />
              <path d="M5 24 C11 18 17 24 27 16" stroke="#21B39F" strokeWidth="3" fill="none" />
            </svg>
            Hindsight
          </a>
          <nav className="nav" aria-label="Main">
            <a href="#/audit" aria-current={route === "audit" ? "page" : undefined} onClick={go("audit")}>
              Audit
            </a>
            <a href="#/proof" aria-current={route === "proof" ? "page" : undefined} onClick={go("proof")}>
              Proof
            </a>
            <a href="#/how" aria-current={route === "how" ? "page" : undefined} onClick={go("how")}>
              How it works
            </a>
          </nav>
        </header>
      </div>

      <main className="wrap">
        {route === "proof" && <ProofPage />}
        {route === "how" && <HowPage />}
        {route === "audit" && (
          <>
            <section className="intro">
              <h1>
                Your backtest made <span className="strike">+34%</span> a year. Find out what it really made.
              </h1>
              <p>
                Hindsight re-runs a trading strategy the way you would have traded it: no peeking at prices, real costs, and settings chosen
                only from the past. Then it shows exactly where the promised return went.
              </p>
            </section>

            <form
              className="controls"
              onSubmit={(e) => {
                e.preventDefault();
                start();
              }}
            >
              <div className="field">
                <label htmlFor="market">Market</label>
                <select id="market" value={params.m} onChange={(e) => setParams({ ...params, m: e.target.value })}>
                  <optgroup label="Real markets">
                    {index.map((e) => (
                      <option key={e.symbol} value={e.symbol}>
                        {e.name} ({e.symbol})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Test markets (the truth is known)">
                    {TEST_MARKETS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </optgroup>
                  {upload && (
                    <optgroup label="Your data">
                      <option value="upload">{upload.name}</option>
                    </optgroup>
                  )}
                </select>
              </div>
              <div className="field">
                <label htmlFor="strategy">Strategy</label>
                <select id="strategy" value={params.s} onChange={(e) => setParams({ ...params, s: e.target.value })}>
                  {["Trend following", "Mean reversion"].map((fam) => (
                    <optgroup key={fam} label={fam}>
                      {STRATEGIES.filter((s) => s.family === fam).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="cost">Cost per trade (bps)</label>
                <input
                  id="cost"
                  type="number"
                  min={0}
                  max={200}
                  step={1}
                  value={params.c}
                  onChange={(e) => setParams({ ...params, c: clampNum(e.target.value, 0, 200, 0) })}
                />
              </div>
              <div className="field">
                <label htmlFor="extra">Other ideas you tried</label>
                <input
                  id="extra"
                  type="number"
                  min={0}
                  max={100000}
                  step={1}
                  value={params.x}
                  onChange={(e) => setParams({ ...params, x: clampNum(e.target.value, 0, 100000, 0) })}
                />
              </div>
              <button className="run" type="submit" disabled={running || (!index.length && params.m !== "upload")}>
                {running ? "Auditing…" : "Run audit"}
              </button>
              <div className="controls-extra">
                <label>
                  <input type="checkbox" checked={params.bug} onChange={(e) => setParams({ ...params, bug: e.target.checked })} />
                  Model the classic pandas bug (signal not shifted)
                </label>
                <span>
                  {STRATEGIES.find((s) => s.id === params.s)?.description}
                </span>
                <span className="upload" role="button" tabIndex={0} onClick={() => fileInput.current?.click()} onKeyDown={(e) => e.key === "Enter" && fileInput.current?.click()}>
                  Upload your own price CSV
                </span>
                <input ref={fileInput} type="file" accept=".csv,.txt,text/csv" hidden onChange={(e) => onFile(e.target.files?.[0])} />
              </div>
            </form>
            {marketBlurb && (
              <p className="blurb">
                {marketBlurb} Market #{params.seed}.{" "}
                <button
                  type="button"
                  className="linklike"
                  disabled={running}
                  onClick={() => {
                    const next = { ...params, seed: 1 + Math.floor(Math.random() * 99999) };
                    setParams(next);
                    start(next);
                  }}
                >
                  Try another random market
                </button>
              </p>
            )}
            {entry && !marketBlurb && (
              <p className="blurb num">
                {entry.bars.toLocaleString()} daily bars of real prices, the most recent 20% sealed in the Vault until the end.
              </p>
            )}
            {params.m === "upload" && upload && <p className="blurb">Using your file “{upload.name}”. Needs a date column and a close column; open, high and low are used if present.</p>}

            {running && (
              <div aria-live="polite">
                <div className="progress">
                  <div style={{ width: `${Math.round(state.f * 100)}%` }} />
                </div>
                <p className="progress-msg">{state.msg}…</p>
              </div>
            )}
            {(state.status === "error" || loadError) && (
              <p className="error" role="alert">
                {loadError ?? (state.status === "error" ? state.message : "")}
              </p>
            )}
            {state.status === "done" && <Report r={state.result} runKey={String(state.runId)} />}
            {state.status === "idle" && !loadError && <p className="empty">Loading market data…</p>}
          </>
        )}
      </main>
      <footer className="wrap footer">
        Everything runs in your browser; your data never leaves it. Historical prices from Yahoo Finance, split and dividend adjusted. Hindsight is
        an educational research tool, not investment advice.
      </footer>
    </>
  );
}
