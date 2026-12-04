// Validates: FR-WALL-004, FR-WALL-005, FR-WALL-007, FR-WALL-008, FR-WALL-010, FR-WALL-011,
// FR-PROF-009
import { describe, expect, it } from "vitest";
import {
  canSeePolaroid,
  decodeWallCursor,
  encodeWallCursor,
  reactionVisibility,
  validateCaption,
  validateTags,
  wallRules,
} from "./wall";
import type { PolaroidVisibilityInput } from "./wall";

const AUTHOR = "author-1";
const VIEWER = "viewer-1";
const base: PolaroidVisibilityInput = {
  viewer: VIEWER,
  author: AUTHOR,
  activeBond: true,
  blockedEitherWay: false,
  hiddenAt: null,
  deletedAt: null,
  hiddenForViewer: false,
};
const NOW = new Date("2026-12-02T10:00:00Z");

describe("canSeePolaroid (FR-WALL-005)", () => {
  it("shows it to an active bond", () => {
    expect(canSeePolaroid(base)).toBe(true);
  });

  it("shows it to the author, bond or not", () => {
    expect(canSeePolaroid({ ...base, viewer: AUTHOR, activeBond: false })).toBe(true);
  });

  it("hides it from a non-bond", () => {
    expect(canSeePolaroid({ ...base, activeBond: false })).toBe(false);
  });

  it("hides it the moment a bond ends or a block lands", () => {
    expect(canSeePolaroid({ ...base, activeBond: false })).toBe(false);
    expect(canSeePolaroid({ ...base, blockedEitherWay: true })).toBe(false);
    expect(canSeePolaroid({ ...base, viewer: AUTHOR, blockedEitherWay: true })).toBe(false);
  });

  it("hides a deleted or reported Polaroid", () => {
    expect(canSeePolaroid({ ...base, deletedAt: NOW })).toBe(false);
    expect(canSeePolaroid({ ...base, hiddenForViewer: true })).toBe(false);
    // 3 distinct reporters: hidden for everyone pending review, the author included.
    expect(canSeePolaroid({ ...base, hiddenAt: NOW })).toBe(false);
    expect(canSeePolaroid({ ...base, viewer: AUTHOR, hiddenAt: NOW })).toBe(false);
  });
});

describe("validateTags (FR-WALL-004, P-BOND-h)", () => {
  const bonds = ["p1", "p2", "p3", "p4", "p5", "p6"];

  it("accepts up to 5 active bonds", () => {
    expect(validateTags(bonds, ["p1", "p2"])).toEqual({ ok: true, tags: ["p1", "p2"] });
    expect(validateTags(bonds, bonds.slice(0, 5)).ok).toBe(true);
  });

  it("collapses duplicates before counting", () => {
    expect(validateTags(bonds, ["p1", "p1", "p1"])).toEqual({ ok: true, tags: ["p1"] });
  });

  it("refuses a 6th tag", () => {
    expect(validateTags(bonds, bonds)).toEqual({ ok: false, code: "invalid_request" });
  });

  it("refuses a tag that isn't an active bond", () => {
    expect(validateTags(bonds, ["p1", "stranger"])).toEqual({ ok: false, code: "not_bonded" });
    expect(validateTags([], ["p1"])).toEqual({ ok: false, code: "not_bonded" });
  });
});

describe("reactionVisibility (FR-WALL-008)", () => {
  it("shows who reacted only to the author, and totals to nobody", () => {
    expect(reactionVisibility(true)).toEqual({ own: true, whoReacted: true, totals: false });
    expect(reactionVisibility(false)).toEqual({ own: true, whoReacted: false, totals: false });
  });
});

describe("validateCaption (FR-WALL-004)", () => {
  it("accepts a short caption and trims it", () => {
    expect(validateCaption("  chai, 2019  ")).toEqual({ ok: true, caption: "chai, 2019" });
    expect(validateCaption("")).toEqual({ ok: true, caption: "" });
  });

  it("refuses captions over 280 characters", () => {
    expect(validateCaption("x".repeat(281))).toEqual({ ok: false, code: "invalid_request" });
    expect(validateCaption("x".repeat(280)).ok).toBe(true);
  });

  it("refuses links", () => {
    for (const caption of ["see https://example.com", "www.example.com", "look at example.com/x"]) {
      expect(validateCaption(caption)).toEqual({ ok: false, code: "caption_has_url" });
    }
  });

  it("runs the text filter", () => {
    expect(validateCaption("that one night in Assam").ok).toBe(true);
  });
});

describe("wallPageCursor (FR-WALL-007)", () => {
  it("round-trips created_at and id through base64url", () => {
    const cursor = { createdAt: NOW, id: "0f9c1d2e-3b4a-4c5d-8e6f-7a8b9c0d1e2f" };
    const encoded = encodeWallCursor(cursor);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeWallCursor(encoded)).toEqual(cursor);
    expect(wallRules.wallPageCursor.decode(wallRules.wallPageCursor.encode(cursor))).toEqual(cursor);
  });

  it("rejects junk instead of throwing", () => {
    expect(decodeWallCursor("")).toBeNull();
    expect(decodeWallCursor("not base64!!")).toBeNull();
    expect(decodeWallCursor(encodeWallCursor({ createdAt: NOW, id: "" }))).toBeNull();
    // A well-formed cursor with a nonsense date.
    expect(decodeWallCursor("bm90LWEtZGF0ZXxpZA")).toBeNull();
  });
});
