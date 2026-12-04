// Validates: FR-AI-006, P-AI-b
// The §14.7 template deck: T1–T13 verbatim, ≥ 5 per language, every language × tone covered, no near-duplicates.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DRAFT_TONES, LANGS } from "@sd/contracts";
import { describe, expect, it } from "vitest";
import { similarity } from "../src/opener-validator";
import { TEMPLATES } from "../src/templates";

const SPEC_PATH =
  process.env["SPEC_PATH"] ??
  fileURLToPath(new URL("../../../../Seven_Days_Spec.md", import.meta.url));

describe("template deck", () => {
  it("has ≥ 5 templates per language, ≥ 12 in total, unique ids", () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const lang of LANGS)
      expect(TEMPLATES.filter((t) => t.lang === lang).length).toBeGreaterThanOrEqual(5);
  });

  it("covers every language × tone", () => {
    for (const lang of LANGS) {
      for (const tone of DRAFT_TONES) {
        expect(
          TEMPLATES.some((t) => t.lang === lang && t.tone === tone),
          `${lang} ${tone}`,
        ).toBe(true);
      }
    }
  });

  it("has no near-duplicates within a language (similarity ≤ 0.8)", () => {
    for (const lang of LANGS) {
      const ts = TEMPLATES.filter((t) => t.lang === lang);
      for (let i = 0; i < ts.length; i++) {
        for (let j = i + 1; j < ts.length; j++) {
          const a = ts[i];
          const b = ts[j];
          if (a && b)
            expect(similarity(a.text, b.text), `${a.id}/${b.id}`).toBeLessThanOrEqual(0.8);
        }
      }
    }
  });

  it.skipIf(!existsSync(SPEC_PATH))("T1–T13 match §14.7 verbatim", () => {
    const spec = readFileSync(SPEC_PATH, "utf8");
    const section = spec.slice(
      spec.indexOf("### 14.7 Template deck"),
      spec.indexOf("### 14.8 Caching"),
    );
    const rows = section
      .split("\n")
      .filter((l) => /^\| T\d+ \|/.test(l))
      .map((l) => l.split("|").map((c) => c.trim()));
    expect(rows).toHaveLength(13);
    for (const [, id, lang, tone, quoted] of rows) {
      const tpl = TEMPLATES.find((t) => t.id === id);
      expect(tpl, id).toBeDefined();
      expect(tpl).toMatchObject({ lang, tone, text: (quoted ?? "").replace(/^"|"$/g, "") });
    }
  });
});
