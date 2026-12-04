// Validates: FR-WALL-005
// The NEW RELEASE sticker window (24 h from created-at) and the date-back imprint.
import { describe, expect, it } from "vitest";
import { isNewRelease, NEW_RELEASE_MS, stampDate } from "./format";

describe("isNewRelease", () => {
  const now = new Date("2026-12-04T09:00:00Z");
  it("is new from the moment it's posted until just before 24 h", () => {
    expect(isNewRelease(now.toISOString(), now)).toBe(true);
    expect(isNewRelease(new Date(now.getTime() - NEW_RELEASE_MS + 1).toISOString(), now)).toBe(
      true,
    );
  });
  it("is not new at 24 h, in the future, or with a bad date", () => {
    expect(isNewRelease(new Date(now.getTime() - NEW_RELEASE_MS).toISOString(), now)).toBe(false);
    expect(isNewRelease(new Date(now.getTime() + 60_000).toISOString(), now)).toBe(false);
    expect(isNewRelease("not a date", now)).toBe(false);
  });
  it("stamps the date in the date-back format", () => {
    expect(stampDate("2026-12-03T12:00:00Z")).toBe("03 DEC 2026");
    expect(stampDate("nope")).toBe("");
  });
});
