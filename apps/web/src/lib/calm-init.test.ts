// Validates: FR-TAPE-005, FR-A11Y-004
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CALM_INIT_SCRIPT } from "./prefs";

describe("public/calm-init.js", () => {
  it("matches CALM_INIT_SCRIPT exactly (regenerate it if prefs.ts changes)", () => {
    const file = readFileSync(path.join(__dirname, "../../public/calm-init.js"), "utf8");
    expect(file).toContain(CALM_INIT_SCRIPT);
  });
});

describe("the pre-paint tier copy (UIP-03 companion)", () => {
  it("copies the cached tier onto <html data-tier>, calm wins, first visit is mid", () => {
    expect(CALM_INIT_SCRIPT).toContain('"sd.fxTier"');
    expect(CALM_INIT_SCRIPT).toContain('d.setAttribute("data-tier",on?"calm":t==="high"||t==="low"?t:"mid")');
  });
});
