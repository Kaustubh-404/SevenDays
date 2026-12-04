// Validates: FR-ENGINE-010, P-ENGINE-f
import type { Move, RoomKind } from "@sd/contracts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createBotSeat, planToMove } from "./bot";
import type { BotView } from "./bot";
import type { EnvelopeAad } from "./crypto";
import { createRoom, reduceRoom, seatsToAct } from "./engine";
import type { RoomState } from "./engine";
import { promptIdsFor } from "./rememberWhen";
import { createRng } from "./rng";
import type { WritePayload } from "./sinceWeLastSpoke";
import { T0, ctx0, fakeEnv, legalMoves } from "./testkit";
import type { DeckChoice, Envelope, Seat } from "./types";

type Transcript = Array<{ seat: Seat; move: Move }>;

/**
 * A Demo Ghost game: seat 1 is Kavya (BotSeat), seat 0 a scripted "human". Plaintext is sealed with a deterministic
 * fake sealer so the transcript can be replayed byte for byte.
 */
function botGame(kind: RoomKind, seedRoom: string, seedBot: number, seedHuman: number, deck: DeckChoice): { final: RoomState; transcript: Transcript } {
  let state: RoomState = createRoom(kind, { now: T0, seed: seedRoom, bothSeated: true, deck });
  const plain = new Map<string, unknown>();
  const seal = (payload: unknown, aad: Omit<EnvelopeAad, "roomId">): Envelope => {
    const marker = `${aad.seat}|${aad.round}|${aad.phase}`;
    plain.set(marker, payload);
    return fakeEnv(`${marker}|${JSON.stringify(payload)}`.slice(0, 900));
  };
  const kavya = createBotSeat(kind, { seat: 1, rng: createRng(seedBot), deck });
  const humanRng = createRng(seedHuman);
  const humanBrain = createBotSeat(kind, { seat: 0, rng: createRng(seedHuman + 1), deck });
  const transcript: Transcript = [];
  const viewFor = (seat: Seat): BotView => {
    if (state.kind === "since_we_last_spoke") {
      const theirs = plain.get(`${seat === 0 ? 1 : 0}|${state.game.round}|write`) as WritePayload | undefined;
      return { theirWrite: theirs ?? null };
    }
    if (state.kind === "remember_when" && state.game.round === 4) return { promptIds: promptIdsFor(seedRoom, 4, true, deck) };
    return {};
  };
  const humanMove = (): Move | null => {
    if (state.kind === "coffin_drop" || state.kind === "trick_or_treat") {
      const legal = legalMoves(state, 0, ctx0);
      return legal.length > 0 ? humanRng.pick(legal) : null;
    }
    const plan = humanBrain.plan(state, viewFor(0));
    if (plan) return planToMove(plan, 0, seal);
    if (state.kind === "since_we_last_spoke" && state.game.phase === "reveal" && !state.game.ready[0]) {
      return humanRng.chance(0.4) && state.game.round < 3 ? { type: "next_round" } : { type: "finish" };
    }
    if (state.kind === "remember_when" && (state.game.phase === "deeper" || state.game.round === 4)) return { type: "finish" };
    return null;
  };
  for (let steps = 0; state.status === "active" && steps < 400; steps++) {
    const owe = seatsToAct(state);
    const botFirst = owe.includes(1) && (!owe.includes(0) || humanRng.chance(0.5));
    let seat: Seat = 0;
    let move: Move | null = null;
    if (botFirst) {
      const plan = kavya.plan(state, viewFor(1));
      if (plan) {
        seat = 1;
        move = planToMove(plan, 1, seal);
      }
    }
    if (!move) move = humanMove();
    if (!move) {
      const plan = kavya.plan(state, viewFor(1));
      if (!plan) break;
      seat = 1;
      move = planToMove(plan, 1, seal);
    }
    const r = reduceRoom(state, { type: "move", seat, move }, ctx0);
    if (!r.ok) throw new Error(`${seat} ${move.type}: ${r.code}`); // the bot's moves pass the same rules
    transcript.push({ seat, move });
    state = r.state;
  }
  return { final: state, transcript };
}

describe("Bot parity", () => {
  it("P-ENGINE-f: a bot game and a two-human game with the same inputs reach the same final state", () => {
    fc.assert(
      fc.property(
        fc.constantFrom<RoomKind>("since_we_last_spoke", "remember_when", "coffin_drop", "trick_or_treat"),
        fc.string({ minLength: 1, maxLength: 10 }),
        fc.integer(),
        fc.integer(),
        fc.constantFrom<DeckChoice>("in", "us", "mixed"),
        (kind, roomSeed, botSeed, humanSeed, deck) => {
          const { final, transcript } = botGame(kind, roomSeed, botSeed, humanSeed, deck);
          expect(final.status).toBe("finished");
          // Two humans typing exactly the same moves through the same reducer.
          let replay: RoomState = createRoom(kind, { now: T0, seed: roomSeed, bothSeated: true, deck });
          for (const { seat, move } of transcript) {
            const r = reduceRoom(replay, { type: "move", seat, move }, ctx0);
            if (!r.ok) throw new Error(r.code);
            replay = r.state;
          }
          expect(replay).toEqual(final);
          // And the bot is deterministic for a seed.
          expect(botGame(kind, roomSeed, botSeed, humanSeed, deck).transcript).toEqual(transcript);
        },
      ),
    );
  });
});
