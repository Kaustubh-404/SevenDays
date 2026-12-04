// Kavya (DEMO GHOST · bot): client-only Demo Ghost strategies (§9.1, §9.3–§9.7, FR-ENGINE-010).
// Pure functions with an injected Rng. The BotSeat adapter produces moves for the SAME reducers a human uses
// (P-ENGINE-f): a bot game is just a two-seat game where one seat's moves come from here.
import type { Lang, Move, ReducerResult, RoomKind } from "@sd/contracts";
import * as coffin from "./coffinDrop";
import type { CoffinState } from "./coffinDrop";
import type { EnvelopeAad, SealPhase } from "./crypto";
import { deckFor, textFor } from "./decks";
import type { DeckItem } from "./decks";
import { reduceRoom } from "./engine";
import type { EngineCtx, RoomState } from "./engine";
import type { AnswerPayload, DeeperPayload, MarkPayload, MarkValue, PromptTriple } from "./rememberWhen";
import type { Rng } from "./rng";
import { SWLS_MAX_ROUNDS, WritePayload } from "./sinceWeLastSpoke";
import type { GuessPayload } from "./sinceWeLastSpoke";
import type { Hint } from "./tracking";
import { DIAL_MAX, DIAL_MIN } from "./tracking";
import { revealedRounds } from "./trickOrTreat";
import type { Choice, TotRevealed } from "./trickOrTreat";
import { otherSeat } from "./types";
import type { DeckChoice, Envelope, GameEffect, Seat } from "./types";

/** Always shown next to her name (FR-ENGINE-010). Costume: Lantern Wisp (decision #1). */
export const KAVYA = { name: "Kavya", label: "DEMO GHOST · bot", costumeId: "diya_spirit" } as const;

// ---------- think delays ----------

/** "Thinking" delay per game (ms): SWLS/RW 400–1200, Coffin 600–900, ToT 500–900, Tracking a fixed 400 ms lag. */
export const THINK_MS: Record<RoomKind, [number, number]> = {
  since_we_last_spoke: [400, 1200],
  remember_when: [400, 1200],
  coffin_drop: [600, 900],
  trick_or_treat: [500, 900],
  tracking: [400, 400],
};
export function thinkDelayMs(kind: RoomKind, rng: Rng): number {
  const [lo, hi] = THINK_MS[kind];
  return rng.between(lo, hi);
}

// ---------- Since We Last Spoke ----------

export type KavyaSwlsSet = { id: string; locale: DeckItem["locale"]; statements: [DeckItem, DeckItem, DeckItem]; fib: 0 | 1 | 2 };

