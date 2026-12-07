/// <reference lib="webworker" />
import { runAudit, type AuditConfig } from "./engine/audit";
import { fromRaw, parseCsv, synthetic } from "./engine/data";
import type { RawSeries } from "./engine/types";

export type MarketInput =
  | { kind: "raw"; raw: RawSeries }
  | { kind: "synthetic"; preset: "noise" | "trend" | "revert"; seed: number }
  | { kind: "csv"; text: string; name: string };

export type WorkerRequest = { id: number; market: MarketInput; cfg: Partial<AuditConfig> };

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { id, market, cfg } = e.data;
  try {
    const series =
      market.kind === "raw"
        ? fromRaw(market.raw)
        : market.kind === "csv"
          ? parseCsv(market.text, market.name)
          : synthetic({
              seed: market.seed,
              trend: market.preset === "trend" ? 0.25 : 0,
              reversion: market.preset === "revert" ? 0.2 : 0,
            });
    let last = 0;
    const result = runAudit(series, cfg, (f, msg) => {
      const now = Date.now();
      if (now - last > 60 || f === 1) {
        last = now;
        self.postMessage({ id, type: "progress", f, msg });
      }
    });
    self.postMessage({ id, type: "done", result });
  } catch (err) {
    self.postMessage({ id, type: "error", message: (err as Error).message });
  }
};
