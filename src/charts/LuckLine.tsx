import { scaleLinear } from "d3-scale";
import type { AuditResult } from "../engine/audit";
import { num } from "../format";
import { useWidth } from "./useSize";

/** Deflated Sharpe on a number line: random timing, the bar luck alone would clear, and yours. */
export default function LuckLine({ r }: { r: AuditResult }) {
  const [ref, width] = useWidth<HTMLDivElement>(340);
  const H = 200;
  const M = { left: 14, right: 14 };
  const { sharpe, sr0, randomTiming } = r.dsr;
  const lo = Math.min(0, sharpe, randomTiming) - 0.25;
  const hi = Math.max(sharpe, sr0) + 0.35;
  const x = scaleLinear().domain([lo, hi]).range([M.left, width - M.right]);
  const axisY = 96;
  // Lower labels: the luck bar gets the first row; random timing drops a row if they would collide.
  const lowRows = Math.abs(x(randomTiming) - x(sr0)) < 110 ? [140, 178] : [140, 140];
  const marks = [
    { v: sharpe, label: "Your best", sub: num(sharpe), color: "var(--ink)", y: 40, up: true },
    { v: sr0, label: "Luck bar", sub: `${num(sr0)} after ${r.dsr.trials.toLocaleString("en-US")} tries`, color: "var(--lie)", y: lowRows[0], up: false },
    { v: randomTiming, label: "Random timing", sub: num(randomTiming), color: "#7d8899", y: lowRows[1], up: false },
  ];
  return (
    <div ref={ref}>
      <svg className="chart" width={width} height={H} role="img" aria-label={`Your best Sharpe ${num(sharpe)} against a luck bar of ${num(sr0)}.`}>
        <rect x={x(lo)} y={axisY - 7} width={Math.max(0, x(sr0) - x(lo))} height={14} rx={4} fill="var(--lie-soft)" />
        <rect x={x(sr0)} y={axisY - 7} width={Math.max(0, x(hi) - x(sr0))} height={14} rx={4} fill="rgba(15,123,108,0.14)" />
        <text x={x(lo) + 2} y={axisY - 14} style={{ fontSize: 11 }}>
          Could be luck
        </text>
        <text x={x(hi) - 2} y={axisY - 14} textAnchor="end" style={{ fontSize: 11 }}>
          Beyond luck
        </text>
        {marks.map((m) => (
          <g key={m.label}>
            <line
              x1={x(m.v)}
              x2={x(m.v)}
              y1={m.up ? m.y + 10 : axisY - 10}
              y2={m.up ? axisY + 10 : m.y - 16}
              stroke={m.color}
              strokeWidth={2.5}
            />
            <text x={x(m.v)} y={m.up ? m.y - 8 : m.y - 2} textAnchor={anchor(x(m.v), width)} style={{ fill: m.color, fontWeight: 600 }}>
              {m.label}
            </text>
            <text x={x(m.v)} y={m.up ? m.y + 6 : m.y + 12} textAnchor={anchor(x(m.v), width)} className="num">
              {m.sub}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function anchor(px: number, width: number) {
  return px > width * 0.72 ? "end" : px < width * 0.28 ? "start" : "middle";
}
