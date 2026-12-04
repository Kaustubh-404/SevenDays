// Validates: FR-BOND-001, FR-BOND-002, FR-BOND-003, FR-BOND-004, FR-BOND-006, FR-BOND-007,
// FR-BOND-008, FR-BOND-009, FR-BOND-010, FR-BOND-014, FR-SAFE-004, P-BOND-a, P-BOND-c
import { DAY_MS, MAX_ACTIVE_BONDS, MAX_OUTGOING_PENDING } from "@sd/contracts";
import { describe, expect, it } from "vitest";
import {
  bondReducer,
  checkLimits,
  inDeclineCooldown,
  isRequestExpired,
  pairKey,
  sortBondsForList,
} from "./bonds";
import type { Bond, BondCtx, BondEvent } from "./bonds";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const NOW = new Date("2026-12-02T10:00:00Z");
const ctx = (over: Partial<BondCtx> = {}): BondCtx => ({ now: NOW, bondId: "bond-1", ...over });

function run(bond: Bond | null, event: BondEvent, over: Partial<BondCtx> = {}) {
  const res = bondReducer(bond, event, ctx(over));
  if (!res.ok) throw new Error(`expected ok, got ${res.code}`);
  return res;
}

const requested = (): Bond => {
  const res = run(null, { type: "request", from: A, to: B, origin: "handle_request" });
  if (res.state === null) throw new Error("expected a row");
  return res.state;
};

describe("pairKey", () => {
  it("is symmetric and orders lo < hi", () => {
    expect(pairKey(A, B)).toEqual({ lo: A, hi: B });
    expect(pairKey(B, A)).toEqual({ lo: A, hi: B });
    expect(pairKey(A, B).lo < pairKey(A, B).hi).toBe(true);
  });

  it("text order of lowercase canonical uuids equals the byte order Postgres uses", () => {
    // A canonical uuid is 36 chars with hyphens at the same four positions, so comparison is
    // positional; at the first difference both sides hold a hex digit, and ASCII order over
    // 0-9 then a-f is the same as nibble order. Postgres compares the 16 bytes.
    const bytes = (uuid: string): number[] => {
      const hex = uuid.replace(/-/g, "");
      const out: number[] = [];
      for (let i = 0; i < hex.length; i += 2) out.push(Number.parseInt(hex.slice(i, i + 2), 16));
      return out;
    };
    const byteCompare = (x: string, y: string): number => {
      const bx = bytes(x);
      const by = bytes(y);
      for (let i = 0; i < 16; i += 1) {
        const dx = bx[i] ?? 0;
        const dy = by[i] ?? 0;
        if (dx !== dy) return dx < dy ? -1 : 1;
      }
      return 0;
    };
    const samples = [
      "00000000-0000-4000-8000-000000000000",
      "0f9c1d2e-3b4a-4c5d-8e6f-7a8b9c0d1e2f",
      "9fffffff-ffff-4fff-8fff-ffffffffffff",
      "a0000000-0000-4000-8000-000000000000",
      "f0f0f0f0-f0f0-4f0f-8f0f-0f0f0f0f0f0f",
      "ffffffff-ffff-4fff-bfff-ffffffffffff",
    ];
    for (const x of samples) {
      for (const y of samples) {
        const text = x < y ? -1 : x > y ? 1 : 0;
        expect(text).toBe(byteCompare(x, y));
        const key = pairKey(x, y);
        if (x !== y) expect(byteCompare(key.lo, key.hi)).toBe(-1);
      }
    }
  });
});

describe("request (FR-BOND-002)", () => {
  it("creates a pending row and whispers the addressee only", () => {
    const res = run(null, { type: "request", from: A, to: B, origin: "handle_request" });
    expect(res.state).toMatchObject({
      id: "bond-1",
      playerLo: A,
      playerHi: B,
      requestedBy: A,
      status: "pending",
      origin: "handle_request",
      autoAccept: false,
      formedAt: null,
    });
    expect(res.effects).toEqual([
      { kind: "whisper", to: B, whisperKind: "bond_request", refId: "bond-1" },
    ]);
  });

  it("refuses a bond with yourself", () => {
    const res = bondReducer(null, { type: "request", from: A, to: A, origin: "handle_request" }, ctx());
    expect(res).toEqual({ ok: false, code: "self_claim" });
  });

  it("refuses while a block stands either way (P-BOND-c)", () => {
    const res = bondReducer(
      null,
      { type: "request", from: A, to: B, origin: "handle_request" },
      ctx({ blockedEitherWay: true }),
    );
    expect(res).toEqual({ ok: false, code: "blocked" });
  });

  it("refuses a second request for the same pair (P-BOND-a)", () => {
    const res = bondReducer(
      requested(),
      { type: "request", from: B, to: A, origin: "handle_request" },
      ctx(),
    );
    expect(res).toEqual({ ok: false, code: "bond_exists" });
  });
});

