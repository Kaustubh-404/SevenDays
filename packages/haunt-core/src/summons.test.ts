// Validates: FR-SUMMON-001, FR-SUMMON-002, FR-SUMMON-003, FR-SUMMON-004, FR-SUMMON-005,
// FR-SUMMON-006, FR-SUMMON-007, FR-SUMMON-008, FR-SUMMON-009, FR-SAFE-004,
// P-SUMMON-a, P-SUMMON-b, P-SUMMON-c, P-SUMMON-d, P-SUMMON-e
import { SUMMON_DEFAULT_DURATION } from "@sd/contracts";
import { describe, expect, it } from "vitest";
import {
  SUMMON_TTL_MS,
  autoConfirmOption,
  formatOptionForViewer,
  handoffText,
  summonReducer,
} from "./summons";
import type { MemberBond, Summon, SummonCtx, SummonEvent } from "./summons";

const A = "creator";
const B = "invitee-b";
const C = "invitee-c";
const NOW = new Date("2026-12-02T10:00:00Z");
const DAY = 86_400_000;
const HOUR = 3_600_000;
const OPT1 = new Date("2026-12-05T14:00:00Z");
const OPT2 = new Date("2026-12-06T14:00:00Z");

const bonds: MemberBond[] = [
  { bondId: "bond-ab", a: A, b: B },
  { bondId: "bond-ac", a: A, b: C },
  { bondId: "bond-bc", a: B, b: C },
];

const ctx = (over: Partial<SummonCtx> = {}): SummonCtx => ({
  now: NOW,
  summonId: "sum-1",
  bonds,
  ...over,
});

function run(summon: Summon | null, event: SummonEvent, over: Partial<SummonCtx> = {}) {
  const res = summonReducer(summon, event, ctx(over));
  if (!res.ok) throw new Error(`expected ok, got ${res.code}`);
  return res;
}

const createEvent = (over: Partial<Extract<SummonEvent, { type: "create" }>> = {}) =>
  ({
    type: "create",
    creator: A,
    kind: "call",
    title: "Séance call",
    inviteeIds: [B, C],
    activeBondIdsOfCreator: [B, C],
    options: [
      { id: "opt-1", startsAt: OPT1 },
      { id: "opt-2", startsAt: OPT2 },
    ],
    tz: "Asia/Kolkata",
    ...over,
  }) satisfies SummonEvent;

const created = (): Summon => {
  const res = run(null, createEvent());
  return res.state;
};

describe("create (FR-SUMMON-001, P-SUMMON-d)", () => {
  it("seats the creator and invitees, sets the first rise, and whispers the invitees", () => {
    const res = run(null, createEvent());
    expect(res.state).toMatchObject({
      id: "sum-1",
      status: "open",
      members: [A, B, C],
      riseCount: 0,
      confirmedOptionId: null,
    });
    expect(res.state.nextRiseAt).toEqual(new Date(NOW.getTime() + 7 * DAY));
    expect(res.state.options.map((o) => o.durationMin)).toEqual([
      SUMMON_DEFAULT_DURATION.call,
      SUMMON_DEFAULT_DURATION.call,
    ]);
    expect(res.effects).toEqual([
      { kind: "whisper", to: B, whisperKind: "summon_new", refId: "sum-1" },
      { kind: "whisper", to: C, whisperKind: "summon_new", refId: "sum-1" },
    ]);
  });

  it("refuses invitees who are not active bonds of the creator (P-SUMMON-d)", () => {
    const res = summonReducer(
      null,
      createEvent({ inviteeIds: [B, "stranger"], activeBondIdsOfCreator: [B, C] }),
      ctx(),
    );
    expect(res).toEqual({ ok: false, code: "not_bonded" });
  });

  it("requires 1–5 invitees and 2–4 options", () => {
    expect(summonReducer(null, createEvent({ inviteeIds: [] }), ctx()).ok).toBe(false);
    expect(
      summonReducer(
        null,
        createEvent({
          inviteeIds: [B, C, "d", "e", "f", "g"],
          activeBondIdsOfCreator: [B, C, "d", "e", "f", "g"],
        }),
        ctx(),
      ).ok,
    ).toBe(false);
    expect(
      summonReducer(null, createEvent({ options: [{ id: "opt-1", startsAt: OPT1 }] }), ctx()).ok,
    ).toBe(false);
  });

  it("requires every option to be at least 30 minutes in the future", () => {
    expect(
      summonReducer(
        null,
        createEvent({
          options: [
            { id: "opt-1", startsAt: new Date(NOW.getTime() - HOUR) },
            { id: "opt-2", startsAt: OPT2 },
          ],
        }),
        ctx(),
      ),
    ).toEqual({ ok: false, code: "option_past" });
    expect(
      summonReducer(
        null,
        createEvent({
          options: [
            { id: "opt-1", startsAt: new Date(NOW.getTime() + 20 * 60_000) },
            { id: "opt-2", startsAt: OPT2 },
          ],
        }),
        ctx(),
      ),
    ).toEqual({ ok: false, code: "invalid_request" });
  });

  it("refuses a self-invite, a duplicate invitee and an empty title", () => {
    expect(summonReducer(null, createEvent({ inviteeIds: [A, B] }), ctx()).ok).toBe(false);
    expect(summonReducer(null, createEvent({ inviteeIds: [B, B] }), ctx()).ok).toBe(false);
    expect(summonReducer(null, createEvent({ title: "   " }), ctx()).ok).toBe(false);
    expect(summonReducer(null, createEvent({ title: "x".repeat(61) }), ctx()).ok).toBe(false);
  });

  it("needs an injected id", () => {
    expect(summonReducer(null, createEvent(), { now: NOW })).toEqual({
      ok: false,
      code: "invalid_request",
    });
  });
});

