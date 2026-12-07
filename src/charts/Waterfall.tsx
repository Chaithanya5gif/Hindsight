import { scaleBand, scaleLinear } from "d3-scale";
import type { AuditResult } from "../engine/audit";
import { spct } from "../format";
import { useWidth } from "./useSize";

const H = 300;
const M = { top: 28, right: 10, bottom: 46, left: 50 };

/** Where the promised return went: the naive CAGR, each leak, and what was left. */
export default function Waterfall({ r }: { r: AuditResult }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [A, , , D] = r.stages.map((s) => s.perf.cagr);
  const steps = [
    { key: "shown", label: "Shown", from: 0, to: A, kind: "ghost" },
    { key: "lookahead", label: "Fill timing", from: A, to: A - r.gap.lookahead, kind: "leak" },
    { key: "costs", label: "Costs", from: A - r.gap.lookahead, to: A - r.gap.lookahead - r.gap.costs, kind: "leak" },
    { key: "selection", label: "Cherry-picking", from: A - r.gap.lookahead - r.gap.costs, to: D, kind: "leak" },
    { key: "real", label: "Real", from: 0, to: D, kind: "real" },
  ];
  const vals = steps.flatMap((s) => [s.from, s.to]);
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  const pad = (hi - lo) * 0.12 || 0.01;
  const y = scaleLinear().domain([lo - (lo < 0 ? pad : 0), hi + pad]).range([H - M.bottom, M.top]).nice();
  const x = scaleBand().domain(steps.map((s) => s.key)).range([M.left, width - M.right]).padding(0.32);
  const color = (s: (typeof steps)[number]) =>
    s.kind === "ghost" ? "var(--ghost)" : s.kind === "real" ? "var(--real)" : s.to < s.from ? "var(--lie)" : "var(--real-bright)";
  return (
    <div ref={ref}>
      <svg className="chart" width={width} height={H} role="img" aria-label="Waterfall from the return your backtester showed to the return that was achievable.">
        <g className="grid">
          {y.ticks(5).map((v) => (
            <g key={v}>
              <line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} strokeDasharray={v === 0 ? undefined : "2 4"} stroke={v === 0 ? "var(--ink)" : undefined} />
              <text x={M.left - 8} y={y(v)} dy="0.32em" textAnchor="end">
                {Math.round(v * 100)}%
              </text>
            </g>
          ))}
        </g>
        {steps.map((s, i) => {
          const top = y(Math.max(s.from, s.to));
          const h = Math.max(2, Math.abs(y(s.from) - y(s.to)));
          const bx = x(s.key)!;
          const delta = s.to - s.from;
          return (
            <g key={s.key}>
              <rect x={bx} y={top} width={x.bandwidth()} height={h} rx={4} fill={color(s)} opacity={s.kind === "ghost" ? 0.85 : 1} />
              {i > 0 && i < steps.length - 1 && (
                <line x1={x(steps[i - 1].key)! + x.bandwidth()} x2={bx} y1={y(s.from)} y2={y(s.from)} stroke="var(--ink)" strokeDasharray="3 3" opacity={0.4} />
              )}
              <text x={bx + x.bandwidth() / 2} y={top - 8} textAnchor="middle" style={{ fill: "var(--ink)", fontWeight: 600, fontSize: 13 }} className="num">
                {s.kind === "leak" ? spct(delta) : spct(s.to)}
              </text>
              <text x={bx + x.bandwidth() / 2} y={H - M.bottom + 20} textAnchor="middle" style={{ fill: "var(--ink-2)", fontSize: 13 }}>
                {s.label}
              </text>
            </g>
          );
        })}
        <text x={M.left} y={12} style={{ fontSize: 12 }}>
          Return per year
        </text>
      </svg>
    </div>
  );
}
