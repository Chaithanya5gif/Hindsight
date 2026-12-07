import type { AuditResult } from "./engine/audit";
import { fmtYear, spct } from "./format";

const C = {
  paper: "#e9edf1",
  sheet: "#f7f9fb",
  ink: "#16202e",
  muted: "#5b6676",
  ghost: "#8c7cf0",
  real: "#0f7b6c",
  lie: "#d1344b",
  amber: "#b7791f",
};

/** Draws a 1200×630 report card (the size X and LinkedIn preview) and returns it as a PNG blob. */
export async function renderCard(r: AuditResult): Promise<Blob> {
  await document.fonts?.ready;
  const W = 1200, H = 630;
  const cv = document.createElement("canvas");
  cv.width = W * 2;
  cv.height = H * 2;
  const g = cv.getContext("2d")!;
  g.scale(2, 2);
  g.fillStyle = C.paper;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "#dde3ea";
  g.lineWidth = 1;
  for (let x = 0; x < W; x += 32) line(g, x, 0, x, H);
  for (let y = 0; y < H; y += 32) line(g, 0, y, W, y);

  // Panel
  g.fillStyle = C.sheet;
  round(g, 40, 40, W - 80, H - 80, 22);
  g.fill();

  const display = '"Bricolage Grotesque", Arial, sans-serif';
  const body = '"IBM Plex Sans", Arial, sans-serif';

  g.fillStyle = C.ink;
  g.font = `800 30px ${display}`;
  g.fillText("Hindsight", 80, 100);
  g.fillStyle = C.muted;
  g.font = `500 18px ${body}`;
  g.fillText(`${r.meta.name}, ${r.meta.strategy.name}, ${fmtYear(r.meta.dates.measureStart)} to ${fmtYear(r.meta.dates.vaultStart)}`, 80, 132);

  g.fillStyle = C.ink;
  g.font = `800 54px ${display}`;
  g.fillText(`Backtest said ${spct(r.stages[0].perf.cagr)}/yr.`, 80, 215);
  g.fillStyle = C.real;
  g.fillText(`Reality: ${spct(r.stages[3].perf.cagr)}/yr.`, 80, 278);

  g.fillStyle = C.muted;
  g.font = `400 20px ${body}`;
  wrap(g, r.score.verdict, 80, 322, 640, 28);

  // Mini ghost chart
  const box = { x: 80, y: 400, w: 640, h: 150 };
  const all = [...r.curves.naive.v, ...r.curves.walkForward.v].map(Math.log);
  const lo = Math.min(...all), hi = Math.max(...all);
  const X = (i: number, n: number) => box.x + (box.w * i) / (n - 1);
  const Y = (v: number) => box.y + box.h - ((Math.log(v) - lo) / (hi - lo || 1)) * box.h;
  const ghost = r.curves.naive.v, real = r.curves.walkForward.v;
  const n = Math.min(ghost.length, real.length);
  g.beginPath();
  for (let i = 0; i < n; i++) g.lineTo(X(i, n), Y(ghost[i]));
  for (let i = n - 1; i >= 0; i--) g.lineTo(X(i, n), Y(real[i]));
  g.closePath();
  g.fillStyle = "rgba(209,52,75,0.14)";
  g.fill();
  g.setLineDash([9, 6]);
  g.strokeStyle = C.ghost;
  g.lineWidth = 3;
  g.beginPath();
  for (let i = 0; i < n; i++) g.lineTo(X(i, n), Y(ghost[i]));
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = C.real;
  g.lineWidth = 3.5;
  g.beginPath();
  for (let i = 0; i < n; i++) g.lineTo(X(i, n), Y(real[i]));
  g.stroke();

  // Stamp
  const tone = r.score.grade === "A" || r.score.grade === "B" ? C.real : r.score.grade === "C" ? C.amber : C.lie;
  g.save();
  g.translate(930, 250);
  g.rotate((-6 * Math.PI) / 180);
  g.strokeStyle = tone;
  g.lineWidth = 7;
  round(g, -115, -115, 230, 230, 24);
  g.stroke();
  g.lineWidth = 2;
  round(g, -103, -103, 206, 206, 18);
  g.stroke();
  g.fillStyle = tone;
  g.textAlign = "center";
  g.font = `800 170px ${display}`;
  g.fillText(r.score.grade, 0, 55);
  g.font = `600 20px ${body}`;
  g.fillText(`${r.score.total}/100`, 0, 92);
  g.restore();

  g.fillStyle = C.ink;
  g.font = `600 19px ${body}`;
  g.textAlign = "left";
  const rows: [string, string][] = [
    ["Lost to fill timing", spct(-r.gap.lookahead)],
    ["Lost to costs", spct(-r.gap.costs)],
    ["Lost to cherry-picking", spct(-r.gap.selection)],
    ["Beats random traders", `${Math.round(r.monkey.percentile * 100)}%`],
  ];
  rows.forEach(([k, v], i) => {
    g.fillStyle = C.muted;
    g.font = `500 18px ${body}`;
    g.fillText(k, 800, 432 + i * 32);
    g.fillStyle = C.ink;
    g.font = `600 18px ${body}`;
    g.textAlign = "right";
    g.fillText(v, 1080, 432 + i * 32);
    g.textAlign = "left";
  });

  return new Promise((res) => cv.toBlob((b) => res(b!), "image/png"));
}

export function tweetText(r: AuditResult): string {
  return `My ${r.meta.strategy.name} backtest on ${r.meta.symbol} promised ${spct(r.stages[0].perf.cagr)}/yr.\nWith the hindsight removed: ${spct(r.stages[3].perf.cagr)}/yr. Grade ${r.score.grade} (${r.score.total}/100).\n\nRun yours:`;
}

function line(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(" ");
  let lineStr = "";
  for (const w of words) {
    const test = lineStr ? `${lineStr} ${w}` : w;
    if (g.measureText(test).width > maxW && lineStr) {
      g.fillText(lineStr, x, y);
      lineStr = w;
      y += lh;
    } else lineStr = test;
  }
  if (lineStr) g.fillText(lineStr, x, y);
}