describe("respond (FR-BOND-003, FR-BOND-004)", () => {
  it("accept activates with flame 100 and whispers both members", () => {
    const res = run(requested(), { type: "respond", by: B, accept: true });
    expect(res.state).toMatchObject({ status: "active", storedFlame: 100, formedAt: NOW });
    expect(res.state?.lastEventAt).toEqual(NOW);
    expect(res.effects).toEqual([
      { kind: "whisper", to: A, whisperKind: "bond_formed", refId: "bond-1" },
      { kind: "whisper", to: B, whisperKind: "bond_formed", refId: "bond-1" },
      { kind: "bond_event", bondId: "bond-1", eventKind: "formed", sourceId: "bond-1", actorId: A },
    ]);
  });

  it("decline ends the row silently with reason 'declined'", () => {
    const res = run(requested(), { type: "respond", by: B, accept: false });
    expect(res.state).toMatchObject({ status: "ended", endedReason: "declined", endedBy: B });
    expect(res.effects).toEqual([]);
  });

  it("the requester cannot accept their own request (P-BOND-b)", () => {
    const res = bondReducer(requested(), { type: "respond", by: A, accept: true }, ctx());
    expect(res).toEqual({ ok: false, code: "forbidden" });
  });

  it("a stranger cannot respond", () => {
    const res = bondReducer(
      requested(),
      { type: "respond", by: "33333333-3333-4333-8333-333333333333", accept: true },
      ctx(),
    );
    expect(res).toEqual({ ok: false, code: "forbidden" });
  });
});

describe("re-request after a decline (§8.4)", () => {
  const declined = (): Bond => {
    const res = run(requested(), { type: "respond", by: B, accept: false });
    if (res.state === null) throw new Error("expected a row");
    return res.state;
  };

  it("is a silent no-op inside 7 days", () => {
    const bond = declined();
    const soon = new Date(NOW.getTime() + 6 * DAY_MS);
    expect(inDeclineCooldown(bond, soon)).toBe(true);
    const res = run(bond, { type: "request", from: A, to: B, origin: "handle_request" }, { now: soon });
    expect(res.state).toEqual(bond);
    expect(res.effects).toEqual([]);
  });

  it("reopens the same row after 7 days", () => {
    const bond = declined();
    const later = new Date(NOW.getTime() + 7 * DAY_MS);
    const res = run(bond, { type: "request", from: A, to: B, origin: "handle_request" }, { now: later });
    expect(res.state).toMatchObject({ id: bond.id, status: "pending", endedReason: null });
    expect(res.effects).toHaveLength(1);
  });
});

describe("end and block (FR-BOND-010, §8.10)", () => {
  const active = (): Bond => {
    const res = run(requested(), { type: "respond", by: B, accept: true });
    if (res.state === null) throw new Error("expected a row");
    return res.state;
  };

  it("end notifies no one", () => {
    const res = run(active(), { type: "end", by: B });
    expect(res.state).toMatchObject({ status: "ended", endedReason: "ended", endedBy: B });
    expect(res.effects).toEqual([]);
  });

  it("block ends an active bond with reason 'blocked' (P-BOND-c)", () => {
    const res = run(active(), { type: "block", by: A, other: B });
    expect(res.state).toMatchObject({ status: "ended", endedReason: "blocked", endedBy: A });
    expect(res.effects).toEqual([]);
  });

  it("block deletes a pending request (P-BOND-c)", () => {
    const res = run(requested(), { type: "block", by: B, other: A });
    expect(res.state?.status).toBe("ended");
  });

  it("block with no row changes nothing", () => {
    const res = run(null, { type: "block", by: A, other: B });
    expect(res.state).toBeNull();
    expect(res.effects).toEqual([]);
  });
});

