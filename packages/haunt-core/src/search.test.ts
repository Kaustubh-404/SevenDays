// Validates: FR-BOND-011, FR-BOND-012, FR-BOND-013, FR-PROF-008
import { describe, expect, it } from "vitest";
import { normaliseSearch, searchVisible } from "./search";

describe("normaliseSearch (§8.5)", () => {
  it("accepts an exact normalised handle", () => {
    expect(normaliseSearch(" @Meera_07 ")).toEqual({ ok: true, handle: "meera_07" });
  });

  it("refuses anything that isn't a handle with 400 invalid_handle_input", () => {
    for (const input of ["", "@", "me", "meera k", "Meera Kapoor", "meera.", "a..b", "x".repeat(41)]) {
      expect(normaliseSearch(input)).toEqual({ ok: false, code: "invalid_handle_input" });
    }
  });
});

describe("searchVisible (P-BOND-f)", () => {
  it("returns the card only for an exact match with no block and no hide", () => {
    expect(searchVisible({ found: true, blockedEitherWay: false, searchHidden: false })).toBe(true);
  });

  it("gives the identical negative answer for not-found, blocked and hidden", () => {
    const notFound = searchVisible({ found: false, blockedEitherWay: false, searchHidden: false });
    const blocked = searchVisible({ found: true, blockedEitherWay: true, searchHidden: false });
    const hidden = searchVisible({ found: true, blockedEitherWay: false, searchHidden: true });
    expect([notFound, blocked, hidden]).toEqual([false, false, false]);
  });
});
