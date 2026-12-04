// Flash limiter (FR-TAPE-006, WCAG 2.3.1; property P-TAPE-a).
//
// Glitch events (tracking-band bursts, noise spikes) are the only things on the tape that could
// read as a flash. Every one goes through this limiter, which admits at most `maxFlashes` events in
// any closed window of `windowMs` (default: 3 in any 1 s). Events that would exceed the budget are
// dropped, never delayed, so a dropped glitch can't bunch up later.
//
// Pure and dependency-free so the property test can drive it with arbitrary event streams.

export interface FlashBudget {
  /** Maximum admitted events in any window. */
  readonly maxFlashes: number;
  /** Window length in milliseconds (closed interval: [t − windowMs, t]). */
  readonly windowMs: number;
}

export const FLASH_BUDGET: FlashBudget = { maxFlashes: 3, windowMs: 1000 };

/**
 * Stateful limiter for runtime use: call `tryAdmit(performance.now())` before every glitch.
 * Admits `t` iff fewer than `maxFlashes` admitted events lie in [t − windowMs, t].
 * Timestamps that go backwards (clock skew) are refused, which keeps the guarantee intact.
 */
export class FlashLimiter {
  private readonly admitted: number[] = [];
  private last = Number.NEGATIVE_INFINITY;

  constructor(private readonly budget: FlashBudget = FLASH_BUDGET) {
    if (!(budget.maxFlashes >= 0) || !(budget.windowMs >= 0)) {
      throw new RangeError("FlashBudget needs maxFlashes >= 0 and windowMs >= 0");
    }
  }

  tryAdmit(t: number): boolean {
    if (!Number.isFinite(t) || t < this.last) return false;
    const floor = t - this.budget.windowMs;
    while (this.admitted.length > 0 && (this.admitted[0] as number) < floor) this.admitted.shift();
    if (this.admitted.length >= this.budget.maxFlashes) return false;
    this.admitted.push(t);
    this.last = t;
    return true;
  }

  reset(): void {
    this.admitted.length = 0;
    this.last = Number.NEGATIVE_INFINITY;
  }
}

/**
 * Pure: given a stream of glitch-event timestamps (ms, any order), returns the admitted subset in
 * time order. Greedy earliest-first, so an event is dropped only when the budget is already full.
 */
export function admitFlashes(timestamps: readonly number[], budget: FlashBudget = FLASH_BUDGET): number[] {
  const limiter = new FlashLimiter(budget);
  const sorted = timestamps.filter((t) => Number.isFinite(t)).sort((a, b) => a - b);
  return sorted.filter((t) => limiter.tryAdmit(t));
}

/** The largest number of events inside any closed window [a, a + windowMs]. */
export function maxInAnyWindow(sortedTimestamps: readonly number[], windowMs: number): number {
  let best = 0;
  let lo = 0;
  for (let hi = 0; hi < sortedTimestamps.length; hi++) {
    const t = sortedTimestamps[hi] as number;
    while ((sortedTimestamps[lo] as number) < t - windowMs) lo++;
    best = Math.max(best, hi - lo + 1);
  }
  return best;
}
