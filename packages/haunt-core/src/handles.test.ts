// Validates: FR-PROF-002, FR-PROF-003, FR-PROF-009
import { HANDLE_CHANGE_EVERY_MS, HANDLE_HOLD_MS } from "@sd/contracts";
import { describe, expect, it } from "vitest";
import {
  HANDLE_REJECTION_CODE,
  availabilityReason,
  canChangeHandle,
  isHandleHeld,
  validateHandleForClaim,
} from "./handles";
import { TOKEN_TERMS } from "./profanity-lists";

const NOW = new Date("2026-12-02T10:00:00Z");

describe("validateHandleForClaim (§8.2)", () => {
  it("normalises input: trims, strips a leading @, lowercases", () => {
    expect(validateHandleForClaim("  @Meera_07 ")).toEqual({ ok: true, handle: "meera_07" });
    expect(validateHandleForClaim("riya.k")).toEqual({ ok: true, handle: "riya.k" });
  });

  it("enforces the pattern", () => {
    const invalid = [
      "ab", // too short
      "a".repeat(21), // too long
      "7up", // must start with a letter
      "me..ra", // no consecutive dots
      "meera.", // must not end with a dot
      "meera-k", // no hyphens
      "मीरा", // ASCII only
      "",
    ];
    for (const input of invalid) {
      expect(validateHandleForClaim(input)).toEqual({ ok: false, reason: "invalid" });
    }
  });

  it("refuses reserved handles and staff-looking variants (§8.2)", () => {
    for (const input of ["admin", "Support", "the_tape", "demo_ghost", "claude", "support.team"]) {
      expect(validateHandleForClaim(input)).toEqual({ ok: false, reason: "reserved" });
    }
  });

  it("refuses handles that hit the filter (FR-PROF-009)", () => {
    const term = TOKEN_TERMS[0] ?? "";
    expect(validateHandleForClaim(term)).toEqual({ ok: false, reason: "profane" });
  });

  it("answers every rejection with the same error code", () => {
    expect(new Set(Object.values(HANDLE_REJECTION_CODE))).toEqual(new Set(["handle_invalid"]));
    expect(availabilityReason("reserved")).toBe("reserved");
    expect(availabilityReason("profane")).toBe("invalid");
    expect(availabilityReason("invalid")).toBe("invalid");
  });
});

describe("change and hold windows (FR-PROF-003)", () => {
  it("allows a first change and then one every 30 days", () => {
    expect(canChangeHandle(null, NOW)).toBe(true);
    const justChanged = new Date(NOW.getTime() - HANDLE_CHANGE_EVERY_MS + 1);
    expect(canChangeHandle(justChanged, NOW)).toBe(false);
    const thirtyDaysAgo = new Date(NOW.getTime() - HANDLE_CHANGE_EVERY_MS);
    expect(canChangeHandle(thirtyDaysAgo, NOW)).toBe(true);
  });

  it("holds the old handle for 30 days", () => {
    const changedAt = new Date(NOW.getTime() - HANDLE_HOLD_MS + 1);
    expect(isHandleHeld("oldmeera", changedAt, NOW)).toBe(true);
    expect(isHandleHeld("oldmeera", new Date(NOW.getTime() - HANDLE_HOLD_MS), NOW)).toBe(false);
    expect(isHandleHeld(null, changedAt, NOW)).toBe(false);
    expect(isHandleHeld("oldmeera", null, NOW)).toBe(false);
  });
});