describe("vote (FR-SUMMON-003, P-SUMMON-e)", () => {
  it("records a vote and emits summon_vote on the voter ↔ creator bond", () => {
    const res = run(created(), { type: "vote", voter: B, votes: [{ optionId: "opt-1", value: "yes" }] });
    expect(res.state.votes).toEqual([{ voter: B, optionId: "opt-1", value: "yes" }]);
    expect(res.effects).toEqual([
      {
        kind: "bond_event",
        bondId: "bond-ab",
        eventKind: "summon_vote",
        sourceId: "sum-1:invitee-b",
        actorId: B,
      },
    ]);
  });

  it("is editable until confirmation", () => {
    const first = run(created(), {
      type: "vote",
      voter: B,
      votes: [{ optionId: "opt-1", value: "yes" }],
    });
    const second = run(first.state, {
      type: "vote",
      voter: B,
      votes: [{ optionId: "opt-1", value: "no" }],
    });
    expect(second.state.votes).toEqual([{ voter: B, optionId: "opt-1", value: "no" }]);
  });

  it("refuses non-members", () => {
    expect(
      summonReducer(
        created(),
        { type: "vote", voter: "stranger", votes: [{ optionId: "opt-1", value: "yes" }] },
        ctx(),
      ),
    ).toEqual({ ok: false, code: "forbidden" });
  });

  it("refuses votes on past options (422 option_past)", () => {
    const later = new Date(OPT1.getTime() + HOUR);
    expect(
      summonReducer(
        created(),
        { type: "vote", voter: B, votes: [{ optionId: "opt-1", value: "yes" }] },
        ctx({ now: later }),
      ),
    ).toEqual({ ok: false, code: "option_past" });
  });

  it("refuses votes once confirmed, cancelled or expired", () => {
    const base = created();
    expect(
      summonReducer(
        { ...base, status: "confirmed", confirmedOptionId: "opt-1" },
        { type: "vote", voter: B, votes: [{ optionId: "opt-1", value: "yes" }] },
        ctx(),
      ),
    ).toEqual({ ok: false, code: "already_confirmed" });
    for (const status of ["cancelled", "expired"] as const) {
      expect(
        summonReducer(
          { ...base, status },
          { type: "vote", voter: B, votes: [{ optionId: "opt-1", value: "yes" }] },
          ctx(),
        ),
      ).toEqual({ ok: false, code: "summon_expired" });
    }
  });
});

