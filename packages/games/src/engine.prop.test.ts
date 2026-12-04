// Validates: FR-ENGINE-001, FR-ENGINE-004, FR-ENGINE-005, FR-ENGINE-006, FR-ENGINE-011, FR-ENGINE-012, P-ENGINE-a, P-ENGINE-b, P-ENGINE-c, P-ENGINE-d, P-ENGINE-g
import type { RoomKind, RoomStatus } from "@sd/contracts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkRoomInvariants, createRoom, isTerminalStatus, maxMoves, project, reduceRoom, reduceRoomAt } from "./engine";
import type { RoomEvent, RoomState } from "./engine";
import {
  ALL_KINDS,
  DAY,
  HOUR,
  PLAYABLE_KINDS,
  T0,
  activeRoom,
  at,
  ctx0,
  deepFreeze,
  envFactory,
  playRandom,
  resolveStep,
  rngOf,
  scriptArb,
} from "./testkit";
import type { ScriptStep } from "./testkit";
import { setAt } from "./types";
import type { Seat } from "./types";

const kindArb = fc.constantFrom(...PLAYABLE_KINDS);
const seats: readonly Seat[] = [0, 1];

describe("Sealed Envelope engine properties", () => {
  it("P-ENGINE-a: no projection for seat X contains seat Y's content for (round, phase) before both sealed it (E2E games)", () => {
    for (const kind of ["since_we_last_spoke", "remember_when"] as const) {
      fc.assert(
        fc.property(scriptArb(), fc.constantFrom<"none" | "abandon" | "expire">("none", "abandon", "expire"), (script, ending) => {
          let s: RoomState = activeRoom(kind);
          const { make, slots } = envFactory();
          const accepted = new Set<string>();
          const sealedBy = new Map<string, Set<Seat>>();
          const check = (state: RoomState) => {
            for (const viewer of seats) {
              const json = JSON.stringify(project(state, viewer));
              for (const [ct, slot] of slots) {
                if (slot.seat === viewer) continue;
                const released = accepted.has(ct) && sealedBy.get(`${slot.round}|${slot.phase}`)?.size === 2;
                if (!released) expect(json.includes(ct)).toBe(false);
              }
            }
          };
          for (const st of script) {
            const step = resolveStep(s, st, make);
            if (!step) continue;
            const r = reduceRoom(s, { type: "move", ...step }, ctx0);
            if (!r.ok) continue;
            if (step.move.type === "seal") {
              accepted.add(step.move.env.ct);
              const key = `${step.move.round}|${step.move.phase}`;
              sealedBy.set(key, new Set([...(sealedBy.get(key) ?? []), step.seat]));
            }
            s = r.state;
            check(s);
          }
          // The rule holds after the room ends too (abandoned / expired rooms never leak sealed content).
          const end = ending === "abandon" ? reduceRoom(s, { type: "abandon", seat: 0 }, ctx0) : ending === "expire" ? reduceRoom(s, { type: "expire" }, at(7 * DAY)) : null;
          if (end?.ok) check(end.state);
        }),
      );
    }
  });

  it("P-ENGINE-a: in Trick or Treat the other seat's current choice is invisible until both chose", () => {
    fc.assert(
      fc.property(scriptArb(), (script) => {
        let s: RoomState = activeRoom("trick_or_treat");
        const { make } = envFactory();
        for (const st of script) {
          const step = resolveStep(s, st, make);
          if (!step) continue;
          const r = reduceRoom(s, { type: "move", ...step }, ctx0);
          if (!r.ok) continue;
          s = r.state;
          if (s.kind !== "trick_or_treat") return;
          const g = s.game;
          for (const x of seats) {
            const y: Seat = x === 0 ? 1 : 0;
            const both = g.sealed[0] && g.sealed[1];
            expect(project(s, x).theirs === null).toBe(!both);
            if (g.sealed[y] && !g.sealed[x]) {
              // Flip Y's hidden choice: X's projection must not change (indistinguishable).
              const idx = g.round - 1;
              const flipped: RoomState = {
                ...s,
                game: {
                  ...g,
                  choices: g.choices.map((p, i) => (i === idx ? setAt(p, y, p[y] === "treat" ? "trick" : "treat") : p)),
                },
              };
              expect(project(flipped, x)).toEqual(project(s, x));
            }
          }
        }
      }),
    );
  });

  it("P-ENGINE-b: every accepted move increments version by exactly 1; a stale version never changes state", () => {
    const staleArb = fc.array(fc.oneof(fc.constant(0), fc.integer({ min: -3, max: 3 })), { minLength: 120, maxLength: 120 });
    fc.assert(
      fc.property(kindArb, scriptArb(), staleArb, (kind, script, offsets) => {
        let s: RoomState = activeRoom(kind);
        const { make } = envFactory();
        script.forEach((st, i) => {
          deepFreeze(s);
          const before = JSON.stringify(s);
          const step = resolveStep(s, st, make);
          if (!step) return;
          const ev: RoomEvent = { type: "move", ...step };
          const off = offsets[i] ?? 0;
          if (off !== 0) {
            expect(reduceRoomAt(s, s.version + off, ev, ctx0)).toEqual({ ok: false, code: "version_conflict" });
            expect(JSON.stringify(s)).toBe(before);
            return;
          }
          const r = reduceRoomAt(s, s.version, ev, ctx0);
          expect(JSON.stringify(s)).toBe(before); // never mutated, accepted or not
          if (!r.ok) return;
          expect(r.state.version).toBe(s.version + 1);
          // A concurrent second client that read the same version is refused.
          const other = resolveStep(s, { ...st, seat: st.seat === 0 ? 1 : 0 }, make);
          if (other) expect(reduceRoomAt(r.state, s.version, { type: "move", ...other }, ctx0)).toEqual({ ok: false, code: "version_conflict" });
          s = r.state;
        });
      }),
    );
  });

  it("P-ENGINE-c: the reducer never reaches a state its game's invariants forbid", () => {
    const eventArb = fc.oneof(
      { arbitrary: scriptArb(1).map((xs) => ({ kind: "step" as const, step: xs[0] })), weight: 20 },
      { arbitrary: fc.constantFrom<Seat>(0, 1).map((seat) => ({ kind: "abandon" as const, seat })), weight: 1 },
      { arbitrary: fc.constant({ kind: "expire" as const }), weight: 1 },
    );
    fc.assert(
      fc.property(fc.constantFrom(...ALL_KINDS), fc.boolean(), fc.array(eventArb, { maxLength: 100, size: "max" }), (kind, seated, events) => {
        let s: RoomState = createRoom(kind, { now: T0, seed: "inv", bothSeated: seated });
        if (!seated) s = (reduceRoom(s, { type: "join", seat: 1 }, ctx0) as { state: RoomState }).state;
        expect(checkRoomInvariants(s)).toEqual([]);
        const { make } = envFactory();
        for (const e of events) {
          let r;
          if (e.kind === "step") {
            const step = e.step ? resolveStep(s, e.step, make) : null;
            if (!step) continue;
            r = reduceRoom(s, { type: "move", ...step }, ctx0);
          } else if (e.kind === "abandon") r = reduceRoom(s, { type: "abandon", seat: e.seat }, ctx0);
          else r = reduceRoom(s, { type: "expire" }, at(7 * DAY));
          if (r.ok) s = r.state;
          expect(checkRoomInvariants(s)).toEqual([]);
        }
      }),
    );
  });

  it("P-ENGINE-d: every game reaches finished within its maximum number of moves", () => {
    fc.assert(
      fc.property(kindArb, fc.integer(), fc.string({ maxLength: 12 }), (kind, seed, roomSeed) => {
        const { state, moves, stuck } = playRandom(kind, rngOf(seed), roomSeed || "seed");
        expect(stuck).toBe(false);
        expect(state.status).toBe("finished");
        expect(moves).toBeLessThanOrEqual(maxMoves(kind));
      }),
    );
  });
});