describe("origins that carry both consents (FR-BOND-006…008, P-BOND-b)", () => {
  it("ghost_link activates at once when the sender has a Haunt", () => {
    const res = run(null, { type: "ghost_link_join", sender: A, ghost: B, senderHasHaunt: true });
    expect(res.state).toMatchObject({ status: "active", origin: "ghost_link", requestedBy: B });
    expect(res.effects).toHaveLength(3);
  });

  it("ghost_link waits as pending + auto_accept when the sender has no Haunt", () => {
    const res = run(null, { type: "ghost_link_join", sender: A, ghost: B, senderHasHaunt: false });
    expect(res.state).toMatchObject({ status: "pending", autoAccept: true, requestedBy: B });
    // The sender has no profile yet, so there is nobody to whisper.
    expect(res.effects).toEqual([]);

    const activated = run(res.state, { type: "activate_auto_accept", claimant: A });
    expect(activated.state).toMatchObject({ status: "active", autoAccept: false });
    expect(activated.effects).toHaveLength(3);
  });

  it("only the non-requesting side can trigger auto-accept", () => {
    const pending = run(null, {
      type: "ghost_link_join",
      sender: A,
      ghost: B,
      senderHasHaunt: false,
    }).state;
    expect(bondReducer(pending, { type: "activate_auto_accept", claimant: B }, ctx())).toEqual({
      ok: false,
      code: "forbidden",
    });
  });

  it("re-keys a pending row to the ghost, so only the sender can auto-accept (P-BOND-b)", () => {
    // A had asked by handle; then the ghost joins A's remembered link while A has no Haunt.
    const pending = run(requested(), {
      type: "ghost_link_join",
      sender: A,
      ghost: B,
      senderHasHaunt: false,
    }).state;
    expect(pending).toMatchObject({ requestedBy: B, origin: "ghost_link", autoAccept: true });
    // The ghost cannot complete it alone.
    expect(bondReducer(pending, { type: "activate_auto_accept", claimant: B }, ctx())).toEqual({
      ok: false,
      code: "forbidden",
    });
    const activated = run(pending, { type: "activate_auto_accept", claimant: A });
    expect(activated.state?.status).toBe("active");
  });

  it("a claimed Haunt-me invite activates at once", () => {
    const res = run(null, { type: "invite_claim", creator: A, claimer: B });
    expect(res.state).toMatchObject({ status: "active", origin: "haunt_invite", requestedBy: A });
  });
});

describe("expiry (§8.4)", () => {
  it("expires a pending request after 30 days, not before", () => {
    const bond = requested();
    const before = new Date(NOW.getTime() + 29 * DAY_MS);
    expect(isRequestExpired(bond, before)).toBe(false);
    expect(bondReducer(bond, { type: "expire" }, ctx({ now: before }))).toEqual({
      ok: false,
      code: "illegal_transition",
    });
    const after = new Date(NOW.getTime() + 30 * DAY_MS);
    const res = run(bond, { type: "expire" }, { now: after });
    expect(res.state).toMatchObject({ status: "ended", endedReason: "expired" });
  });

  it("an expired request can be re-made, reusing the row", () => {
    const bond = requested();
    const after = new Date(NOW.getTime() + 31 * DAY_MS);
    const res = run(bond, { type: "request", from: B, to: A, origin: "handle_request" }, { now: after });
    expect(res.state).toMatchObject({ id: bond.id, status: "pending", requestedBy: B });
  });
});

describe("limits (FR-BOND-009, P-BOND-d)", () => {
  it("refuses at 150 active bonds or 50 outgoing requests", () => {
    expect(checkLimits({ activeBonds: 0, outgoingPending: 0 })).toBeNull();
    expect(checkLimits({ activeBonds: MAX_ACTIVE_BONDS - 1, outgoingPending: 49 })).toBeNull();
    expect(checkLimits({ activeBonds: MAX_ACTIVE_BONDS, outgoingPending: 0 })).toBe("bond_limit");
    expect(checkLimits({ activeBonds: 0, outgoingPending: MAX_OUTGOING_PENDING })).toBe("bond_limit");
  });
});

describe("sortBondsForList (FR-BOND-014)", () => {
  it("puts requests to me first, then the candles that need attention", () => {
    const day = (n: number): Date => new Date(NOW.getTime() - n * DAY_MS);
    const items = [
      { id: "lit", status: "active" as const, pendingToMe: false, storedFlame: 100, lastEventAt: day(1) },
      { id: "embers", status: "active" as const, pendingToMe: false, storedFlame: 100, lastEventAt: day(16) },
      { id: "flicker", status: "active" as const, pendingToMe: false, storedFlame: 100, lastEventAt: day(10) },
      { id: "req", status: "pending" as const, pendingToMe: true, storedFlame: 100, lastEventAt: day(20) },
    ];
    expect(sortBondsForList(items, NOW).map((i) => i.id)).toEqual([
      "req",
      "embers",
      "flicker",
      "lit",
    ]);
  });

  it("does not mutate its input", () => {
    const items = [
      { id: "a", status: "active" as const, pendingToMe: false, storedFlame: 10, lastEventAt: NOW },
      { id: "b", status: "active" as const, pendingToMe: true, storedFlame: 90, lastEventAt: NOW },
    ];
    const copy = [...items];
    sortBondsForList(items, NOW);
    expect(items).toEqual(copy);
  });
});
