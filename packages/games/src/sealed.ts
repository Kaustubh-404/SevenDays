// Helpers shared by the sealed-round games (Since We Last Spoke, Remember When).
import { CipherEnvelope, containsPii } from "@sd/contracts";
import { z } from "zod";
import type { Pair, ReportedScores, Seat } from "./types";

export const isEnvelope = (x: unknown): x is CipherEnvelope => CipherEnvelope.safeParse(x).success;

export const FibIndex = z.union([z.literal(0), z.literal(1), z.literal(2)]);
export type FibIndex = z.infer<typeof FibIndex>;

/** Collapse whitespace and case for "distinct" checks. */
export const normaliseForCompare = (s: string): string => s.trim().replace(/\s+/g, " ").toLowerCase();

/** A free-text field: trimmed, length-bounded, no phone numbers, emails or links (copy-lint, §9.3). */
export function freeText(min: number, max: number) {
  return z
    .string()
    .trim()
    .min(min, { message: `At least ${min} characters` })
    .max(max, { message: `At most ${max} characters` })
    .refine((s) => !containsPii(s), { message: "No phone numbers, emails or links" });
}

export const distinctTriple = (xs: readonly string[]): boolean =>
  new Set(xs.map(normaliseForCompare)).size === xs.length;

/** A client's scores report: each seat 0..max. */
export function validScores(scores: readonly number[], max: number): scores is Pair<number> {
  return (
    scores.length === 2 && scores.every((n) => Number.isInteger(n) && n >= 0 && n <= max)
  );
}

export function reportedFor(reported: Pair<ReportedScores>, seat: Seat): ReportedScores {
  return reported[seat];
}

/** Scores both clients agree on, or the only one reported. Disagreeing reports give no scores. */
export function agreedScores(reported: Pair<ReportedScores>): Pair<number> | null {
  const [a, b] = reported;
  if (a && b) {
    if (a.round !== b.round) return a.round > b.round ? a.scores : b.scores;
    return a.scores[0] === b.scores[0] && a.scores[1] === b.scores[1] ? a.scores : null;
  }
  return a?.scores ?? b?.scores ?? null;
}
