// Validates: FR-SUMMON-001, FR-SUMMON-003, FR-SUMMON-004, FR-SUMMON-005, FR-SUMMON-007,
// FR-SUMMON-008, FR-SUMMON-009, FR-SAFE-004,
// P-SUMMON-a, P-SUMMON-b, P-SUMMON-c, P-SUMMON-d, P-SUMMON-e
import { SUMMON_MAX_RISES } from "@sd/contracts";
import type { SummonVoteValue } from "@sd/contracts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SUMMON_TTL_MS, autoConfirmOption, isOptionPast, summonReducer } from "./summons";
import type { MemberBond, Summon, SummonEvent } from "./summons";

const CREATOR = "p-a";
const INVITEES = ["p-b", "p-c", "p-d"] as const;
const EVERYONE = [CREATOR, ...INVITEES, "p-stranger"] as const;
const T0 = Date.UTC(2026, 11, 2, 10, 0, 0);
const HOUR = 3_600_000;
const DAY = 86_400_000;

const bonds: MemberBond[] = [
  { bondId: "bond-ab", a: CREATOR, b: "p-b" },
  { bondId: "bond-ac", a: CREATOR, b: "p-c" },
  { bondId: "bond-ad", a: CREATOR, b: "p-d" },
  { bondId: "bond-bc", a: "p-b", b: "p-c" },
];

interface Ledger {
  nowMs: number;
  /** Who was a member at creation — nobody else may ever join (P-SUMMON-d). */
  everMembers: Set<string>;
  removed: Set<string>;
  nextOptionId: number;
}

interface Real {
  summon: Summon;
}

function checkInvariants(ledger: Ledger, real: Real): void {
  const summon = real.summon;
  const now = new Date(ledger.nowMs);

  // P-SUMMON-a: a confirmed summon has exactly one confirmed option, and it was a valid future
  // option when it was confirmed.
  if (summon.status === "confirmed") {
    expect(summon.confirmedOptionId).not.toBeNull();
    expect(summon.confirmedAt).not.toBeNull();
    const confirmed = summon.options.filter((o) => o.id === summon.confirmedOptionId);
    expect(confirmed).toHaveLength(1);
    const option = confirmed[0];
    const at = summon.confirmedAt;
    if (option !== undefined && at !== null) {
      expect(option.startsAt.getTime()).toBeGreaterThan(at.getTime());
    }
  } else {
    expect(summon.confirmedOptionId).toBeNull();
  }

  // P-SUMMON-b: while a summon is open, no option can be unanimously yes — auto-confirm would
  // already have fired.
  if (summon.status === "open") {
    expect(autoConfirmOption(summon, now)).toBeNull();
  }

  // P-SUMMON-c.
  expect(summon.riseCount).toBeLessThanOrEqual(SUMMON_MAX_RISES);
  if (summon.status === "expired") {
    expect(ledger.nowMs - summon.createdAt.getTime()).toBeGreaterThanOrEqual(SUMMON_TTL_MS);
  }

  // P-SUMMON-d: membership only ever shrinks, and a removed player never comes back.
  expect(summon.members.includes(CREATOR) || summon.status !== "open").toBe(true);
  for (const member of summon.members) {
    expect(ledger.everMembers.has(member)).toBe(true);
    expect(ledger.removed.has(member)).toBe(false);
  }
  if (summon.status === "open") expect(summon.members.length).toBeGreaterThan(1);

  // P-SUMMON-e: every stored vote belongs to a member.
  for (const vote of summon.votes) {
    expect(summon.members).toContain(vote.voter);
    expect(summon.options.some((o) => o.id === vote.optionId)).toBe(true);
  }
}

function step(ledger: Ledger, real: Real, event: SummonEvent): void {
  const res = summonReducer(real.summon, event, {
    now: new Date(ledger.nowMs),
    summonId: real.summon.id,
    bonds,
  });
  if (res.ok) real.summon = res.state;
  checkInvariants(ledger, real);
}

