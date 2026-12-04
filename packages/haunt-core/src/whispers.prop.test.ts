// Validates: FR-WHISPER-001, FR-WHISPER-002, FR-BOND-002, FR-BOND-003, FR-SUMMON-001,
// FR-SUMMON-007, P-BOND-g
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { bondReducer } from "./bonds";
import { summonReducer } from "./summons";
import { dedupeKey, whisperDedupe } from "./whispers";
import type { DedupeInput } from "./whispers";

const T0 = Date.UTC(2026, 11, 2, 10, 0, 0);
const DAY = 86_400_000;
const PLAYERS = ["p-a", "p-b", "p-c", "p-d"] as const;
const playerArb = fc.constantFrom(...PLAYERS);
const idArb = fc.constantFrom("x1", "x2", "x3");

const dedupeInputArb: fc.Arbitrary<DedupeInput> = fc.oneof(
  idArb.map((bondId) => ({ kind: "bond_request", bondId }) as const),
  idArb.map((bondId) => ({ kind: "bond_formed", bondId }) as const),
  fc
    .tuple(idArb, fc.integer({ min: 0, max: 3 }))
    .map(([roomId, version]) => ({ kind: "your_turn", roomId, version }) as const),
  idArb.map((roomId) => ({ kind: "game_finished", roomId }) as const),
  idArb.map((polaroidId) => ({ kind: "polaroid_tagged", polaroidId }) as const),
  fc
    .tuple(idArb, fc.integer({ min: 0, max: 3 }))
    .map(([polaroidId, h]) => ({ kind: "reaction", polaroidId, at: new Date(T0 + h * 3_600_000) }) as const),
  fc
    .tuple(idArb, fc.integer({ min: 0, max: 3 }))
    .map(([summonId, rise]) => ({ kind: "summon_new", summonId, rise }) as const),
  idArb.map((summonId) => ({ kind: "summon_confirmed", summonId }) as const),
  fc
    .tuple(idArb, fc.integer({ min: 1, max: 3 }))
    .map(([bondId, entry]) => ({ kind: "candle_flickering", bondId, entry }) as const),
  fc
    .tuple(idArb, fc.constantFrom(1 as const, 3 as const, 6 as const))
    .map(([nodeId, day]) => ({ kind: "curse_reminder", nodeId, day }) as const),
  idArb.map((ghostLinkId) => ({ kind: "ghost_lit", ghostLinkId }) as const),
);

describe("P-BOND-g: whispers are keyed by (recipient, kind, subject_id, bucket)", () => {
  it("two whispers share a key exactly when they share the tuple", () => {
    fc.assert(
      fc.property(
        playerArb,
        playerArb,
        dedupeInputArb,
        dedupeInputArb,
        (toX, toY, inputX, inputY) => {
          const x = whisperDedupe(toX, inputX);
          const y = whisperDedupe(toY, inputY);
          const sameTuple =
            x.recipient === y.recipient &&
            x.kind === y.kind &&
            x.subjectId === y.subjectId &&
            x.bucket === y.bucket;
          expect(x.key === y.key).toBe(sameTuple);
          expect(x.key).toBe(dedupeKey(x.recipient, x.kind, x.subjectId, x.bucket));
        },
      ),
    );
  });

  it("delivering the same whisper twice leaves one row", () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(playerArb, dedupeInputArb), { maxLength: 20 }),
        (deliveries) => {
          const inbox = new Map<string, { recipient: string; kind: string }>();
          for (const [recipient, input] of deliveries) {
            const d = whisperDedupe(recipient, input);
            inbox.set(d.key, { recipient: d.recipient, kind: d.kind });
          }
          const tuples = new Set(
            deliveries.map(([recipient, input]) => {
              const d = whisperDedupe(recipient, input);
              return `${d.recipient}|${d.kind}|${d.subjectId}|${d.bucket}`;
            }),
          );
          expect(inbox.size).toBe(tuples.size);
        },
      ),
    );
  });
});

describe("P-BOND-g: a whisper only ever goes to someone the event concerns", () => {
  it("bond effects address only the two members, and requests only the addressee", () => {
    fc.assert(
      fc.property(playerArb, playerArb, fc.boolean(), (from, to, accept) => {
        fc.pre(from !== to);
        const requested = bondReducer(
          null,
          { type: "request", from, to, origin: "handle_request" },
          { now: new Date(T0), bondId: "bond-1" },
        );
        expect(requested.ok).toBe(true);
        if (!requested.ok || requested.state === null) return;
        for (const effect of requested.effects) {
          expect(effect.kind).toBe("whisper");
          if (effect.kind === "whisper") {
            // FR-BOND-002: the addressee, never the requester.
            expect(effect.to).toBe(to);
            expect(effect.whisperKind).toBe("bond_request");
          }
        }

        const responded = bondReducer(
          requested.state,
          { type: "respond", by: to, accept },
          { now: new Date(T0 + DAY), bondId: "bond-1" },
        );
        expect(responded.ok).toBe(true);
        if (!responded.ok) return;
        const recipients = responded.effects
          .filter((e) => e.kind === "whisper")
          .map((e) => (e.kind === "whisper" ? e.to : ""));
        if (accept) {
          // FR-BOND-003: both members, nobody else.
          expect(new Set(recipients)).toEqual(new Set([from, to]));
        } else {
          // FR-BOND-004: a decline notifies no one.
          expect(recipients).toEqual([]);
        }
      }),
    );
  });

  it("summon effects address only members", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.constantFrom("p-b", "p-c", "p-d"), { minLength: 1, maxLength: 3 }),
        (invitees) => {
          const creator = "p-a";
          const created = summonReducer(
            null,
            {
              type: "create",
              creator,
              kind: "call",
              title: "Séance call",
              inviteeIds: invitees,
              activeBondIdsOfCreator: invitees,
              options: [
                { id: "opt-1", startsAt: new Date(T0 + 3 * DAY) },
                { id: "opt-2", startsAt: new Date(T0 + 4 * DAY) },
              ],
              tz: "Asia/Kolkata",
            },
            { now: new Date(T0), summonId: "sum-1" },
          );
          expect(created.ok).toBe(true);
          if (!created.ok) return;
          const members = created.state.members;

          // On creation: the invitees only.
          const invited = created.effects
            .filter((e) => e.kind === "whisper")
            .map((e) => (e.kind === "whisper" ? e.to : ""));
          expect(new Set(invited)).toEqual(new Set(invitees));
          expect(invited).not.toContain(creator);

          // On a rise: every member, the creator included (§8.9 step 5).
          const risen = summonReducer(
            created.state,
            { type: "rise" },
            { now: new Date(T0 + 7 * DAY), summonId: "sum-1" },
          );
          expect(risen.ok).toBe(true);
          if (!risen.ok) return;
          const raised = risen.effects
            .filter((e) => e.kind === "whisper")
            .map((e) => (e.kind === "whisper" ? e.to : ""));
          expect(new Set(raised)).toEqual(new Set(members));
          for (const effect of risen.effects) {
            if (effect.kind === "whisper") {
              expect(effect.whisperKind).toBe("summon_new");
              expect(effect.payload).toEqual({ rise: 1 });
            }
          }
        },
      ),
    );
  });
});
