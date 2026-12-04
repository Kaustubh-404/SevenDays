// Pure helpers for the optional CRT pass (FR-TAPE-012): when it may run, and the 2 s start budget. No Pixi here, so
// TapePlayer can import this without pulling WebGL code into the first-load bundle.

/** FR-TAPE-012: Pixi must have initialised and drawn its first frame within this time, or the baked video stays. */
export const CRT_BUDGET_MS = 2000;

export type CrtGate = {
  /** The `pixi` feature flag (lib/flags.ts). */
  flag: boolean;
  /** INSERT TAPE was tapped and the tape is playing. */
  playing: boolean;
  /** The baked video drives playback (not calm, not the offline loop, no video error). */
  videoDriven: boolean;
  /** Calm tape preference (FR-TAPE-005). */
  calm: boolean;
  /** `prefers-reduced-motion: reduce`, even when Calm tape was switched off (FR-TAPE-005). */
  reducedMotion: boolean;
  /** A previous attempt in this player fell back: never retry, the baked video stays. */
  fellBack: boolean;
};

/** The CRT pass is decoration over a playing baked video, never under Calm tape or reduced motion. */
export function crtEligible(g: CrtGate): boolean {
  return g.flag && g.playing && g.videoDriven && !g.calm && !g.reducedMotion && !g.fellBack;
}

export type Disposable = { destroy(): void };
export type BudgetResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: "timeout" | "error" | "aborted"; error?: unknown };

type Timers = {
  set: (fn: () => void, ms: number) => unknown;
  clear: (id: unknown) => void;
};
const realTimers: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

function safeDestroy(v: Disposable | null | undefined): void {
  try {
    v?.destroy();
  } catch {
    // a failed teardown must never surface: the baked video is already showing
  }
}

/**
 * Runs `start` and settles with its value only if it resolves within `ms`. On timeout, error or `signal` abort the
 * signal passed to `start` is aborted (so it can stop early) and a value that still arrives later is destroyed at once:
 * a slow start can never take over the screen after the fallback. Never rejects.
 */
export function startWithin<T extends Disposable>(
  start: (signal: AbortSignal) => Promise<T>,
  ms: number,
  opts: { signal?: AbortSignal; timers?: Timers } = {},
): Promise<BudgetResult<T>> {
  const timers = opts.timers ?? realTimers;
  const inner = new AbortController();
  return new Promise<BudgetResult<T>>((resolve) => {
    let settled = false;
    let timer: unknown = null;
    const onAbort = () => settle({ ok: false, reason: "aborted" });
    const settle = (r: BudgetResult<T>): boolean => {
      if (settled) return false;
      settled = true;
      if (timer !== null) timers.clear(timer);
      opts.signal?.removeEventListener("abort", onAbort);
      if (!r.ok) inner.abort();
      resolve(r);
      return true;
    };
    if (opts.signal?.aborted) {
      settle({ ok: false, reason: "aborted" });
      return;
    }
    opts.signal?.addEventListener("abort", onAbort, { once: true });
    timer = timers.set(() => settle({ ok: false, reason: "timeout" }), ms);
    let p: Promise<T>;
    try {
      p = start(inner.signal);
    } catch (error) {
      settle({ ok: false, reason: "error", error });
      return;
    }
    p.then(
      (value) => {
        if (!settle({ ok: true, value })) safeDestroy(value);
      },
      (error: unknown) => {
        settle({ ok: false, reason: "error", error });
      },
    );
  });
}