class VoteCommand implements fc.Command<Ledger, Real> {
  constructor(
    readonly voter: number,
    readonly optionIndexes: readonly number[],
    readonly values: readonly SummonVoteValue[],
  ) {}
  check(): boolean {
    return this.optionIndexes.length > 0;
  }
  run(ledger: Ledger, real: Real): void {
    const voter = EVERYONE[this.voter % EVERYONE.length] ?? CREATOR;
    const before = real.summon;
    const now = new Date(ledger.nowMs);
    const votes = this.optionIndexes.map((i, n) => ({
      optionId: before.options[i % before.options.length]?.id ?? "missing",
      value: this.values[n % this.values.length] ?? "yes",
    }));
    const unique = new Map(votes.map((v) => [v.optionId, v]));
    const res = summonReducer(
      before,
      { type: "vote", voter, votes: [...unique.values()] },
      { now, summonId: before.id, bonds },
    );

    if (!res.ok) {
      // P-SUMMON-e: the only reasons a vote is refused.
      const legitimate =
        !before.members.includes(voter) ||
        before.status !== "open" ||
        [...unique.values()].some((v) => {
          const option = before.options.find((o) => o.id === v.optionId);
          return option === undefined || isOptionPast(option, now);
        });
      expect(legitimate).toBe(true);
      expect(["forbidden", "option_past", "summon_expired", "already_confirmed", "not_found", "invalid_request"]).toContain(
        res.code,
      );
      checkInvariants(ledger, real);
      return;
    }

    real.summon = res.state;
    expect(before.members).toContain(voter);
    expect(before.status).toBe("open");

    // P-SUMMON-b, both directions: the summon is confirmed exactly when a unanimous future
    // option exists, and it is the earliest such option.
    const unanimous = autoConfirmOption(res.state, now);
    if (unanimous === null) {
      expect(res.state.status).toBe("open");
    } else {
      expect(res.state.status).toBe("confirmed");
      expect(res.state.confirmedOptionId).toBe(unanimous.id);
    }
    checkInvariants(ledger, real);
  }
  toString(): string {
    return `vote(${this.voter}, ${this.optionIndexes.join(",")}, ${this.values.join(",")})`;
  }
}

/** Votes the same value on every option, so a unanimous yes is actually reachable. */
class VoteAllCommand implements fc.Command<Ledger, Real> {
  constructor(
    readonly voter: number,
    readonly value: SummonVoteValue,
  ) {}
  check(): boolean {
    return true;
  }
  run(ledger: Ledger, real: Real): void {
    const voter = EVERYONE[this.voter % EVERYONE.length] ?? CREATOR;
    const before = real.summon;
    const now = new Date(ledger.nowMs);
    // The wire contract carries at most 4 votes per call (SummonVoteRequest).
    const votes = before.options
      .filter((o) => !isOptionPast(o, now))
      .slice(0, 4)
      .map((o) => ({ optionId: o.id, value: this.value }));
    if (votes.length === 0) {
      checkInvariants(ledger, real);
      return;
    }
    const res = summonReducer(before, { type: "vote", voter, votes }, { now, summonId: before.id, bonds });
    if (res.ok) {
      real.summon = res.state;
      const unanimous = autoConfirmOption(res.state, now);
      if (unanimous === null) {
        expect(res.state.status).toBe("open");
      } else {
        expect(res.state.status).toBe("confirmed");
        expect(res.state.confirmedOptionId).toBe(unanimous.id);
      }
    }
    checkInvariants(ledger, real);
  }
  toString(): string {
    return `voteAll(${this.voter}, ${this.value})`;
  }
}

class ConfirmCommand implements fc.Command<Ledger, Real> {
  constructor(
    readonly by: number,
    readonly optionIndex: number,
  ) {}
  check(): boolean {
    return true;
  }
  run(ledger: Ledger, real: Real): void {
    const by = EVERYONE[this.by % EVERYONE.length] ?? CREATOR;
    const before = real.summon;
    const optionId = before.options[this.optionIndex % before.options.length]?.id ?? "missing";
    const wasOpen = before.status === "open";
    step(ledger, real, { type: "confirm", by, optionId });
    if (wasOpen && real.summon.status === "confirmed" && real.summon.confirmedOptionId === optionId) {
      expect(by).toBe(CREATOR);
    }
  }
  toString(): string {
    return `confirm(${this.by}, option ${this.optionIndex})`;
  }
}