describe("confirmation (FR-SUMMON-004, FR-SUMMON-005, P-SUMMON-a, P-SUMMON-b)", () => {
  const allYesOn = (optionIds: readonly string[]): Summon => {
    let summon = created();
    for (const voter of [A, B, C]) {
      const res = summonReducer(
        summon,
        { type: "vote", voter, votes: optionIds.map((optionId) => ({ optionId, value: "yes" as const })) },
        ctx(),
      );
      if (!res.ok) throw new Error(res.code);
      summon = res.state;
    }
    return summon;
  };

  it("auto-confirms the earliest option everybody said yes to", () => {
    const summon = allYesOn(["opt-2", "opt-1"]);
    expect(summon.status).toBe("confirmed");
    expect(summon.confirmedOptionId).toBe("opt-1");
    expect(summon.confirmedAt).toEqual(NOW);
  });

  it("does not auto-confirm while one member has not said yes", () => {
    let summon = created();
    for (const voter of [A, B]) {
      summon = run(summon, { type: "vote", voter, votes: [{ optionId: "opt-1", value: "yes" }] }).state;
    }
    summon = run(summon, { type: "vote", voter: C, votes: [{ optionId: "opt-1", value: "maybe" }] }).state;
    expect(summon.status).toBe("open");
    expect(autoConfirmOption(summon, NOW)).toBeNull();
  });

  it("emits summon_confirmed whispers to all and bond events on every bond among members", () => {
    let summon = created();
    let effects: unknown[] = [];
    for (const voter of [A, B, C]) {
      const res = run(summon, { type: "vote", voter, votes: [{ optionId: "opt-1", value: "yes" }] });
      summon = res.state;
      effects = res.effects;
    }
    expect(effects).toEqual([
      {
        kind: "bond_event",
        bondId: "bond-ac",
        eventKind: "summon_vote",
        sourceId: "sum-1:invitee-c",
        actorId: C,
      },
      { kind: "whisper", to: A, whisperKind: "summon_confirmed", refId: "sum-1" },
      { kind: "whisper", to: B, whisperKind: "summon_confirmed", refId: "sum-1" },
      { kind: "whisper", to: C, whisperKind: "summon_confirmed", refId: "sum-1" },
      {
        kind: "bond_event",
        bondId: "bond-ab",
        eventKind: "summon_confirmed",
        sourceId: "sum-1",
        actorId: C,
      },
      {
        kind: "bond_event",
        bondId: "bond-ac",
        eventKind: "summon_confirmed",
        sourceId: "sum-1",
        actorId: C,
      },
      {
        kind: "bond_event",
        bondId: "bond-bc",
        eventKind: "summon_confirmed",
        sourceId: "sum-1",
        actorId: C,
      },
    ]);
  });

  it("lets the creator confirm any future option regardless of votes", () => {
    const res = run(created(), { type: "confirm", by: A, optionId: "opt-2" });
    expect(res.state).toMatchObject({ status: "confirmed", confirmedOptionId: "opt-2" });
  });

  it("refuses a confirm from anyone but the creator, and on a past option", () => {
    expect(summonReducer(created(), { type: "confirm", by: B, optionId: "opt-1" }, ctx())).toEqual({
      ok: false,
      code: "forbidden",
    });
    expect(
      summonReducer(
        created(),
        { type: "confirm", by: A, optionId: "opt-1" },
        ctx({ now: new Date(OPT1.getTime() + HOUR) }),
      ),
    ).toEqual({ ok: false, code: "option_past" });
    expect(summonReducer(created(), { type: "confirm", by: A, optionId: "nope" }, ctx())).toEqual({
      ok: false,
      code: "not_found",
    });
  });

  it("refuses a second confirmation", () => {
    const confirmed = run(created(), { type: "confirm", by: A, optionId: "opt-1" }).state;
    expect(summonReducer(confirmed, { type: "confirm", by: A, optionId: "opt-2" }, ctx())).toEqual({
      ok: false,
      code: "already_confirmed",
    });
  });
});

describe("cancel and add_options (FR-SUMMON-008, FR-SUMMON-009)", () => {
  it("cancels and notifies the members, not the creator", () => {
    const res = run(created(), { type: "cancel", by: A });
    expect(res.state).toMatchObject({ status: "cancelled", cancelledAt: NOW });
    expect(res.effects).toEqual([
      { kind: "whisper", to: B, whisperKind: "summon_new", refId: "sum-1", payload: { cancelled: true } },
      { kind: "whisper", to: C, whisperKind: "summon_new", refId: "sum-1", payload: { cancelled: true } },
    ]);
  });

  it("only the creator may cancel", () => {
    expect(summonReducer(created(), { type: "cancel", by: B }, ctx())).toEqual({
      ok: false,
      code: "forbidden",
    });
  });

  it("lets the creator add new times once the old ones are past", () => {
    const stale = new Date(OPT2.getTime() + DAY);
    const fresh = new Date(stale.getTime() + 2 * DAY);
    const res = run(
      created(),
      { type: "add_options", by: A, options: [{ id: "opt-3", startsAt: fresh }] },
      { now: stale },
    );
    expect(res.state.options.map((o) => o.id)).toEqual(["opt-1", "opt-2", "opt-3"]);
    expect(res.effects).toEqual([]);
  });

  it("keeps at most 4 live options and refuses duplicate ids", () => {
    const summon = created();
    const futures = [1, 2, 3].map((n) => ({
      id: `opt-${n + 2}`,
      startsAt: new Date(OPT2.getTime() + n * DAY),
    }));
    expect(summonReducer(summon, { type: "add_options", by: A, options: futures }, ctx())).toEqual({
      ok: false,
      code: "invalid_request",
    });
    expect(
      summonReducer(
        summon,
        { type: "add_options", by: A, options: [{ id: "opt-1", startsAt: new Date(OPT2.getTime() + DAY) }] },
        ctx(),
      ),
    ).toEqual({ ok: false, code: "invalid_request" });
  });
});

