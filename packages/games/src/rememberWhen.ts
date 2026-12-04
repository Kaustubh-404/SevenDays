// Remember When (§9.5): catch-up, sealed_rounds, end-to-end encrypted.
// Rounds 1–2 draw from Warm-up + Specific, round 3 from Chaos. Before an optional Tender round 4 both seats seal
// "Go deeper? Yes/No". The server can't read that choice, so round-4 prompts are computed on the clients from the
// two decrypted DeeperPayloads: Tender prompts appear only on Yes + Yes (FR-G-RW-003, P-GAME-rw-b).
import { err, ok } from "@sd/contracts";
import type { Move, ReducerResult } from "@sd/contracts";
import { z } from "zod";
import { deckFor } from "./decks";
import type { DeckItem } from "./decks";
import { createRng, hashString } from "./rng";
import { freeText, isEnvelope, validScores } from "./sealed";
import { setAt } from "./types";
import type { DeckChoice, Envelope, GameCtx, GameProjection, Pair, ReportedScores, Seat } from "./types";

export const RW_KIND = "remember_when" as const;
export const RW_BASE_ROUNDS = 3;
export const RW_TENDER_ROUND = 4;
export const PROMPTS_PER_ROUND = 3;
export const ANSWER_MIN = 1;
export const ANSWER_MAX = 140;

export const RW_TIERS = ["warm", "spec", "chaos", "tender"] as const;
export type RwTier = (typeof RW_TIERS)[number];

// ---------- plaintext payloads (client-side validation before encryption) ----------

const Answer = freeText(ANSWER_MIN, ANSWER_MAX);
export const AnswerPayload = z.strictObject({ answers: z.tuple([Answer, Answer, Answer]) });
export type AnswerPayload = z.infer<typeof AnswerPayload>;

export const MarkValue = z.enum(["same", "close", "never"]);
export type MarkValue = z.infer<typeof MarkValue>;
export const MarkPayload = z.strictObject({ marks: z.tuple([MarkValue, MarkValue, MarkValue]) });
export type MarkPayload = z.infer<typeof MarkPayload>;

export const DeeperPayload = z.strictObject({ deeper: z.boolean() });
export type DeeperPayload = z.infer<typeof DeeperPayload>;

// ---------- pure scoring ----------

export type PairResult = "in_sync" | "close_enough" | "memory_fight";

/** Combination rule (§9.5 step 5). Symmetric: combineMarks(a, b) === combineMarks(b, a) (P-GAME-rw-c). */
export function combineMarks(a: MarkValue, b: MarkValue): PairResult {
  if (a === "never" || b === "never") return "memory_fight";
  if (a === "same" && b === "same") return "in_sync";
  return "close_enough";
}

export type RwRoundResult = { pairs: [PairResult, PairResult, PairResult]; inSync: number; fights: number[] };

export function roundResult(a: MarkPayload, b: MarkPayload): RwRoundResult {
  const pairs = [0, 1, 2].map((i) => combineMarks(a.marks[i] as MarkValue, b.marks[i] as MarkValue)) as [
    PairResult,
    PairResult,
    PairResult,
  ];
  return {
    pairs,
    inSync: pairs.filter((p) => p === "in_sync").length,
    fights: pairs.flatMap((p, i) => (p === "memory_fight" ? [i] : [])),
  };
}

/** "3/3 — your memories are in sync" … "0/3 — one of you is gaslighting 😂" (§9.5 step 6). */
export const RW_RESULT_LINES: Record<0 | 1 | 2 | 3, string> = {
  3: "3/3 — your memories are in sync",
  2: "2/3 — mostly in sync. Mostly.",
  1: "1/3 — the tape has some static",
  0: "0/3 — one of you is gaslighting 😂",
};

/** Memory Fight card line (FR-G-RW-004). Generated client-side; shows only the prompt and the two answers. */
export const memoryFightLine = (mine: string, theirs: string): string => `You say ${mine}. I say ${theirs}. Settle this.`;

// ---------- deterministic prompt selection (FR-G-RW-002) ----------

export type PromptTriple = [string, string, string];