class CancelCommand implements fc.Command<Ledger, Real> {
  constructor(readonly by: number) {}
  check(): boolean {
    return true;
  }
  run(ledger: Ledger, real: Real): void {
    const by = EVERYONE[this.by % EVERYONE.length] ?? CREATOR;
    const wasStatus = real.summon.status;
    step(ledger, real, { type: "cancel", by });
    if (real.summon.status === "cancelled" && wasStatus === "open") expect(by).toBe(CREATOR);
  }
  toString(): string {
    return `cancel(${this.by})`;
  }
}

class AddOptionsCommand implements fc.Command<Ledger, Real> {
  constructor(
    readonly by: number,
    readonly count: number,
    readonly leadDays: number,
  ) {}
  check(): boolean {
    return true;
  }
  run(ledger: Ledger, real: Real): void {
    const by = EVERYONE[this.by % EVERYONE.length] ?? CREATOR;
    const options = Array.from({ length: this.count }, (_, n) => ({
      id: `opt-new-${ledger.nextOptionId + n}`,
      startsAt: new Date(ledger.nowMs + (this.leadDays + n) * DAY),
    }));
    ledger.nextOptionId += this.count;
    step(ledger, real, { type: "add_options", by, options });
  }
  toString(): string {
    return `addOptions(${this.by}, ${this.count})`;
  }
}

class RiseCommand implements fc.Command<Ledger, Real> {
  check(): boolean {
    return true;
  }
  run(ledger: Ledger, real: Real): void {
    step(ledger, real, { type: "rise" });
  }
  toString(): string {
    return "rise()";
  }
}

class RemoveCommand implements fc.Command<Ledger, Real> {
  constructor(readonly player: number) {}
  check(): boolean {
    return true;
  }
  run(ledger: Ledger, real: Real): void {
    const player = EVERYONE[this.player % EVERYONE.length] ?? CREATOR;
    if (real.summon.members.includes(player)) ledger.removed.add(player);
    step(ledger, real, { type: "member_removed", player });
  }
  toString(): string {
    return `memberRemoved(${this.player})`;
  }
}

class TickCommand implements fc.Command<Ledger, Real> {
  constructor(readonly hours: number) {}
  check(): boolean {
    return true;
  }
  run(ledger: Ledger, real: Real): void {
    ledger.nowMs += this.hours * HOUR;
    checkInvariants(ledger, real);
  }
  toString(): string {
    return `tick(${this.hours}h)`;
  }
}

const personIdx = fc.integer({ min: 0, max: EVERYONE.length - 1 });
const commandsArb = fc.commands<Ledger, Real>(
  [
    fc
      .tuple(
        personIdx,
        fc.array(fc.integer({ min: 0, max: 5 }), { minLength: 1, maxLength: 4 }),
        fc.array(fc.constantFrom<SummonVoteValue>("yes", "maybe", "no"), {
          minLength: 1,
          maxLength: 4,
        }),
      )
      .map(([voter, options, values]) => new VoteCommand(voter, options, values)),
    fc
      .tuple(personIdx, fc.constantFrom<SummonVoteValue>("yes", "yes", "maybe", "no"))
      .map(([voter, value]) => new VoteAllCommand(voter, value)),
    // Weighted up (listed again): a unanimous yes is the interesting path.
    fc.integer({ min: 0, max: INVITEES.length }).map((v) => new VoteAllCommand(v, "yes")),
    fc.tuple(personIdx, fc.integer({ min: 0, max: 5 })).map(([by, o]) => new ConfirmCommand(by, o)),
    personIdx.map((by) => new CancelCommand(by)),
    fc
      .tuple(personIdx, fc.integer({ min: 1, max: 3 }), fc.integer({ min: 1, max: 20 }))
      .map(([by, count, lead]) => new AddOptionsCommand(by, count, lead)),
    fc.constant(new RiseCommand()),
    personIdx.map((p) => new RemoveCommand(p)),
    fc.integer({ min: 1, max: 36 }).map((h) => new TickCommand(h)),
  ],
  { maxCommands: 30 },
);

