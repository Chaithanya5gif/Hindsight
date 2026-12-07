import { scaleLinear } from "d3-scale";
import { useWidth } from "./useSize";

interface Props {
  bins: { x0: number; x1: number; count: number }[];
  marker?: { value: number; label: string };
  /** Bins left of this x are shaded as the bad side. */
  shadeBelow?: number;
  xLabel: string;
  format?: (v: number) => string;
  /** Explicit tick positions; defaults to evenly spaced ticks. */
  ticks?: number[];
  ariaLabel: string;
}

export default function Histogram({ bins, marker, shadeBelow, xLabel, format = (v) => v.toFixed(1), ticks: tickProp, ariaLabel }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>(340);
  const H = 190;
  const M = { top: 26, right: 12, bottom: 38, left: 12 };
  if (!bins.length) return <div ref={ref} />;
  const x = scaleLinear().domain([bins[0].x0, bins[bins.length - 1].x1]).range([M.left, width - M.right]);
  const y = scaleLinear().domain([0, Math.max(1, ...bins.map((b) => b.count))]).range([H - M.bottom, M.top]);
  const ticks = tickProp ?? x.ticks(5);
  return (
    <div ref={ref}>
      <svg className="chart" width={width} height={H} role="img" aria-label={ariaLabel}>
        {bins.map((b, i) => (
          <rect
            key={i}
            x={x(b.x0) + 1}
            y={y(b.count)}
            width={Math.max(0, x(b.x1) - x(b.x0) - 2)}
            height={H - M.bottom - y(b.count)}
            rx={2}
            fill={shadeBelow !== undefined && b.x1 <= shadeBelow ? "var(--lie)" : "#aab4c3"}
            opacity={shadeBelow !== undefined && b.x1 <= shadeBelow ? 0.7 : 1}
          />
        ))}
        <line x1={M.left} x2={width - M.right} y1={H - M.bottom} y2={H - M.bottom} stroke="var(--rule)" />
        {ticks.map((t) => (
          <text key={t} x={x(t)} y={H - M.bottom + 16} textAnchor="middle">
            {format(t)}
          </text>
        ))}
        <text x={(M.left + width - M.right) / 2} y={H - 4} textAnchor="middle" style={{ fill: "var(--ink-2)" }}>
          {xLabel}
        </text>
        {marker && (
          <g>
            <line x1={x(marker.value)} x2={x(marker.value)} y1={M.top - 6} y2={H - M.bottom} stroke="var(--ink)" strokeWidth={2.5} />
            <text
              x={x(marker.value)}
              y={M.top - 12}
              textAnchor={x(marker.value) > width * 0.7 ? "end" : x(marker.value) < width * 0.3 ? "start" : "middle"}
              style={{ fill: "var(--ink)", fontWeight: 600 }}
            >
              {marker.label}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
