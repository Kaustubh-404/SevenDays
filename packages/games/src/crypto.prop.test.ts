// Validates: FR-ENGINE-007, P-ENGINE-e
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decryptPayload, encryptPayload, generateRoomKey, importRoomKey } from "./crypto";
import type { EnvelopeAad, SealPhase } from "./crypto";

const slotArb: fc.Arbitrary<EnvelopeAad> = fc.record({
  roomId: fc.constantFrom("room-a", "room-b", "6f1c1d2e-1111-4222-8333-944455556666"),
  round: fc.integer({ min: 1, max: 4 }),
  phase: fc.constantFrom<SealPhase>("write", "guess", "answer", "mark", "deeper"),
  seat: fc.constantFrom<0 | 1>(0, 1),
});
const same = (a: EnvelopeAad, b: EnvelopeAad) => a.roomId === b.roomId && a.round === b.round && a.phase === b.phase && a.seat === b.seat;

describe("crypto properties", () => {
  it("P-ENGINE-e: a ciphertext moved to a different (room, round, phase, seat) fails to decrypt", async () => {
    const key = await importRoomKey(generateRoomKey());
    await fc.assert(
      fc.asyncProperty(slotArb, slotArb, fc.jsonValue({ maxDepth: 2 }), async (from, to, value) => {
        const env = await encryptPayload(key, { value }, from);
        await expect(decryptPayload(key, env, from)).resolves.toEqual(JSON.parse(JSON.stringify({ value })));
        if (same(from, to)) return;
        await expect(decryptPayload(key, env, to)).rejects.toThrow();
      }),
    );
  });

  it("P-ENGINE-e: shuffled ciphertexts only open in their own slot", async () => {
    const key = await importRoomKey(generateRoomKey());
    await fc.assert(
      fc.asyncProperty(fc.uniqueArray(slotArb, { minLength: 2, maxLength: 6, selector: (s) => `${s.roomId}|${s.round}|${s.phase}|${s.seat}` }), fc.nat(), async (slotList, shift) => {
        const envs = await Promise.all(slotList.map((s, i) => encryptPayload(key, { i }, s)));
        const k = 1 + (shift % (slotList.length - 1));
        for (let i = 0; i < slotList.length; i++) {
          const target = slotList[(i + k) % slotList.length] as EnvelopeAad;
          await expect(decryptPayload(key, envs[i]!, target)).rejects.toThrow();
        }
      }),
    );
  });
});