/** Kavya's 12 pre-written sets (bot-kavya.json, groups `set.NN`; the fib carries the `fib` tag). */
export function kavyaSwlsSets(deck: DeckChoice = "mixed"): KavyaSwlsSet[] {
  const items = deckFor("since_we_last_spoke", deck, { bot: true }).filter((it) => it.group.startsWith("set."));
  const groups = new Map<string, DeckItem[]>();
  for (const it of items) groups.set(it.group, [...(groups.get(it.group) ?? []), it]);
  const sets: KavyaSwlsSet[] = [];
  for (const [group, its] of [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (its.length !== 3) continue;
    const fib = its.findIndex((it) => (it.tags ?? []).includes("fib"));
    if (fib < 0) continue;
    const [a, b, c] = its as [DeckItem, DeckItem, DeckItem];
    sets.push({ id: group, locale: a.locale, statements: [a, b, c], fib: fib as 0 | 1 | 2 });
  }
  return sets;
}

/** Pick one of the 12 sets and write it (validated like a human's payload). */
export function kavyaSwlsWrite(rng: Rng, deck: DeckChoice = "mixed", lang: Lang = "en"): { setId: string; payload: WritePayload } {
  const sets = kavyaSwlsSets(deck);
  const set = rng.pick(sets.length > 0 ? sets : kavyaSwlsSets("mixed"));
  const payload = WritePayload.parse({
    statements: set.statements.map((it) => textFor(it, lang)),
    fib: set.fib,
  });
  return { setId: set.id, payload };
}

/** Keywords that make a statement sound "too good to be true" (§9.3 bot strategy). */
export const EXTREME_KEYWORDS = [
  "famous",
  "tv",
  "million",
  "marathon",
  "celebrity",
  "skydiv",
  "reality show",
  "award",
  "viral",
  "lottery",
  "olympic",
  "won ",
  "met ",
  "shark",
  "bungee",
  "everest",
  "movie",
  "film",
  "record",
] as const;

export const extremeness = (s: string): number => {
  const t = ` ${s.toLowerCase()} `;
  return EXTREME_KEYWORDS.reduce((n, k) => n + (t.includes(k) ? 1 : 0), 0);
};

/** Guess the statement with the most extreme keywords; ties and "none" are random. */
export function kavyaSwlsGuess(rng: Rng, theirStatements: readonly [string, string, string]): GuessPayload {
  const scores = theirStatements.map(extremeness);
  const best = Math.max(...scores);
  const top = ([0, 1, 2] as const).filter((i) => scores[i] === best);
  return { guess: best > 0 ? rng.pick(top) : rng.pick([0, 1, 2] as const) };
}

// ---------- Remember When ----------

/** Kavya's marks: close 50 %, never 30 %, same 20 %. */
export const KAVYA_MARK_WEIGHTS: Record<MarkValue, number> = { close: 0.5, never: 0.3, same: 0.2 };

export function kavyaRwMarks(rng: Rng): MarkPayload {
  const vals: MarkValue[] = ["close", "never", "same"];
  const w = vals.map((v) => KAVYA_MARK_WEIGHTS[v]);
  return { marks: [rng.weighted(vals, w), rng.weighted(vals, w), rng.weighted(vals, w)] };
}

/** Deliberately "slightly off" answers: a prompt-specific one when we wrote it, else a generic one (no repeats). */
export function kavyaRwAnswers(
  rng: Rng,
  promptIds: readonly string[] | null,
  deck: DeckChoice = "mixed",
  lang: Lang = "en",
): AnswerPayload {
  const pool = deckFor("remember_when", deck, { bot: true, group: "off_answer" });
  const all = pool.length > 0 ? pool : deckFor("remember_when", "mixed", { bot: true, group: "off_answer" });
  const generic = all.filter((it) => (it.tags ?? []).includes("generic"));
  const used = new Set<string>();
  const answerFor = (pid: string | undefined): string => {
    const specific = pid ? all.filter((it) => (it.tags ?? []).includes(`prompt:${pid}`) && !used.has(it.id)) : [];
    const src = specific.length > 0 ? specific : generic.filter((it) => !used.has(it.id));
    const item = rng.pick(src.length > 0 ? src : all);
    used.add(item.id);
    return textFor(item, lang);
  };
  return { answers: [answerFor(promptIds?.[0]), answerFor(promptIds?.[1]), answerFor(promptIds?.[2])] };
}

/** Kavya always says yes; the human's choice decides whether the Tender round happens. */
export const kavyaRwDeeper = (): DeeperPayload => ({ deeper: true });

// ---------- Coffin Drop ----------

export type CoffinBotReason = "win" | "block" | "sleepy" | "scored";
export const KAVYA_SLEEPY = 0.2;
const CENTRE_WEIGHT = [0, 1, 2, 3, 2, 1, 0] as const;

/**
 * 1. win now; 2. block the opponent's immediate win; 3. 20 % a random legal move ("Kavya is a bit sleepy");
 * 4. otherwise centre-weighted scoring that avoids columns giving the opponent a win on top.
 */
export function kavyaCoffinMove(g: CoffinState, seat: Seat, rng: Rng): { column: number; reason: CoffinBotReason } {
  const legal = coffin.legalColumns(g);
  if (legal.length === 0) throw new Error("No legal column");
  const opp = otherSeat(seat);
  const win = legal.find((c) => coffin.winsByDropping(g.board, c, seat));
  if (win !== undefined) return { column: win, reason: "win" };
  const block = legal.find((c) => coffin.winsByDropping(g.board, c, opp));
  if (block !== undefined) return { column: block, reason: "block" };
  if (rng.chance(KAVYA_SLEEPY)) return { column: rng.pick(legal), reason: "sleepy" };
  const scoreOf = (c: number): number => {
    let s: number = CENTRE_WEIGHT[c] ?? 0;
    const r = coffin.landingRow(g.board, c);
    const after = coffin.cloneBoard(g.board);
    (after[r] as coffin.Cell[])[c] = seat;
    if (coffin.winsByDropping(after, c, opp)) s -= 100; // gives them a win on top
    return s;
  };
  const scored = legal.map((c) => ({ c, s: scoreOf(c) }));
  const best = Math.max(...scored.map((x) => x.s));
  return { column: rng.pick(scored.filter((x) => x.s === best).map((x) => x.c)), reason: "scored" };
}

// ---------- Trick or Treat ----------

export const KAVYA_FORGIVENESS = 0.1;

/** Tit-for-tat with 10 % forgiveness: Treat first, then copy your previous choice; after a Trick forgive 10 %. */
export function kavyaTotChoice(revealed: readonly TotRevealed[], botSeat: Seat, rng: Rng): { choice: Choice; forgave: boolean } {
  const last = revealed[revealed.length - 1];
  if (!last) return { choice: "treat", forgave: false };
  const theirs = last.choices[otherSeat(botSeat)];
  if (theirs === "treat") return { choice: "treat", forgave: false };
  return rng.chance(KAVYA_FORGIVENESS) ? { choice: "treat", forgave: true } : { choice: "trick", forgave: false };
}

// ---------- Tracking ----------

export const TRACK_BOT_LAG_MS = 400;
/** Dial units per ms when steering (30 units/s). */
export const TRACK_BOT_SPEED = 0.03;
export const TRACK_BOT_JITTER = 1.2;

export type TrackingBotState = { value: number; dir: -1 | 0 | 1; queue: Array<{ t: number; hint: Hint }> };
export const trackingBotInit = (value = 50): TrackingBotState => ({ value, dir: 0, queue: [] });
export const trackingBotHear = (s: TrackingBotState, hint: Hint, t: number): TrackingBotState => ({
  ...s,
  queue: [...s.queue, { t, hint }],
});

/** Steer towards the partner's quick-chat hints, applied after a 400 ms lag, with a little jitter. */
export function trackingBotStep(s: TrackingBotState, t: number, dtMs: number, rng: Rng): TrackingBotState {
  let dir = s.dir;
  const queue: TrackingBotState["queue"] = [];
  for (const h of s.queue) {
    if (h.t + TRACK_BOT_LAG_MS <= t) dir = h.hint === "left" ? -1 : h.hint === "right" ? 1 : 0;
    else queue.push(h);
  }
  const jitter = (rng.next() * 2 - 1) * TRACK_BOT_JITTER;
  const value = Math.min(DIAL_MAX, Math.max(DIAL_MIN, s.value + dir * TRACK_BOT_SPEED * dtMs + jitter));
  return { value, dir, queue };
}

// ---------- reactions and lines ----------

const REACT_GROUP: Partial<Record<RoomKind, string>> = {
  since_we_last_spoke: "react_swls",
  remember_when: "react_rw",
  trick_or_treat: "react_tot",
  tracking: "react_track",
};

/** A canned Kavya reaction for a game (optionally with a tag, e.g. "treat", "tricked", "forgive"). */
export function kavyaReaction(rng: Rng, kind: RoomKind, deck: DeckChoice = "mixed", tag?: string): DeckItem | null {
  const group = REACT_GROUP[kind];
  if (!group) return null;
  const base = deckFor(kind, deck, { bot: true, group });
  const tagged = tag ? base.filter((it) => (it.tags ?? []).includes(tag)) : base;
  const src = tagged.length > 0 ? tagged : base;
  return src.length > 0 ? rng.pick(src) : null;
}

/** Coffin Drop bot lines live in coffin.json, group "bot", tagged sleepy / block / win / think. */
export function kavyaCoffinLine(rng: Rng, reason: CoffinBotReason, deck: DeckChoice = "mixed"): DeckItem | null {
  const tag = reason === "sleepy" ? "sleepy" : reason === "block" ? "block" : reason === "win" ? "win" : "think";
  const base = deckFor("coffin_drop", deck, { group: "bot" });
  const tagged = base.filter((it) => (it.tags ?? []).includes(tag));
  const src = tagged.length > 0 ? tagged : base;
  return src.length > 0 ? rng.pick(src) : null;
}

// ---------- BotSeat adapter (P-ENGINE-f) ----------

export type BotPlan =
  | { kind: "move"; move: Move; delayMs: number; lineId?: string }
  | { kind: "seal"; phase: SealPhase; round: number; payload: unknown; delayMs: number; lineId?: string };

/** Client-side knowledge the bot may use: only what its own seat could decrypt or compute. */
export type BotView = {
  /** The human's decrypted statements (SWLS guess phase). */
  theirWrite?: WritePayload | null;
  /** Round-4 (Tender) prompt ids computed on the client from both DeeperPayloads. */
  promptIds?: PromptTriple | null;
};

export interface BotSeat {
  readonly seat: Seat;
  readonly kind: RoomKind;
  /** What Kavya does now in this state, or null if she doesn't owe a move. Call once per turn (it consumes the rng). */
  plan(state: RoomState, view?: BotView): BotPlan | null;
}

export type BotSeatOpts = { seat?: Seat; rng: Rng; deck?: DeckChoice; lang?: Lang };

export function createBotSeat(kind: RoomKind, opts: BotSeatOpts): BotSeat {
  const seat: Seat = opts.seat ?? 1;
  const { rng } = opts;
  const deck = opts.deck ?? "mixed";
  const lang = opts.lang ?? "en";
  const delay = () => thinkDelayMs(kind, rng);

  const plan = (state: RoomState, view: BotView = {}): BotPlan | null => {
    if (state.status !== "active" || state.kind !== kind) return null;
    switch (state.kind) {
      case "since_we_last_spoke": {
        const g = state.game;
        if (g.finished) return null;
        if (g.phase === "write" && !g.sealed.write[seat]) {
          return { kind: "seal", phase: "write", round: g.round, payload: kavyaSwlsWrite(rng, deck, lang).payload, delayMs: delay() };
        }
        if (g.phase === "guess" && !g.sealed.guess[seat]) {
          if (!view.theirWrite) return null;
          return { kind: "seal", phase: "guess", round: g.round, payload: kavyaSwlsGuess(rng, view.theirWrite.statements), delayMs: delay() };
        }
        if (g.phase === "reveal" && g.ready[otherSeat(seat)] && !g.ready[seat] && g.round < SWLS_MAX_ROUNDS) {
          return { kind: "move", move: { type: "next_round" }, delayMs: delay() };
        }
        return null;
      }
      case "remember_when": {
        const g = state.game;
        if (g.finished) return null;
        if (g.phase === "answer" && !g.sealed.answer[seat]) {
          const ids = g.promptIds ?? view.promptIds ?? null;
          if (!ids) return null; // Tender round not agreed: the human's client finishes the game.
          return { kind: "seal", phase: "answer", round: g.round, payload: kavyaRwAnswers(rng, ids, deck, lang), delayMs: delay() };
        }
        if ((g.phase === "reveal" || g.phase === "mark") && !g.sealed.mark[seat]) {
          return { kind: "seal", phase: "mark", round: g.round, payload: kavyaRwMarks(rng), delayMs: delay() };
        }
        if (g.phase === "deeper" && !g.sealed.deeper[seat]) {
          return { kind: "seal", phase: "deeper", round: g.round, payload: kavyaRwDeeper(), delayMs: delay() };
        }
        return null;
      }
      case "coffin_drop": {
        const g = state.game;
        if (coffin.isFinished(g) || g.turnSeat !== seat) return null;
        const { column, reason } = kavyaCoffinMove(g, seat, rng);
        const line = reason === "scored" ? null : kavyaCoffinLine(rng, reason, deck);
        return { kind: "move", move: { type: "drop", column }, delayMs: delay(), ...(line ? { lineId: line.id } : {}) };
      }
      case "trick_or_treat": {
        const g = state.game;
        if (g.finished || g.sealed[seat]) return null;
        // Only revealed rounds are read: Kavya never peeks at your sealed choice.
        const { choice, forgave } = kavyaTotChoice(revealedRounds(g), seat, rng);
        const line = forgave ? kavyaReaction(rng, kind, deck, "forgive") : null;
        return {
          kind: "move",
          move: { type: "choose", round: g.round, choice },
          delayMs: delay(),
          ...(line ? { lineId: line.id } : {}),
        };
      }
      case "tracking":
        return null; // realtime: see trackingBotStep
    }
  };
  return { seat, kind, plan };
}

/** Turn a plan into a Move. `seal` encrypts the plaintext for its slot (sync variant, e.g. tests or a demo sealer). */
export function planToMove(plan: BotPlan, seat: Seat, seal: (payload: unknown, aad: Omit<EnvelopeAad, "roomId">) => Envelope): Move {
  if (plan.kind === "move") return plan.move;
  return { type: "seal", phase: plan.phase, round: plan.round, env: seal(plan.payload, { round: plan.round, phase: plan.phase, seat }) };
}

/** Async variant for real WebCrypto (`encryptPayload`). */
export async function planToMoveAsync(
  plan: BotPlan,
  seat: Seat,
  seal: (payload: unknown, aad: Omit<EnvelopeAad, "roomId">) => Promise<Envelope>,
): Promise<Move> {
  if (plan.kind === "move") return plan.move;
  return { type: "seal", phase: plan.phase, round: plan.round, env: await seal(plan.payload, { round: plan.round, phase: plan.phase, seat }) };
}

/** Feed a bot plan to the same engine reducer a human move goes through. */
export function applyBotPlan(
  state: RoomState,
  bot: BotSeat,
  plan: BotPlan,
  ctx: EngineCtx,
  seal: (payload: unknown, aad: Omit<EnvelopeAad, "roomId">) => Envelope,
): ReducerResult<RoomState, GameEffect> {
  return reduceRoom(state, { type: "move", seat: bot.seat, move: planToMove(plan, bot.seat, seal) }, ctx);
}
