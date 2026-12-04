// Two fast-check tiers (§11.2, §18.1): fast (200 runs) for pre-commit/CI, deep (20,000) nightly.
import fc from "fast-check";

const deep = process.env.FC_TIER === "deep";
fc.configureGlobal({
  numRuns: deep ? 20_000 : 200,
  ...(process.env.FC_SEED ? { seed: Number(process.env.FC_SEED) } : {}),
  ...(process.env.FC_PATH ? { path: process.env.FC_PATH } : {}),
});
