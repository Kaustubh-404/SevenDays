// Seeded randomness for the simulator: mulberry32 (32-bit state, period 2^32) with a splitmix-style
// seed mixer so run i of seed s gets an independent, reproducible stream; nothing here is unseeded.

/** Mixes two integers into a well-spread 32-bit seed. */
export function mixSeed(seed: number, stream: number): number {
  let z = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul((stream + 1) | 0, 0x85ebca77)) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad) >>> 0;
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97) >>> 0;
  return (z ^ (z >>> 15)) >>> 0;
}

export class Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Uniform in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  bool(p: number): boolean {
    return this.next() < p;
  }

  /** Index drawn from weights that sum to 1. */
  categorical(weights: readonly number[]): number {
    let u = this.next();
    for (let i = 0; i < weights.length; i++) {
      u -= weights[i] ?? 0;
      if (u < 0) return i;
    }
    return weights.length - 1;
  }

  /** Standard normal (Box–Muller). */
  normal(): number {
    const u1 = 1 - this.next(); // (0, 1]
    const u2 = this.next();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  /** Log-normal with the given median and 90th percentile. */
  lognormal(median: number, p90: number): number {
    const { mu, sigma } = lognormalParams(median, p90);
    return Math.exp(mu + sigma * this.normal());
  }
}

/** z for the 90th percentile of the standard normal. */
export const Z90 = 1.2815515655446004;

export function lognormalParams(median: number, p90: number): { mu: number; sigma: number } {
  const mu = Math.log(median);
  const sigma = p90 > median ? Math.log(p90 / median) / Z90 : 0;
  return { mu, sigma };
}

/** Standard normal CDF (Abramowitz & Stegun 7.1.26, |error| < 1.5e-7). */
export function normalCdf(x: number): number {
  const t = 1 / (1 + 0.3275911 * (Math.abs(x) / Math.SQRT2));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** P(X < x) for the log-normal with this median and p90. */
export function lognormalCdf(x: number, median: number, p90: number): number {
  if (x <= 0) return 0;
  const { mu, sigma } = lognormalParams(median, p90);
  if (sigma === 0) return x > median ? 1 : 0;
  return normalCdf((Math.log(x) - mu) / sigma);
}
