import { useCallback, useEffect, useRef, useState } from "react";
import type { AuditConfig, AuditResult } from "./engine/audit";
import type { MarketInput } from "./worker";

type State =
  | { status: "idle" }
  | { status: "running"; f: number; msg: string }
  | { status: "done"; result: AuditResult; runId: number }
  | { status: "error"; message: string };

/** Runs audits in a Web Worker so the page stays responsive while 10,000+ backtests run. */
export function useAudit() {
  const worker = useRef<Worker | null>(null);
  const seq = useRef(0);
  const [state, setState] = useState<State>({ status: "idle" });
  const last = useRef<AuditResult | null>(null);

  useEffect(() => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.onmessage = (e) => {
      const d = e.data;
      if (d.id !== seq.current) return;
      if (d.type === "progress") setState({ status: "running", f: d.f, msg: d.msg });
      else if (d.type === "done") {
        last.current = d.result;
        setState({ status: "done", result: d.result, runId: d.id });
      } else if (d.type === "error") setState({ status: "error", message: d.message });
    };
    return () => w.terminate();
  }, []);

  const run = useCallback((market: MarketInput, cfg: Partial<AuditConfig>) => {
    const id = ++seq.current;
    setState({ status: "running", f: 0, msg: "Starting" });
    worker.current?.postMessage({ id, market, cfg });
  }, []);

  return { state, run, last: last.current };
}