// ---------- P-ENGINE-g: model-based lifecycle test ----------

type Model = { status: RoomStatus; version: number; joined1: boolean; t: number };
type Real = { state: RoomState; t: number };
const TTL = 7 * DAY;
const expiredAt = (t: number) => t >= TTL;

/** Every command asserts the model's expectation, then keeps model and real state in step. */
function unchangedIfTerminal(m: Model, before: string, r: Real, ok: boolean) {
  if (isTerminalStatus(m.status)) {
    expect(ok).toBe(false);
    expect(JSON.stringify(r.state)).toBe(before);
  }
}
function adopt(m: Model, r: Real, next: RoomState) {
  expect(next.version).toBe(m.version + 1);
  m.version = next.version;
  m.status = next.status;
  m.joined1 = next.seatsJoined[1];
  r.state = next;
}

class JoinCmd implements fc.Command<Model, Real> {
  constructor(readonly seat: Seat) {}
  check = () => true;
  run(m: Model, r: Real) {
    const before = JSON.stringify(r.state);
    const res = reduceRoom(r.state, { type: "join", seat: this.seat }, at(r.t));
    if (this.seat === 0) expect(res).toEqual({ ok: false, code: "own_room" });
    else if (m.joined1) expect(res).toEqual({ ok: false, code: "room_full" });
    else if (m.status !== "waiting" || expiredAt(r.t)) expect(res).toEqual({ ok: false, code: "room_expired" });
    else expect(res.ok).toBe(true);
    unchangedIfTerminal(m, before, r, res.ok);
    if (res.ok) adopt(m, r, res.state);
  }
  toString = () => `join(${this.seat})`;
}
class MoveCmd implements fc.Command<Model, Real> {
  constructor(readonly step: ScriptStep) {}
  check = () => true;
  run(m: Model, r: Real) {
    const before = JSON.stringify(r.state);
    const step = resolveStep(r.state, this.step, envFactory().make, at(r.t));
    if (!step) return;
    const res = reduceRoom(r.state, { type: "move", ...step }, at(r.t));
    if (m.status === "waiting") expect(res.ok).toBe(false);
    if (m.status === "active" && expiredAt(r.t)) expect(res).toEqual({ ok: false, code: "room_expired" });
    unchangedIfTerminal(m, before, r, res.ok);
    if (res.ok) adopt(m, r, res.state);
  }
  toString = () => `move(${JSON.stringify(this.step)})`;
}
class AbandonCmd implements fc.Command<Model, Real> {
  constructor(readonly seat: Seat) {}
  check = () => true;
  run(m: Model, r: Real) {
    const before = JSON.stringify(r.state);
    const res = reduceRoom(r.state, { type: "abandon", seat: this.seat }, at(r.t));
    const canAbandon = !isTerminalStatus(m.status) && !expiredAt(r.t) && (this.seat === 0 || m.joined1);
    expect(res.ok).toBe(canAbandon);
    unchangedIfTerminal(m, before, r, res.ok);
    if (res.ok) {
      expect(res.state.status).toBe("abandoned");
      adopt(m, r, res.state);
    }
  }
  toString = () => `abandon(${this.seat})`;
}
class ExpireCmd implements fc.Command<Model, Real> {
  check = () => true;
  run(m: Model, r: Real) {
    const before = JSON.stringify(r.state);
    const res = reduceRoom(r.state, { type: "expire" }, at(r.t));
    expect(res.ok).toBe(!isTerminalStatus(m.status) && expiredAt(r.t));
    unchangedIfTerminal(m, before, r, res.ok);
    if (res.ok) adopt(m, r, res.state);
  }
  toString = () => "expire";
}
class ClaimCmd implements fc.Command<Model, Real> {
  constructor(readonly seat: Seat) {}
  check = () => true;
  run(m: Model, r: Real) {
    const before = JSON.stringify(r.state);
    const res = reduceRoom(r.state, { type: "claim_forfeit", seat: this.seat }, at(r.t));
    unchangedIfTerminal(m, before, r, res.ok);
    if (res.ok) {
      expect([res.state.status, res.state.winnerSeat, res.state.mode]).toEqual(["finished", this.seat, "alternating_turns"]);
      adopt(m, r, res.state);
    }
  }
  toString = () => `claim(${this.seat})`;
}
class AdvanceCmd implements fc.Command<Model, Real> {
  constructor(readonly ms: number) {}
  check = () => true;
  run(m: Model, r: Real) {
    m.t += this.ms;
    r.t += this.ms;
  }
  toString = () => `advance(${this.ms})`;
}

