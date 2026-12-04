// Validates: FR-G-TRACK-001, FR-G-TRACK-002, P-GAME-track-b
import { describe, expect, it } from "vitest";
import { deckItem } from "./decks";
import { createRoom, persistsMoves, reduceRoom } from "./engine";
import { T0, at } from "./testkit";
import {
  LOCK_HOLD_MS,
  TAPE_TIME_LIMIT_MS,
  createSession,
  frameQuestionFor,
  lockDetector,
  maxDriftSpeed,
  project,
  sessionReduce,
  targetAt,
  twoHandsKey,
  init,
} from "./tracking";
import type { TrackingEvent, TrackingSession } from "./tracking";

function feed(s: TrackingSession, events: TrackingEvent[]) {
  const effects = [];
  for (const e of events) {
    const r = sessionReduce(s, e);
    s = r.state;
    effects.push(...r.effects);
  }
  return { s, effects };
}
/** Samples that sit exactly on the moving target. */
const onTarget = (s: TrackingSession, from: number, to: number, every = 50): TrackingEvent[] => {
  const out: TrackingEvent[] = [];
  for (let t = from; t <= to; t += every) {
    const p = targetAt(s.seed, s.tape, t - (s.tapeStartedAt ?? 0));
    out.push({ type: "sample", t, h: p.h, v: p.v });
  }
  return out;
};

describe("Tracking target drift", () => {
  it("stays on the dial and drifts faster on each tape", () => {
    for (const tape of [1, 2, 3] as const) {
      for (let t = 0; t < 30_000; t += 777) {
        const p = targetAt("seed", tape, t);
        expect(p.h).toBeGreaterThanOrEqual(0);
        expect(p.v).toBeLessThanOrEqual(100);
      }
    }
    expect(maxDriftSpeed(1)).toBeLessThan(maxDriftSpeed(2));
    expect(maxDriftSpeed(2)).toBeLessThan(maxDriftSpeed(3));
    expect(targetAt("seed", 2, 1234)).toEqual(targetAt("seed", 2, 1234));
  });
});

describe("lock detector", () => {
  const target = { h: 50, v: 50 };
  it("fires after 1.5 s continuously inside the window, once", () => {
    let s = lockDetector.initial();
    let fired = 0;
    for (let t = 0; t <= 2000; t += 100) {
      const r = lockDetector.step(s, { t, h: 52, v: 47, target });
      s = r.state;
      if (r.fired) {
        fired++;
        expect(t).toBe(LOCK_HOLD_MS);
      }
    }
    expect(fired).toBe(1);
    expect(s.locked).toBe(true);
  });
  it("restarts the clock when either dial leaves the window and ignores out-of-order samples", () => {
    let s = lockDetector.initial();
    s = lockDetector.step(s, { t: 0, h: 50, v: 50, target }).state;
    s = lockDetector.step(s, { t: 1000, h: 50, v: 70, target }).state;
    expect(s.inSince).toBeNull();
    s = lockDetector.step(s, { t: 1100, h: 50, v: 50, target }).state;
    expect(lockDetector.step(s, { t: 2500, h: 50, v: 50, target }).fired).toBe(false);
    expect(lockDetector.step(s, { t: 2600, h: 50, v: 50, target }).fired).toBe(true);
    expect(lockDetector.step(s, { t: 500, h: 50, v: 50, target }).state).toBe(s);
  });
});

describe("timekeeper session", () => {
  it("locks each tape, reveals a frame question and finishes after 3 tapes", () => {
    let s = createSession({ seed: "room-t", deck: "in" });
    const start = feed(s, [{ type: "start", t: 0 }]);
    s = start.s;
    const one = feed(s, onTarget(s, 0, 2000));
    expect(one.effects[0]?.kind).toBe("locked");
    const q = one.effects[0];
    if (q?.kind === "locked") expect(deckItem(q.questionId)?.group).toBe("light");
    s = feed(one.s, [{ type: "next_tape", t: 3000 }]).s;
    expect(s.tape).toBe(2);
    s = feed(s, onTarget(s, 3000, 5000)).s;
    s = feed(s, [{ type: "next_tape", t: 6000 }]).s;
    s = feed(s, onTarget(s, 6000, 8000)).s;
    const done = feed(s, [{ type: "next_tape", t: 9000 }]);
    expect(done.effects).toEqual([{ kind: "done", locked: 3 }]);
    expect(done.s.status).toBe("done");
  });

  it("misses a tape after the timer in normal mode, never in practice mode", () => {
    const normal = feed(createSession({ seed: "x" }), [{ type: "start", t: 0 }, { type: "tick", t: TAPE_TIME_LIMIT_MS + 1 }]);
    expect(normal.effects).toEqual([{ kind: "missed", tape: 1 }]);
    const practice = feed(createSession({ seed: "x", practice: true }), [{ type: "start", t: 0 }, { type: "tick", t: 10 * TAPE_TIME_LIMIT_MS }]);
    expect(practice.effects).toEqual([]);
    expect(practice.s.status).toBe("tracking");
  });

  it("shows deeper questions on tape 3 only when opted in", () => {
    expect(deckItem(frameQuestionFor("r", 3, "mixed", true))?.group).toBe("deep");
    expect(deckItem(frameQuestionFor("r", 3, "mixed", false))?.group).toBe("catch");
    expect(frameQuestionFor("r", 3, "mixed", false)).not.toBe(frameQuestionFor("r", 2, "mixed", false));
  });
});

describe("realtime room (P-GAME-track-b)", () => {
  it("never accepts a stored move; only its lifecycle changes", () => {
    const room = createRoom("tracking", { now: T0, seed: "t", bothSeated: true, practice: true });
    expect(persistsMoves("tracking")).toBe(false);
    for (const move of [{ type: "finish" }, { type: "drop", column: 2 }, { type: "next_round" }] as const) {
      expect(reduceRoom(room, { type: "move", seat: 0, move }, at(0))).toEqual({ ok: false, code: "illegal_move" });
    }
    const ended = reduceRoom(room, { type: "end_session", seat: 0 }, at(1000));
    expect(ended.ok && ended.state.status === "finished" && ended.state.version === 1).toBe(true);
    expect(project(init(), 1)).toMatchObject({ yours: { dial: "vertical" }, theirs: { dial: "horizontal" } });
  });

  it("maps two-hands keys (A/D horizontal, ←/→ vertical)", () => {
    expect(twoHandsKey("a")).toEqual({ seat: 0, delta: -1 });
    expect(twoHandsKey("D")).toEqual({ seat: 0, delta: 1 });
    expect(twoHandsKey("ArrowLeft")).toEqual({ seat: 1, delta: -1 });
    expect(twoHandsKey("x")).toBeNull();
  });
});
