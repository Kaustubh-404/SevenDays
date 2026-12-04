// Validates: FR-SAFE-007
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./supabase", () => ({ db: () => ({}) }));
const { limitScale } = await import("./rate-limit");

describe("RATE_LIMIT_SCALE (previews only)", () => {
  it("is ignored in production", () => {
    expect(limitScale({ VERCEL_ENV: "production", RATE_LIMIT_SCALE: "50" })).toBe(1);
  });
  it("scales previews and local runs by a sane integer", () => {
    expect(limitScale({ VERCEL_ENV: "preview", RATE_LIMIT_SCALE: "10" })).toBe(10);
    expect(limitScale({ RATE_LIMIT_SCALE: "3" })).toBe(3);
    expect(limitScale({})).toBe(1);
  });
  it("falls back to 1 for junk", () => {
    for (const v of ["0", "-2", "1.5", "101", "lots", ""]) expect(limitScale({ VERCEL_ENV: "preview", RATE_LIMIT_SCALE: v })).toBe(1);
  });
});
