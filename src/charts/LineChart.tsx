import { scaleLinear, scaleTime } from "d3-scale";
import { curveMonotoneX, line } from "d3-shape";
import type { Curve } from "../engine/audit";
import { dayToDate, spct, yearTicks } from "../format";
import { useWidth } from "./useSize";

interface Series {
  curve: Curve;
  color: string;
  label: string;
  dashed?: boolean;
  width?: number;
}

export default function LineChart({ series, height = 260, ariaLabel }: { series: Series[]; height?: number; ariaLabel: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const M = { top: 14, right: 150, bottom: 28, left: 48 };
  const all = series.flatMap((s) => s.curve.v);
  const lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo) * 0.08 || 0.05;
  const c0 = series[0].curve;
  const x = scaleTime().domain([dayToDate(c0.t[0]), dayToDate(c0.t[c0.t.length - 1])]).range([M.left, width - M.right]);
  const y = scaleLinear().domain([lo - pad, hi + pad]).range([height - M.bottom, M.top]);
  const ends = series.map((s) => ({ s, y: y(s.curve.v[s.curve.v.length - 1]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 18) ends[i].y = ends[i - 1].y + 18;
  return (
    <div ref={ref}>
      <svg className="chart" width={width} height={height} role="img" aria-label={ariaLabel}>
        <g className="grid">
          {y.ticks(4).map((v) => (
            <g key={v}>
              <line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} strokeDasharray={Math.abs(v - 1) < 1e-9 ? undefined : "2 4"} />
              <text x={M.left - 8} y={y(v)} dy="0.32em" textAnchor="end">
                {spct(v - 1, 0)}
              </text>
            </g>
          ))}
          {yearTicks(c0.t[0], c0.t[c0.t.length - 1], Math.floor(width / 90)).map((d) => (
            <text key={+d} x={x(d)} y={height - 8} textAnchor="middle">
              {d.getUTCFullYear()}
            </text>
          ))}
        </g>
        {series.map((s) => (
          <path
            key={s.label}
            d={line<number>().x((_, i) => x(dayToDate(s.curve.t[i]))).y((v) => y(v)).curve(curveMonotoneX)(s.curve.v)!}
            fill="none"
            stroke={s.color}
            strokeWidth={s.width ?? 2.5}
            strokeDasharray={s.dashed ? "7 5" : undefined}
          />
        ))}
        {ends.map(({ s, y: ly }) => (
          <text key={s.label} x={width - M.right + 10} y={ly} dy="0.32em" style={{ fill: s.color, fontWeight: 600 }} className="num">
            {s.label} {spct(s.curve.v[s.curve.v.length - 1] - 1, 0)}
          </text>
        ))}
      </svg>
    </div>
  );
}
