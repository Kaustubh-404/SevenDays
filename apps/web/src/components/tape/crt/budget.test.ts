// Validates: FR-TAPE-012, FR-TAPE-005
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CRT_BUDGET_MS, crtEligible, startWithin, type CrtGate } from "./budget";

const gate = (over: Partial<CrtGate> = {}): CrtGate => ({
  flag: true,
  playing: true,
  videoDriven: true,
  calm: false,
  reducedMotion: false,
  fellBack: false,
  ...over,
});

describe("crtEligible", () => {
  it("runs only behind the flag, after INSERT TAPE, over the playing baked video", () => {
    expect(crtEligible(gate())).toBe(true);
    expect(crtEligible(gate({ flag: false }))).toBe(false);
    expect(crtEligible(gate({ playing: false }))).toBe(false);
    expect(crtEligible(gate({ videoDriven: false }))).toBe(false);
  });
  it("never runs under Calm tape or reduced motion, and never retries after a fallback", () => {
    expect(crtEligible(gate({ calm: true }))).toBe(false);
    expect(crtEligible(gate({ reducedMotion: true }))).toBe(false);
    expect(crtEligible(gate({ fellBack: true }))).toBe(false);
  });
});

describe("startWithin (the 2 s budget)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const handle = () => ({ destroy: vi.fn() });
  const later = <T,>(ms: number, v: T) => new Promise<T>((res) => setTimeout(() => res(v), ms));

  it("uses a 2 s budget", () => {
    expect(CRT_BUDGET_MS).toBe(2000);
  });

  it("settles with the value when the start finishes in time", async () => {
    const h = handle();
    const p = startWithin(() => later(500, h), CRT_BUDGET_MS);
    await vi.advanceTimersByTimeAsync(500);
    await expect(p).resolves.toEqual({ ok: true, value: h });
    expect(h.destroy).not.toHaveBeenCalled();
  });

  it("falls back at the deadline, aborts the start, and destroys a value that arrives late", async () => {
    const h = handle();
    let seen: AbortSignal | null = null;
    const p = startWithin((signal) => {
      seen = signal;
      return later(2500, h);
    }, CRT_BUDGET_MS);
    await vi.advanceTimersByTimeAsync(CRT_BUDGET_MS);
    await expect(p).resolves.toMatchObject({ ok: false, reason: "timeout" });
    expect(seen!.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(h.destroy).toHaveBeenCalledTimes(1);
  });

  it("falls back when the start throws or rejects (no WebGL, a failed import)", async () => {
    await expect(
      startWithin(() => {
        throw new Error("no webgl");
      }, CRT_BUDGET_MS),
    ).resolves.toMatchObject({ ok: false, reason: "error" });
    await expect(startWithin(() => Promise.reject(new Error("chunk failed")), CRT_BUDGET_MS)).resolves.toMatchObject({
      ok: false,
      reason: "error",
    });
  });

  it("stops when the caller aborts (tape ended, calm switched on) and cleans up a late value", async () => {
    const h = handle();
    const ctrl = new AbortController();
    const p = startWithin(() => later(800, h), CRT_BUDGET_MS, { signal: ctrl.signal });
    await vi.advanceTimersByTimeAsync(100);
    ctrl.abort();
    await expect(p).resolves.toMatchObject({ ok: false, reason: "aborted" });
    await vi.advanceTimersByTimeAsync(700);
    expect(h.destroy).toHaveBeenCalledTimes(1);
  });

  it("never starts when already aborted", async () => {
    const start = vi.fn(() => Promise.resolve(handle()));
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(startWithin(start, CRT_BUDGET_MS, { signal: ctrl.signal })).resolves.toMatchObject({ reason: "aborted" });
    expect(start).not.toHaveBeenCalled();
  });
});
