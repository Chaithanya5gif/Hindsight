import { useState } from "react";
import type { AuditResult } from "../engine/audit";
import { num } from "../format";
import { useWidth } from "./useSize";

type Mode = "naive" | "honest";

const NEG = [209, 52, 75];
const MID = [238, 241, 245];
const POS = [15, 123, 108];

function colorFor(v: number, maxAbs: number) {
  const t = Math.max(-1, Math.min(1, v / maxAbs));
  const [a, b] = t < 0 ? [MID, NEG] : [MID, POS];
  const k = Math.abs(t);
  const c = a.map((x, i) => Math.round(x + (b[i] - x) * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/**
 * Every parameter combination, coloured by Sharpe. The numbered path shows which setting
 * walk-forward picked in each period using only the past: if it wanders, there is no stable best.
 */
export default function Heatmap({ r }: { r: AuditResult }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [mode, setMode] = useState<Mode>("naive");
  const [hover, setHover] = useState<{ ia: number; ib: number } | null>(null);
  const surf = r.surfaces[mode];
  const na = r.meta.aValues.length, nb = r.meta.bValues.length;
  const M = { top: 10, right: 10, bottom: 44, left: 56 };
  const cw = (width - M.left - M.right) / nb;
  const ch = Math.max(14, Math.min(cw, 28));
  const H = M.top + ch * na + M.bottom;
  const vals = surf.flat().filter((v): v is number => v !== null);
  const maxAbs = Math.max(0.3, ...vals.map(Math.abs));
  const cx = (ib: number) => M.left + ib * cw + cw / 2;
  const cy = (ia: number) => M.top + (na - 1 - ia) * ch + ch / 2;
  const segs = r.walkForward.segments;
  const everyB = Math.ceil(nb / Math.max(2, Math.floor((width - 80) / 46)));
  const everyA = Math.ceil(na / 8);
  const hv = hover ? surf[hover.ia][hover.ib] : null;

  return (
    <div ref={ref}>
      <div className="panel-head" style={{ marginBottom: 8 }}>
        <div className="toggle" role="group" aria-label="Which Sharpe to colour by">
          <button aria-pressed={mode === "naive"} onClick={() => setMode("naive")}>
            What your backtester saw
          </button>
          <button aria-pressed={mode === "honest"} onClick={() => setMode("honest")}>
            Honest fills and costs
          </button>
        </div>
        <span className="num" style={{ color: "var(--muted)", fontSize: "0.9rem", minHeight: "1.4em" }}>
          {hover && hv !== null ? `${r.meta.paramLabels[0]} ${r.meta.aValues[hover.ia]}, ${r.meta.paramLabels[1]} ${r.meta.bValues[hover.ib]}: Sharpe ${num(hv)}` : "Hover a cell for its Sharpe"}
        </span>
      </div>
      <svg className="chart" width={width} height={H} role="img" aria-label="Parameter landscape coloured by Sharpe ratio, with the walk-forward path." onPointerLeave={() => setHover(null)}>
        {surf.map((row, ia) =>
          row.map((v, ib) => (
            <rect
              key={`${ia}-${ib}`}
              x={M.left + ib * cw + 0.5}
              y={M.top + (na - 1 - ia) * ch + 0.5}
              width={Math.max(0, cw - 1)}
              height={Math.max(0, ch - 1)}
              rx={2}
              fill={v === null ? "transparent" : colorFor(v, maxAbs)}
              stroke={v === null ? "var(--rule-soft)" : "none"}
              onPointerEnter={() => setHover({ ia, ib })}
            />
          )),
        )}
        {r.meta.bValues.map((b, ib) =>
          ib % everyB === 0 ? (
            <text key={ib} x={cx(ib)} y={M.top + na * ch + 16} textAnchor="middle">
              {b}
            </text>
          ) : null,
        )}
        {r.meta.aValues.map((a, ia) =>
          ia % everyA === 0 ? (
            <text key={ia} x={M.left - 8} y={cy(ia)} dy="0.32em" textAnchor="end">
              {a}
            </text>
          ) : null,
        )}
        <text x={M.left + (width - M.left - M.right) / 2} y={H - 6} textAnchor="middle" style={{ fill: "var(--ink-2)" }}>
          {r.meta.paramLabels[1]}
        </text>
        <text transform={`translate(14 ${M.top + (na * ch) / 2}) rotate(-90)`} textAnchor="middle" style={{ fill: "var(--ink-2)" }}>
          {r.meta.paramLabels[0]}
        </text>
        <polyline
          points={segs.map((s) => `${cx(s.pick.ib)},${cy(s.pick.ia)}`).join(" ")}
          fill="none"
          stroke="var(--ink)"
          strokeWidth={2}
          strokeDasharray="4 3"
          pointerEvents="none"
        />
        {segs.map((s, i) => (
          <g key={i} pointerEvents="none">
            <circle cx={cx(s.pick.ib)} cy={cy(s.pick.ia)} r={9} fill="var(--ink)" stroke="var(--sheet)" strokeWidth={1.5} />
            <text x={cx(s.pick.ib)} y={cy(s.pick.ia)} dy="0.34em" textAnchor="middle" style={{ fill: "var(--sheet)", fontSize: 10, fontWeight: 600 }}>
              {i + 1}
            </text>
          </g>
        ))}
        <g pointerEvents="none">
          <circle cx={cx(r.picks.naive.ib)} cy={cy(r.picks.naive.ia)} r={13} fill="none" stroke="var(--ghost)" strokeWidth={3} />
          <rect x={cx(r.picks.hindsight.ib) - 12} y={cy(r.picks.hindsight.ia) - 12} width={24} height={24} rx={4} fill="none" stroke="var(--real)" strokeWidth={3} strokeDasharray="4 2" />
        </g>
      </svg>
      <div className="legend">
        <span>
          <svg width="22" height="22" aria-hidden>
            <circle cx="11" cy="11" r="8" fill="none" stroke="var(--ghost)" strokeWidth="3" />
          </svg>
          Backtester's best: {r.picks.naive.label}
        </span>
        <span>
          <svg width="22" height="22" aria-hidden>
            <rect x="3" y="3" width="16" height="16" rx="3" fill="none" stroke="var(--real)" strokeWidth="3" strokeDasharray="4 2" />
          </svg>
          Hindsight's robust pick: {r.picks.hindsight.label}
        </span>
        <span>
          <svg width="22" height="22" aria-hidden>
            <circle cx="11" cy="11" r="8" fill="var(--ink)" />
          </svg>
          What you'd have picked at each point in time
        </span>
      </div>
    </div>
  );
}