describe("rising and expiry (FR-SUMMON-007, P-SUMMON-c)", () => {
  it("rises at +7, +14 and +21 days, whispering every member", () => {
    let summon = created();
    for (const rise of [1, 2, 3]) {
      const now = new Date(NOW.getTime() + rise * 7 * DAY);
      const res = run(summon, { type: "rise" }, { now });
      summon = res.state;
      expect(summon.riseCount).toBe(rise);
      expect(summon.nextRiseAt).toEqual(new Date(now.getTime() + 7 * DAY));
      expect(res.effects).toEqual([A, B, C].map((to) => ({
        kind: "whisper",
        to,
        whisperKind: "summon_new",
        refId: "sum-1",
        payload: { rise },
      })));
    }
    // A fourth rise never happens; at +28 days the plan expires instead.
    expect(
      summonReducer(summon, { type: "rise" }, ctx({ now: new Date(NOW.getTime() + 27 * DAY) })),
    ).toEqual({ ok: false, code: "illegal_transition" });
    const expired = run(summon, { type: "rise" }, { now: new Date(NOW.getTime() + SUMMON_TTL_MS) });
    expect(expired.state.status).toBe("expired");
    expect(expired.state.riseCount).toBe(3);
    expect(expired.effects).toEqual([]);
  });

  it("does not rise before it is due", () => {
    expect(
      summonReducer(created(), { type: "rise" }, ctx({ now: new Date(NOW.getTime() + 6 * DAY) })),
    ).toEqual({ ok: false, code: "illegal_transition" });
  });
});

describe("member_removed (§8.10, P-SUMMON-d)", () => {
  it("removes the member and their votes", () => {
    const voted = run(created(), {
      type: "vote",
      voter: B,
      votes: [{ optionId: "opt-1", value: "yes" }],
    }).state;
    const res = run(voted, { type: "member_removed", player: B });
    expect(res.state.members).toEqual([A, C]);
    expect(res.state.votes).toEqual([]);
    expect(res.state.status).toBe("open");
    expect(res.effects).toEqual([]);
  });

  it("cancels a summon left with the creator alone", () => {
    const one = run(created(), { type: "member_removed", player: B }).state;
    const none = run(one, { type: "member_removed", player: C });
    expect(none.state.members).toEqual([A]);
    expect(none.state.status).toBe("cancelled");
  });

  it("cancels when the creator is removed", () => {
    const res = run(created(), { type: "member_removed", player: A });
    expect(res.state.status).toBe("cancelled");
  });

  it("ignores a player who is not a member", () => {
    const summon = created();
    const res = run(summon, { type: "member_removed", player: "stranger" });
    expect(res.state).toEqual(summon);
  });

  it("leaves a confirmed summon confirmed", () => {
    const confirmed = run(created(), { type: "confirm", by: A, optionId: "opt-1" }).state;
    const res = run(confirmed, { type: "member_removed", player: B });
    expect(res.state.status).toBe("confirmed");
    expect(res.state.members).toEqual([A, C]);
  });
});

describe("hand-off text and option formatting (§8.9, FR-SUMMON-002, FR-SUMMON-006)", () => {
  const IST = "Asia/Kolkata";

  it("matches the §8.9 table for every kind", () => {
    expect(handoffText("call", "Séance call", OPT1, IST)).toBe(
      "It's happening: our call on Sat 5 Dec at 7:30 pm 📞",
    );
    expect(handoffText("meet", "Diwali rerun", OPT1, IST)).toBe(
      "It's happening: Diwali rerun, Sat 5 Dec at 7:30 pm 🕯",
    );
    expect(handoffText("game_night", "Arcade night", OPT1, IST)).toBe(
      "Arcade night: Sat 5 Dec 7:30 pm. Bring your best Coffin Drop.",
    );
    expect(handoffText("watch", "Ghost marathon", OPT1, IST)).toBe(
      "Watch party: Ghost marathon, Sat 5 Dec 7:30 pm 🍿",
    );
  });

  it("shows the viewer's zone, with the creator's zone when it differs (§8.9 step 2)", () => {
    expect(formatOptionForViewer(OPT1, IST, "America/Toronto")).toBe(
      "Sat 7:30 pm your time · 9:00 am in Toronto",
    );
    expect(formatOptionForViewer(OPT1, IST, IST)).toBe("Sat 7:30 pm your time");
    // Same clock time in a different zone: no second line.
    expect(formatOptionForViewer(OPT1, "Europe/Paris", "Europe/Madrid")).toBe(
      "Sat 3:00 pm your time",
    );
    expect(formatOptionForViewer(OPT1, IST, "America/New_York")).toBe(
      "Sat 7:30 pm your time · 9:00 am in New York",
    );
  });
});