function tierPool(tiers: readonly RwTier[], deck: DeckChoice, need: number): DeckItem[] {
  const pick = (d: DeckChoice) =>
    tiers.flatMap((t) => deckFor(RW_KIND, d, { group: t, includeOptIn: t === "tender" }));
  const pool = pick(deck);
  // Defensive: a thin locale slice falls back to the whole deck so a round always has its prompts.
  return pool.length >= need ? pool : pick("mixed");
}

function pickIds(pool: readonly DeckItem[], seedStr: string, exclude: ReadonlySet<string>): PromptTriple {
  const rng = createRng(hashString(seedStr));
  const candidates = pool.filter((it) => !exclude.has(it.id)).map((it) => it.id);
  const usable = candidates.length >= PROMPTS_PER_ROUND ? candidates : pool.map((it) => it.id);
  const chosen = rng.shuffle(usable).slice(0, PROMPTS_PER_ROUND);
  return [chosen[0] ?? "", chosen[1] ?? "", chosen[2] ?? ""];
}

/**
 * Prompt ids for a round, from `hash(roomSeed + round)` over the locale-filtered deck. Both seats compute the same
 * triple (P-GAME-rw-a). Round 4 returns Tender ids only when `deeperYes` (both seats sealed Yes); otherwise null.
 */
export function promptIdsFor(roomSeed: string, round: number, deeperYes: boolean, deck: DeckChoice): PromptTriple | null {
  if (round === 1 || round === 2) {
    const pool = tierPool(["warm", "spec"], deck, PROMPTS_PER_ROUND * 2);
    const exclude = round === 2 ? new Set(pickIds(pool, `${roomSeed}|1`, new Set())) : new Set<string>();
    return pickIds(pool, `${roomSeed}|${round}`, exclude);
  }
  if (round === 3) return pickIds(tierPool(["chaos"], deck, PROMPTS_PER_ROUND), `${roomSeed}|3`, new Set());
  if (round === RW_TENDER_ROUND && deeperYes) {
    return pickIds(tierPool(["tender"], deck, PROMPTS_PER_ROUND), `${roomSeed}|4`, new Set());
  }
  return null;
}

export const isTenderId = (id: string): boolean => id.startsWith("rw.tender.");

/** Clients decide the Tender round from the two decrypted DeeperPayloads. */
export const deeperYes = (a: DeeperPayload | null, b: DeeperPayload | null): boolean => a?.deeper === true && b?.deeper === true;

// ---------- state ----------

export type RwPhase = "answer" | "reveal" | "mark" | "deeper" | "done";
export type RwRoundRecord = {
  round: number;
  /** null for the Tender round: its prompts are computed on the clients. */
  promptIds: PromptTriple | null;
  answer: Pair<Envelope>;
  mark: Pair<Envelope>;
};
export type RwState = {
  round: number;
  phase: RwPhase;
  seed: string;
  deck: DeckChoice;
  /** Plaintext ids of our own prompts. null in the deeper phase and in round 4 (client-computed). */
  promptIds: PromptTriple | null;
  sealed: { answer: Pair<boolean>; mark: Pair<boolean>; deeper: Pair<boolean> };
  envelopes: { answer: Pair<Envelope | null>; mark: Pair<Envelope | null>; deeper: Pair<Envelope | null> };
  /** Completed rounds (both seats sealed answers and marks): fully revealed to both seats. */
  history: RwRoundRecord[];
  reported: Pair<ReportedScores>;
  finished: boolean;
};

export type RwInitOpts = { deck?: DeckChoice };

export function init(seed: string, opts: RwInitOpts = {}): RwState {
  const deck = opts.deck ?? "mixed";
  return {
    round: 1,
    phase: "answer",
    seed,
    deck,
    promptIds: promptIdsFor(seed, 1, false, deck),
    sealed: { answer: [false, false], mark: [false, false], deeper: [false, false] },
    envelopes: { answer: [null, null], mark: [null, null], deeper: [null, null] },
    history: [],
    reported: [null, null],
    finished: false,
  };
}

// ---------- reducer ----------