describe("P-ENGINE-g (model-based)", () => {
  it("finished, abandoned and expired are terminal; third joiners get room_full; creators get own_room", () => {
    const seatArb = fc.constantFrom<Seat>(0, 1);
    const cmds = [
      seatArb.map((s) => new JoinCmd(s)),
      scriptArb(1).filter((xs) => xs.length === 1).map((xs) => new MoveCmd(xs[0] as ScriptStep)),
      scriptArb(1).filter((xs) => xs.length === 1).map((xs) => new MoveCmd(xs[0] as ScriptStep)),
      scriptArb(1).filter((xs) => xs.length === 1).map((xs) => new MoveCmd(xs[0] as ScriptStep)),
      seatArb.map((s) => new AbandonCmd(s)),
      fc.constant(new ExpireCmd()),
      seatArb.map((s) => new ClaimCmd(s)),
      fc.constantFrom(HOUR, 30 * HOUR, 73 * HOUR, 3 * DAY).map((ms) => new AdvanceCmd(ms)),
    ];
    fc.assert(
      fc.property(fc.constantFrom<RoomKind>(...ALL_KINDS), fc.boolean(), fc.commands(cmds, { maxCommands: 60 }), (kind, seated, commands) => {
        const state = createRoom(kind, { now: T0, seed: "g", bothSeated: seated });
        const setup = () => ({
          model: { status: state.status, version: 0, joined1: seated, t: 0 } as Model,
          real: { state, t: 0 } as Real,
        });
        fc.modelRun(setup, commands);
      }),
    );
  });
});
