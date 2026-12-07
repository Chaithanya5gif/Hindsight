import { scaleLog, scaleTime } from "d3-scale";
import { area, curveMonotoneX, line } from "d3-shape";
import { useEffect, useMemo, useState } from "react";
import type { Curve } from "../engine/audit";
import { dayToDate, fmtMonth, spct, yearTicks } from "../format";
import { prefersReducedMotion, useWidth } from "./useSize";

interface Props {
  ghost: Curve;
  real: Curve;
  benchmark: Curve;
  ghostCagr: number;
  realCagr: number;
  /** Change this to replay the "hindsight drains away" animation. */
  runKey: string;
}

const H = 380;
const M = { top: 20, right: 120, bottom: 30, left: 52 };

/**
 * The signature view: the equity curve the backtester showed (the ghost) over the curve that was
 * actually achievable. On each new audit the honest curve starts on top of the ghost and sinks
 * to where it really belongs.
 */
export default function GhostChart({ ghost, real, benchmark, ghostCagr, realCagr, runKey }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [p, setP] = useState(prefersReducedMotion() ? 1 : 0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setP(1);
      return;
    }
    setP(0);
    let raf = 0;
    const start = performance.now() + 350;
    const tick = (now: number) => {
      const x = Math.min(1, Math.max(0, (now - start) / 1300));
      setP(1 - Math.pow(1 - x, 3));
      if (x < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [runKey]);

  const n = Math.min(ghost.t.length, real.t.length);
  const shown = useMemo(() => {
    const out: number[] = new Array(n);
    for (let i = 0; i < n; i++) out[i] = Math.exp(Math.log(ghost.v[i]) + (Math.log(real.v[i]) - Math.log(ghost.v[i])) * p);
    return out;
  }, [ghost, real, p, n]);

  const all = [...ghost.v, ...real.v, ...benchmark.v];
  const lo = Math.min(...all) * 0.95;
  const hi = Math.max(...all) * 1.05;
  const x = scaleTime()
    .domain([dayToDate(ghost.t[0]), dayToDate(ghost.t[n - 1])])
    .range([M.left, width - M.right]);
  const y = scaleLog().domain([lo, hi]).range([H - M.bottom, M.top]);
  const X = (i: number, c: Curve) => x(dayToDate(c.t[i]));

  const ghostPath = line<number>().x((i) => X(i, ghost)).y((i) => y(ghost.v[i])).curve(curveMonotoneX)(range(n))!;
  const realPath = line<number>().x((i) => X(i, real)).y((i) => y(shown[i])).curve(curveMonotoneX)(range(n))!;
  const benchPath = line<number>().x((i) => X(i, benchmark)).y((i) => y(benchmark.v[i])).curve(curveMonotoneX)(range(Math.min(n, benchmark.t.length)))!;
  const gapArea = area<number>()
    .x((i) => X(i, ghost))
    .y0((i) => y(shown[i]))
    .y1((i) => y(ghost.v[i]))
    .curve(curveMonotoneX)(range(n))!;

  const yTicks = logTicks(lo, hi);
  const xTicks = yearTicks(ghost.t[0], ghost.t[n - 1], Math.floor(width / 70));

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = (e.target as SVGRectElement).getBoundingClientRect();
    const px = e.clientX - rect.left + M.left;
    const d = x.invert(px).getTime() / 86400000;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(ghost.t[i] - d) < Math.abs(ghost.t[best] - d)) best = i;
    setHover(best);
  };

  const endY1 = y(ghost.v[n - 1]);
  const endY2 = y(shown[n - 1]);
  const [ly1, ly2] = separate(endY1, endY2, 34);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg className="chart" width={width} height={H} role="img" aria-label={`Equity curve your backtester showed (${spct(ghostCagr)} a year) against what was achievable (${spct(realCagr)} a year).`}>
        <defs>
          <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="7" height="7" fill="var(--lie-soft)" />
            <line x1="0" y1="0" x2="0" y2="7" stroke="var(--lie)" strokeWidth="1.4" opacity="0.55" />
          </pattern>
          <filter id="glow" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        <g className="grid">
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} strokeDasharray="2 4" />
              <text x={M.left - 8} y={y(v)} dy="0.32em" textAnchor="end">
                {v >= 1 ? `${v}×` : `${v}×`}
              </text>
            </g>
          ))}
          {xTicks.map((d) => (
            <text key={+d} x={x(d)} y={H - 8} textAnchor="middle">
              {d.getUTCFullYear()}
            </text>
          ))}
        </g>
        <path d={gapArea} fill="url(#hatch)" />
        <path d={benchPath} fill="none" stroke="#9aa5b4" strokeWidth={1.5} />
        <path d={ghostPath} fill="none" stroke="var(--ghost)" strokeWidth={10} opacity={0.25} filter="url(#glow)" />
        <path d={ghostPath} fill="none" stroke="var(--ghost)" strokeWidth={2.5} strokeDasharray="7 5" />
        <path d={realPath} fill="none" stroke="var(--real)" strokeWidth={3} />
        <g>
          <circle cx={X(n - 1, ghost)} cy={endY1} r={4} fill="var(--ghost)" />
          <circle cx={X(n - 1, real)} cy={endY2} r={4} fill="var(--real)" />
          <text x={width - M.right + 12} y={ly1} style={{ fill: "var(--ghost)", fontWeight: 600, fontSize: 13 }}>
            Shown
          </text>
          <text x={width - M.right + 12} y={ly1 + 16} style={{ fill: "var(--ghost)", fontSize: 13 }} className="num">
            {spct(ghostCagr)}/yr
          </text>
          <text x={width - M.right + 12} y={ly2} style={{ fill: "var(--real)", fontWeight: 600, fontSize: 13, opacity: p }}>
            Real
          </text>
          <text x={width - M.right + 12} y={ly2 + 16} style={{ fill: "var(--real)", fontSize: 13, opacity: p }} className="num">
            {spct(realCagr)}/yr
          </text>
        </g>
        {hover !== null && (
          <line x1={X(hover, ghost)} x2={X(hover, ghost)} y1={M.top} y2={H - M.bottom} stroke="var(--ink)" strokeOpacity={0.3} />
        )}
        <rect
          x={M.left}
          y={M.top}
          width={Math.max(0, width - M.left - M.right)}
          height={H - M.top - M.bottom}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hover !== null && (
        <div className="tooltip num" style={{ left: X(hover, ghost), top: Math.min(y(ghost.v[hover]), y(real.v[hover])) - 6 }}>
          <div>
            <span>{fmtMonth(ghost.t[hover])}</span>
          </div>
          <div>
            <span>Shown</span>
            <span>{multiple(ghost.v[hover])}</span>
          </div>
          <div>
            <span>Real</span>
            <span>{multiple(real.v[hover])}</span>
          </div>
          <div>
            <span>Buy and hold</span>
            <span>{multiple(benchmark.v[Math.min(hover, benchmark.v.length - 1)])}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function range(n: number) {
  return Array.from({ length: n }, (_, i) => i);
}

function multiple(v: number) {
  return `$${(v * 10000).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

function logTicks(lo: number, hi: number): number[] {
  const cands = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 25, 50, 100, 200, 500, 1000];
  const inside = cands.filter((v) => v >= lo && v <= hi);
  if (inside.length <= 6) return inside;
  const step = Math.ceil(inside.length / 6);
  return inside.filter((_, i) => i % step === 0);
}

function separate(a: number, b: number, gap: number): [number, number] {
  if (Math.abs(a - b) >= gap) return [a, b];
  const mid = (a + b) / 2;
  return a <= b ? [mid - gap / 2, mid + gap / 2] : [mid + gap / 2, mid - gap / 2];
}