function completeRound(g: RwState): RwState {
  const record: RwRoundRecord = {
    round: g.round,
    promptIds: g.promptIds,
    answer: [g.envelopes.answer[0] as Envelope, g.envelopes.answer[1] as Envelope],
    mark: [g.envelopes.mark[0] as Envelope, g.envelopes.mark[1] as Envelope],
  };
  const base: RwState = {
    ...g,
    history: [...g.history, record],
    sealed: { ...g.sealed, answer: [false, false], mark: [false, false] },
    envelopes: { ...g.envelopes, answer: [null, null], mark: [null, null] },
  };
  if (g.round < RW_BASE_ROUNDS) {
    const round = g.round + 1;
    return { ...base, round, phase: "answer", promptIds: promptIdsFor(g.seed, round, false, g.deck) };
  }
  if (g.round === RW_BASE_ROUNDS) return { ...base, phase: "deeper", promptIds: null };
  return { ...base, phase: "done", promptIds: null, finished: true };
}

export function reduce(g: RwState, seat: Seat, move: Move, _ctx?: GameCtx): ReducerResult<RwState> {
  if (g.finished) return err("illegal_move");
  switch (move.type) {
    case "seal": {
      if (move.round !== g.round || !isEnvelope(move.env)) return err("illegal_move");
      const ph = move.phase;
      if (ph === "write" || ph === "guess") return err("illegal_move");
      if (ph === "answer" && g.phase !== "answer") return err("illegal_move");
      if (ph === "mark" && g.phase !== "reveal" && g.phase !== "mark") {
        return err(g.phase === "answer" ? "round_not_sealed" : "illegal_move");
      }
      if (ph === "deeper" && g.phase !== "deeper") return err("illegal_move");
      if (g.sealed[ph][seat]) return err("illegal_move");
      const sealed = { ...g.sealed, [ph]: setAt(g.sealed[ph], seat, true) };
      const envelopes = { ...g.envelopes, [ph]: setAt(g.envelopes[ph], seat, move.env) };
      const both = sealed[ph][0] && sealed[ph][1];
      const next: RwState = { ...g, sealed, envelopes };
      if (ph === "answer") return ok(both ? { ...next, phase: "reveal" } : next);
      if (ph === "mark") return ok(both ? completeRound(next) : { ...next, phase: "mark" });
      // deeper
      if (!both) return ok(next);
      return ok({ ...next, round: RW_TENDER_ROUND, phase: "answer", promptIds: null });
    }
    case "finish": {
      // Stop after round 3 ("No thanks"), or at any point of the optional Tender round (e.g. Yes + No).
      if (g.phase !== "deeper" && g.round !== RW_TENDER_ROUND) return err("illegal_move");
      return ok({ ...g, phase: "done", promptIds: null, finished: true });
    }
    case "result": {
      if (g.phase !== "deeper") return err("illegal_move");
      if (g.reported[seat]?.round === g.round) return err("illegal_move");
      const s = move.summary.scores;
      if (!validScores(s, PROMPTS_PER_ROUND * g.history.length)) return err("illegal_move");
      return ok({ ...g, reported: setAt(g.reported, seat, { round: g.round, scores: [s[0], s[1]] }) });
    }
    default:
      return err("illegal_move");
  }
}

// ---------- queries ----------

export const isFinished = (g: RwState): boolean => g.finished;
export const winnerSeat = (_g: RwState): Seat | null => null;
export const turnSeat = (_g: RwState): Seat | null => null;

export function seatsToAct(g: RwState): Seat[] {
  if (g.finished) return [];
  const owe = (b: Pair<boolean>): Seat[] => ([0, 1] as Seat[]).filter((s) => !b[s]);
  switch (g.phase) {
    case "answer":
      return owe(g.sealed.answer);
    case "reveal":
    case "mark":
      return owe(g.sealed.mark);
    case "deeper":
      return owe(g.sealed.deeper);
    default:
      return [];
  }
}

/**
 * Viewer projection.
 * public: { round, phase, deck, promptIds, tenderPending, maxRounds, sealed:{answer,mark,deeper}, history, finished, reported }
 *   history: [{ round, promptIds, answer:[Env,Env], mark:[Env,Env] }] — completed rounds, indexed by seat.
 * yours:  { answer, mark, deeper }   (Env | null each)
 * theirs: null until a sub-phase is sealed by both; then { answer? , deeper? } for the both-sealed ones.
 */
