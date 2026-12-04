// Small seeded PRNG (mulberry32) and a string hash (FNV-1a + murmur3 finaliser).
// Bots, prompt selection and tests take an injected Rng; nothing here reads a global random source or the clock.

/** 32-bit unsigned hash of a string. Deterministic across platforms. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform integer in [0, n). n ≥ 1. */
  int(n: number): number;
  /** Uniform integer in [lo, hi] (inclusive). */
  between(lo: number, hi: number): number;
  /** true with probability p. */
  chance(p: number): boolean;
  /** Uniform element of a non-empty array. */
  pick<T>(xs: readonly T[]): T;
  /** Element chosen with the given non-negative weights (same length as xs). */
  weighted<T>(xs: readonly T[], weights: readonly number[]): T;
  /** A new array with the elements shuffled (Fisher–Yates). */
  shuffle<T>(xs: readonly T[]): T[];
}

/** mulberry32 seeded from a number or a string. */
export function createRng(seed: number | string): Rng {
  let a = (typeof seed === "string" ? hashString(seed) : seed >>> 0) || 0x9e3779b9;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number): number => Math.floor(next() * Math.max(1, Math.floor(n)));
  const pick = <T>(xs: readonly T[]): T => {
    if (xs.length === 0) throw new Error("rng.pick: empty array");
    return xs[int(xs.length)] as T;
  };
  return {
    next,
    int,
    between: (lo, hi) => lo + int(hi - lo + 1),
    chance: (p) => next() < p,
    pick,
    weighted: <T>(xs: readonly T[], weights: readonly number[]): T => {
      const total = weights.reduce((s, w) => s + Math.max(0, w), 0);
      if (xs.length === 0 || total <= 0) return pick(xs);
      let r = next() * total;
      for (let i = 0; i < xs.length; i++) {
        r -= Math.max(0, weights[i] ?? 0);
        if (r < 0) return xs[i] as T;
      }
      return xs[xs.length - 1] as T;
    },
    shuffle: <T>(xs: readonly T[]): T[] => {
      const out = [...xs];
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(i + 1);
        const tmp = out[i] as T;
        out[i] = out[j] as T;
        out[j] = tmp;
      }
      return out;
    },
  };
}
