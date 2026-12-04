// Curse Lab worker: runs @sd/chain-sim's browser-safe `simulate()` off the main thread (2,000 runs can take seconds).
import { simulate, type SimParams, type SimSummary } from "@sd/chain-sim";

export type SimJob = { id: number; params: Partial<SimParams> };
export type SimResult =
  { id: number; ok: true; summary: SimSummary } | { id: number; ok: false; message: string };

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<SimJob>) => void) | null;
  postMessage: (m: SimResult) => void;
};

ctx.onmessage = (e) => {
  const { id, params } = e.data;
  try {
    ctx.postMessage({ id, ok: true, summary: simulate(params) });
  } catch (err) {
    ctx.postMessage({
      id,
      ok: false,
      message: err instanceof Error ? err.message : "simulation failed",
    });
  }
};