export function project(g: RwState, viewer: Seat): GameProjection {
  const them: Seat = viewer === 0 ? 1 : 0;
  const theirsObj: Record<string, unknown> = {};
  if (g.sealed.answer[0] && g.sealed.answer[1]) theirsObj.answer = g.envelopes.answer[them];
  if (g.sealed.mark[0] && g.sealed.mark[1]) theirsObj.mark = g.envelopes.mark[them];
  if (g.sealed.deeper[0] && g.sealed.deeper[1]) theirsObj.deeper = g.envelopes.deeper[them];
  return {
    phase: g.phase,
    round: g.round,
    turnSeat: null,
    public: {
      round: g.round,
      phase: g.phase,
      deck: g.deck,
      promptIds: g.promptIds,
      tenderPending: g.round === RW_TENDER_ROUND && !g.finished,
      maxRounds: RW_TENDER_ROUND,
      sealed: { answer: [...g.sealed.answer], mark: [...g.sealed.mark], deeper: [...g.sealed.deeper] },
      history: g.history.map((h) => ({ ...h })),
      finished: g.finished,
      reported: [g.reported[0], g.reported[1]],
    },
    yours: { answer: g.envelopes.answer[viewer], mark: g.envelopes.mark[viewer], deeper: g.envelopes.deeper[viewer] },
    theirs: Object.keys(theirsObj).length > 0 ? theirsObj : null,
  };
}

export function checkInvariants(g: RwState): string[] {
  const v: string[] = [];
  if (!Number.isInteger(g.round) || g.round < 1 || g.round > RW_TENDER_ROUND) v.push("round out of range");
  for (const ph of ["answer", "mark", "deeper"] as const) {
    for (const s of [0, 1] as const) {
      if (g.sealed[ph][s] !== (g.envelopes[ph][s] !== null)) v.push(`${ph}[${s}] sealed ≠ envelope presence`);
    }
  }
  const both = (b: Pair<boolean>) => b[0] && b[1];
  const any = (b: Pair<boolean>) => b[0] || b[1];
  if (g.phase === "answer" && (both(g.sealed.answer) || any(g.sealed.mark))) v.push("answer phase inconsistent");
  if ((g.phase === "reveal" || g.phase === "mark") && !both(g.sealed.answer)) v.push("mark before both answers");
  if (g.phase === "reveal" && any(g.sealed.mark)) v.push("reveal with a mark sealed");
  if (g.phase === "mark" && (!any(g.sealed.mark) || both(g.sealed.mark))) v.push("mark phase flags");
  if (g.phase === "deeper" && (g.round !== RW_BASE_ROUNDS || any(g.sealed.answer))) v.push("deeper phase misplaced");
  if (g.round < RW_TENDER_ROUND && g.phase !== "deeper" && g.phase !== "done" && any(g.sealed.deeper)) {
    v.push("deeper sealed outside deeper phase");
  }
  if (g.round === RW_TENDER_ROUND && !g.finished && !both(g.sealed.deeper)) v.push("tender round without both deeper");
  if (g.phase === "done" !== g.finished) v.push("done ⇔ finished");
  const expectedHistory = g.phase === "deeper" ? RW_BASE_ROUNDS : g.phase === "done" ? -1 : g.round - 1;
  if (expectedHistory >= 0 && g.history.length !== expectedHistory) v.push("history length");
  if (g.round <= RW_BASE_ROUNDS && (g.phase === "answer" || g.phase === "reveal" || g.phase === "mark")) {
    if (!g.promptIds) v.push("missing promptIds");
    else {
      if (new Set(g.promptIds).size !== PROMPTS_PER_ROUND) v.push("duplicate promptIds");
      if (g.promptIds.some(isTenderId)) v.push("tender prompt chosen by the server");
    }
  }
  if (g.round === RW_TENDER_ROUND && g.promptIds !== null) v.push("server picked tender prompts");
  for (const h of g.history) if (h.promptIds?.some(isTenderId)) v.push("tender prompt in server history");
  return v;
}

/** 3 rounds × (2 answers + 2 marks) + 2 deeper + 1 report per seat + round 4 (4 seals) + finish. */
export const MAX_MOVES = RW_BASE_ROUNDS * 4 + 2 + 2 + 4 + 1;
