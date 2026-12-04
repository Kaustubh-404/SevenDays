"use client";
// One round of Since We Last Spoke against Kavya, entirely in the browser (§17.3 beat 6, FR-ENGINE-010): the same
// @sd/games room reducer a real game uses, real AES-GCM envelopes with a throwaway key, and Kavya's bot seat
// (her 12 pre-written sets). Nothing here talks to /api/rooms.
import {
  GuessPayload,
  WritePayload,
  createBotSeat,
  createRng,
  createRoom,
  decryptPayload,
  encryptPayload,
  generateRoomKey,
  importRoomKey,
  planToMoveAsync,
  reduceRoom,
  scoreSwls,
  type RoomState,
} from "@sd/games";
import type { Lang } from "@sd/contracts";

type Fib = 0 | 1 | 2;

/**
 * The visitor's pre-filled fib (strings `my_1…3`): "I finally learned to swim this summer" sits in the middle and is as
 * ordinary as the two truths, so none of them trips Kavya's "too good to be true" keywords (@sd/games
 * EXTREME_KEYWORDS) and she guesses at random: the round can go either way (ui-brief §6 SWLS, task 7.4).
 */
export const DEMO_MY_FIB: Fib = 1;

export type SwlsRound = {
  mine: WritePayload;
  kavya: WritePayload;
  kavyaGuess: Fib;
  /** Kavya's "thinking" time from her bot plan (ms, clamped for the demo's budget). */
  thinkMs: number;
  /** Seal the visitor's guess; returns both scores (visitor, Kavya). */
  guess: (pick: Fib) => Promise<{ scores: [number, number] }>;
};

function must(r: ReturnType<typeof reduceRoom>): RoomState {
  if (!r.ok) throw new Error(`demo game rejected a move: ${r.code}`);
  return r.state;
}

export async function startSwlsRound(
  statements: [string, string, string],
  fib: Fib,
  lang: Lang,
): Promise<SwlsRound> {
  const now = new Date();
  const roomId = `demo-${crypto.randomUUID()}`;
  let room: RoomState = createRoom("since_we_last_spoke", { now, seed: roomId, bothSeated: true });
  const key = await importRoomKey(generateRoomKey());
  const seal = (
    payload: unknown,
    aad: { round: number; phase: "write" | "guess" | "answer" | "mark" | "deeper"; seat: 0 | 1 },
  ) => encryptPayload(key, payload, { ...aad, roomId });

  // Seat 0: the visitor's pre-filled statements.
  const mine = WritePayload.parse({ statements, fib });
  room = must(
    reduceRoom(
      room,
      {
        type: "move",
        seat: 0,
        move: {
          type: "seal",
          phase: "write",
          round: 1,
          env: await seal(mine, { round: 1, phase: "write", seat: 0 }),
        },
      },
      { now },
    ),
  );

  // Seat 1: Kavya writes one of her sets.
  const bot = createBotSeat("since_we_last_spoke", { seat: 1, rng: createRng(roomId), lang });
  const writePlan = bot.plan(room);
  if (!writePlan) throw new Error("Kavya had nothing to write");
  room = must(
    reduceRoom(
      room,
      { type: "move", seat: 1, move: await planToMoveAsync(writePlan, 1, seal) },
      { now },
    ),
  );
  if (room.kind !== "since_we_last_spoke") throw new Error("wrong room");

  // Both sealed: her envelope is released to us; decrypt it like a real client would.
  const env = room.game.envelopes.write[1];
  if (!env) throw new Error("missing envelope");
  const kavya = WritePayload.parse(
    await decryptPayload(key, env, { roomId, round: 1, phase: "write", seat: 1 }),
  );

  // Kavya guesses from the visitor's (decrypted) statements.
  const guessPlan = bot.plan(room, { theirWrite: mine });
  if (!guessPlan || guessPlan.kind !== "seal") throw new Error("Kavya had nothing to guess");
  const kavyaGuess = GuessPayload.parse(guessPlan.payload).guess;
  room = must(
    reduceRoom(
      room,
      { type: "move", seat: 1, move: await planToMoveAsync(guessPlan, 1, seal) },
      { now },
    ),
  );

  let current = room;
  return {
    mine,
    kavya,
    kavyaGuess,
    thinkMs: Math.max(500, Math.min(900, writePlan.delayMs)),
    async guess(pick) {
      const g = GuessPayload.parse({ guess: pick });
      current = must(
        reduceRoom(
          current,
          {
            type: "move",
            seat: 0,
            move: {
              type: "seal",
              phase: "guess",
              round: 1,
              env: await seal(g, { round: 1, phase: "guess", seat: 0 }),
            },
          },
          { now: new Date() },
        ),
      );
      const s = scoreSwls([mine, kavya], [g, { guess: kavyaGuess }]);
      return { scores: [s[0], s[1]] };
    },
  };
}