/** A fresh open summon: creator + 3 invitees, 3 future options. */
function setup(): { model: Ledger; real: Real } {
  const res = summonReducer(
    null,
    {
      type: "create",
      creator: CREATOR,
      kind: "game_night",
      title: "Arcade night",
      inviteeIds: INVITEES,
      activeBondIdsOfCreator: INVITEES,
      options: [
        { id: "opt-1", startsAt: new Date(T0 + 3 * DAY) },
        { id: "opt-2", startsAt: new Date(T0 + 5 * DAY) },
        { id: "opt-3", startsAt: new Date(T0 + 9 * DAY) },
      ],
      tz: "Asia/Kolkata",
    },
    { now: new Date(T0), summonId: "sum-prop", bonds },
  );
  if (!res.ok) throw new Error(res.code);
  return {
    model: {
      nowMs: T0,
      everMembers: new Set([CREATOR, ...INVITEES]),
      removed: new Set<string>(),
      nextOptionId: 1,
    },
    real: { summon: res.state },
  };
}

describe("P-SUMMON-a/b/c/d/e: summon lifecycle (model-based)", () => {
  it("keeps one valid future confirmed option, the auto-confirm rule, the rise cap and membership", () => {
    fc.assert(
      fc.property(commandsArb, (commands) => {
        fc.modelRun(setup, commands);
      }),
    );
  });
});

describe("P-SUMMON-c: the rise clock", () => {
  it("rises exactly 3 times on a 7-day sweep, then expires at +28 days", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 24 }), (sweepHours) => {
        const { real } = setup();
        let nowMs = T0;
        let rises = 0;
        let expiredAt: number | null = null;
        while (nowMs <= T0 + SUMMON_TTL_MS + 2 * DAY) {
          const res = summonReducer(
            real.summon,
            { type: "rise" },
            { now: new Date(nowMs), summonId: real.summon.id, bonds },
          );
          if (res.ok) {
            if (res.state.riseCount > real.summon.riseCount) rises = res.state.riseCount;
            if (res.state.status === "expired" && expiredAt === null) expiredAt = nowMs;
            real.summon = res.state;
          }
          nowMs += sweepHours * HOUR;
        }
        expect(rises).toBe(SUMMON_MAX_RISES);
        expect(real.summon.status).toBe("expired");
        expect(expiredAt).not.toBeNull();
        if (expiredAt !== null) {
          expect(expiredAt - T0).toBeGreaterThanOrEqual(SUMMON_TTL_MS);
        }
      }),
    );
  });
});

describe("P-SUMMON-b: auto-confirm iff everyone said yes to a common option", () => {
  it("over random yes/maybe/no matrices", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.array(fc.constantFrom<SummonVoteValue>("yes", "maybe", "no"), {
            minLength: 3,
            maxLength: 3,
          }),
          { minLength: 4, maxLength: 4 },
        ),
        // Half the runs force one option to a unanimous yes, so both branches are reached
        // whatever the seed.
        fc.option(fc.integer({ min: 0, max: 2 }), { nil: null }),
        (randomMatrix, forcedColumn) => {
          const matrix = randomMatrix.map((row) =>
            row.map((value, o) => (o === forcedColumn ? ("yes" as SummonVoteValue) : value)),
          );
          const { real } = setup();
          const now = new Date(T0);
          const members = [CREATOR, ...INVITEES];
          const optionIds = real.summon.options.map((o) => o.id);

          // Everyone votes on every option, in member order.
          members.forEach((member, m) => {
            if (real.summon.status !== "open") return;
            const votes = optionIds.map((optionId, o) => ({
              optionId,
              value: matrix[m]?.[o] ?? "no",
            }));
            const res = summonReducer(real.summon, { type: "vote", voter: member, votes }, {
              now,
              summonId: real.summon.id,
              bonds,
            });
            expect(res.ok).toBe(true);
            if (res.ok) real.summon = res.state;
          });

          // The reference answer: the earliest option every member voted yes on.
          const unanimous = optionIds.filter((_, o) =>
            members.every((_m, m) => matrix[m]?.[o] === "yes"),
          );
          if (unanimous.length === 0) {
            expect(real.summon.status).toBe("open");
            expect(real.summon.confirmedOptionId).toBeNull();
          } else {
            expect(real.summon.status).toBe("confirmed");
            // Options were created in ascending start order, so the first is the earliest.
            expect(real.summon.confirmedOptionId).toBe(unanimous[0]);
          }
        },
      ),
    );
  });
});

