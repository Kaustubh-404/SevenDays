// Validates: FR-ENGINE-007, FR-G-SWLS-002, P-PRIV-e
import type { Move } from "@sd/contracts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CIPHERTEXT_MAX_CHARS, encryptPayload, generateRoomKey, importRoomKey } from "./crypto";
import type { SealPhase } from "./crypto";
import { reduceRoom } from "./engine";
import type { RoomState } from "./engine";
import { AnswerPayload, MarkPayload } from "./rememberWhen";
import { WritePayload } from "./sinceWeLastSpoke";
import { activeRoom, ctx0 } from "./testkit";
import type { Seat } from "./types";

// Plaintext with a space (never present in base64url or in any state key/enum) so a leak is detectable.
const textArb = fc.oneof(
  fc.stringMatching(/^[A-Za-z]{2,12} [A-Za-z]{2,20}( [a-z]{1,10})?$/),
  fc.constantFrom("मैंने गोवा में सर्फ़िंग सीखी", "Maine Goa mein surfing seekhi", "I met a celebrity 🎃 once"),
);
const tripleArb = fc.uniqueArray(textArb, { minLength: 3, maxLength: 3, selector: (s) => s.toLowerCase() });
const ROOM = "c0ffee00-1111-4222-8333-944455556666";

/** Walk a value and return every string leaf with its key path. */
function stringLeaves(x: unknown, path: string[] = []): Array<{ path: string[]; value: string }> {
  if (typeof x === "string") return [{ path, value: x }];
  if (Array.isArray(x)) return x.flatMap((v, i) => stringLeaves(v, [...path, String(i)]));
  if (x && typeof x === "object") return Object.entries(x).flatMap(([k, v]) => stringLeaves(v, [...path, k]));
  return [];
}
const ALLOWED_STRING_KEYS = new Set(["iv", "ct", "phase", "seed", "deck", "kind", "mode", "status", "createdAt", "expiresAt", "startedAt", "lastMoveAt", "finishedAt", "endReason"]);

describe("P-PRIV-e: server-stored state for catch-up games holds only ciphertext and flags", () => {
  it("random SWLS / RW games never store plaintext in the room state or the move log", async () => {
    const key = await importRoomKey(generateRoomKey());
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom("since_we_last_spoke" as const, "remember_when" as const),
        fc.tuple(tripleArb, tripleArb),
        fc.tuple(fc.constantFrom<0 | 1 | 2>(0, 1, 2), fc.constantFrom<0 | 1 | 2>(0, 1, 2)),
        fc.array(fc.constantFrom<0 | 1>(0, 1), { minLength: 4, maxLength: 4 }),
        async (kind, texts, fibs, order) => {
          let s: RoomState = activeRoom(kind, { seed: ROOM });
          const log: Move[] = [];
          const plaintexts = texts.flat();
          const seal = async (seat: Seat, phase: SealPhase, round: number, payload: unknown) => {
            const env = await encryptPayload(key, payload, { roomId: ROOM, round, phase, seat });
            expect(env.ct.length).toBeLessThanOrEqual(CIPHERTEXT_MAX_CHARS);
            const move: Move = { type: "seal", phase, round, env };
            const r = reduceRoom(s, { type: "move", seat, move }, ctx0);
            if (!r.ok) throw new Error(r.code);
            s = r.state;
            log.push(move);
          };
          const seatOrder = (i: number): Seat[] => ((order[i] ?? 0) === 0 ? [0, 1] : [1, 0]);
          if (kind === "since_we_last_spoke") {
            for (const seat of seatOrder(0)) await seal(seat, "write", 1, WritePayload.parse({ statements: texts[seat], fib: fibs[seat] }));
            for (const seat of seatOrder(1)) await seal(seat, "guess", 1, { guess: fibs[seat === 0 ? 1 : 0] });
          } else {
            for (let round = 1; round <= 3; round++) {
              for (const seat of seatOrder(round % 4)) await seal(seat, "answer", round, AnswerPayload.parse({ answers: texts[seat] }));
              for (const seat of seatOrder((round + 1) % 4)) await seal(seat, "mark", round, MarkPayload.parse({ marks: ["same", "close", "never"] }));
            }
            for (const seat of seatOrder(3)) await seal(seat, "deeper", 3, { deeper: true });
          }
          const stored = JSON.stringify(s);
          const moves = JSON.stringify(log);
          for (const p of plaintexts) {
            expect(stored.includes(p)).toBe(false);
            expect(moves.includes(p)).toBe(false);
          }
          // Structural: every string in the stored state is an envelope field, an enum, a timestamp, the seed or a prompt id.
          for (const leaf of stringLeaves(s)) {
            const key2 = leaf.path.at(-1) ?? "";
            const isPromptId = leaf.path.includes("promptIds") && /^rw\.[a-z]+\.\d\d$/.test(leaf.value);
            expect(ALLOWED_STRING_KEYS.has(key2) || isPromptId).toBe(true);
          }
        },
      ),
    );
  });
});
