// Validates: FR-CURSE-003, FR-CURSE-004, FR-CURSE-005, FR-CURSE-006, FR-CURSE-007, FR-CURSE-008, FR-CURSE-010, FR-GHOST-001, FR-GHOST-008
import { describe, expect, it } from "vitest";
import { DAY_MS } from "@sd/contracts";
import {
  canCreateGhostLink,
  checkClaim,
  checkGhostJoin,
  checkRoot,
  passWindow,
  recordPass,
} from "./invite-rules";
import type { ClaimCheckInput } from "./invite-rules";
import { D, R, RW, S, T0, W, at, drive, freshRoot, mustOk } from "./testkit/fixtures";

const base: ClaimCheckInput = {
  invite: {
    kind: "pass",
    status: "open",
    claims: 0,
    maxClaims: 1,
    expiresAt: at(7 * DAY_MS),
    creatorPlayerId: "p-anu",
  },
  claimerId: "p-ravi",
  claimerHasActive: false,
  ancestorPlayerIds: ["p-meera", "p-anu"],
  now: T0,
};
type ClaimOverrides = Partial<Omit<ClaimCheckInput, "invite">> & {
  invite?: Partial<ClaimCheckInput["invite"]>;
};
const claim = (over: ClaimOverrides) =>
  checkClaim({ ...base, ...over, invite: { ...base.invite, ...over.invite } });

describe("checkClaim (T1)", () => {
  it("allows an open, unexpired invite for a new player", () => expect(claim({})).toBeNull());
  it("already_claimed when claimed or full", () => {
    expect(claim({ invite: { status: "claimed", claims: 1 } })).toBe("already_claimed");
    expect(claim({ invite: { claims: 1 } })).toBe("already_claimed");
  });
  it("invite_expired when expired by status or by time, and when revoked", () => {
    expect(claim({ invite: { status: "expired" } })).toBe("invite_expired");
    expect(claim({ now: at(7 * DAY_MS) })).toBe("invite_expired");
    expect(claim({ invite: { status: "revoked" } })).toBe("invite_expired");
  });
  it("self_claim before anything about the claimer", () =>
    expect(claim({ claimerId: "p-anu", claimerHasActive: true })).toBe("self_claim"));
  it("already_cursed when the claimer has an active tape", () =>
    expect(claim({ claimerHasActive: true })).toBe("already_cursed"));
  it("ancestor → illegal_transition (offer a fresh root)", () =>
    expect(claim({ claimerId: "p-meera" })).toBe("illegal_transition"));
  it("claimed beats expired (the link already found its person)", () =>
    expect(claim({ invite: { status: "claimed", claims: 1 }, now: at(30 * DAY_MS) })).toBe(
      "already_claimed",
    ));
  it("multi-use demo invites stay claimable below max_claims", () =>
    expect(
      claim({ invite: { kind: "demo", claims: 9_999, maxClaims: 10_000, creatorPlayerId: null } }),
    ).toBeNull());
});

describe("checkRoot (T2)", () => {
  it("one root per 24 h, active first", () => {
    expect(checkRoot({ hasActive: false, lastRootAt: null, now: T0 })).toBeNull();
    expect(checkRoot({ hasActive: true, lastRootAt: null, now: T0 })).toBe("already_cursed");
    expect(checkRoot({ hasActive: false, lastRootAt: at(-DAY_MS + 1), now: T0 })).toBe(
      "rate_limited",
    );
    expect(checkRoot({ hasActive: false, lastRootAt: at(-DAY_MS), now: T0 })).toBeNull();
  });
});

describe("pass window (FR-CURSE-010)", () => {
  it("pass 1 in received, passes 2–3 only after the lift, never a 4th", () => {
    const root = freshRoot();
    expect(passWindow(root)).toBeNull();
    const one = mustOk(recordPass(root));
    expect(one.passesUsed).toBe(1);
    expect(passWindow(one)).toBe("illegal_transition");
    const warmed = drive(root, ["pass", W]).node;
    expect(passWindow(warmed)).toBe("illegal_transition");
    const lifted = drive(root, ["pass", W, S, R]).node;
    const three = mustOk(recordPass(mustOk(recordPass(lifted))));
    expect(three.passesUsed).toBe(3);
    expect(recordPass(three)).toEqual({ ok: false, code: "pass_limit" });
  });
  it("pass 1 in rewound only while passes_used = 0", () => {
    expect(passWindow(drive(freshRoot(), [D, RW]).node)).toBeNull();
    expect(passWindow(drive(freshRoot(), ["pass", D, RW]).node)).toBe("illegal_transition");
  });
  it("emits pass_created with the pass step", () => {
    const r = recordPass(freshRoot());
    expect(r.ok && r.effects).toEqual([
      { kind: "analytics", type: "pass_created", meta: { step: "pass_1" } },
    ]);
  });
});

describe("remembered links (FR-GHOST-001, FR-GHOST-008)", () => {
  const summoned = drive(freshRoot(), ["pass", W, S]).node;
  it("needs a named ghost", () => {
    expect(canCreateGhostLink(drive(freshRoot(), ["pass", W]).node, 0, 0)).toBe(
      "illegal_transition",
    );
    expect(canCreateGhostLink(summoned, 0, 0)).toBeNull();
    expect(canCreateGhostLink(drive(freshRoot(), ["pass", W, S, R]).node, 2, 1)).toBeNull();
    expect(canCreateGhostLink(drive(freshRoot(), ["pass", W, S, D, RW]).node, 0, 0)).toBeNull();
  });
  it("max 3 per node; 2 unwanted reports disable", () => {
    expect(canCreateGhostLink(summoned, 3, 0)).toBe("pass_limit");
    expect(canCreateGhostLink(summoned, 0, 2)).toBe("ghost_links_disabled");
  });
  it("ghost join guards", () => {
    const input = {
      linkExpiresAt: at(DAY_MS),
      senderPlayerId: "p1",
      joinerId: "p2",
      joinerHasActive: false,
      ancestorPlayerIds: ["p0", "p1"],
      now: T0,
    };
    expect(checkGhostJoin(input)).toBeNull();
    expect(checkGhostJoin({ ...input, now: at(DAY_MS) })).toBe("link_expired");
    expect(checkGhostJoin({ ...input, joinerId: "p1" })).toBe("self_claim");
    expect(checkGhostJoin({ ...input, joinerHasActive: true })).toBe("already_cursed");
    expect(checkGhostJoin({ ...input, joinerId: "p0" })).toBe("illegal_transition");
  });
});
