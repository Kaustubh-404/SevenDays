// Validates: FR-AI-003, FR-AI-002
// The frozen opener system prompt: the TS constant equals prompts/opener.v1.md byte for byte, it carries the
// §14.4 rules and few-shot examples verbatim, it is long enough to cache, and the user turn has no nodeId.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { OPENER_SYSTEM_PROMPT_V1, buildOpenerUserTurn } from "../src/prompt";

const MD = readFileSync(new URL("../src/prompts/opener.v1.md", import.meta.url), "utf8");
const SPEC_PATH =
  process.env["SPEC_PATH"] ??
  fileURLToPath(new URL("../../../../Seven_Days_Spec.md", import.meta.url));

describe("opener prompt v1", () => {
  it("the constant is identical to prompts/opener.v1.md", () => {
    expect(OPENER_SYSTEM_PROMPT_V1).toBe(MD);
  });

  it("is comfortably above the 512-token cache minimum", () => {
    // Conservative estimate: ≥ 4 characters per token for English (Devanagari is denser in tokens).
    expect(MD.length / 4).toBeGreaterThan(1024);
    expect(MD.split(/\s+/).length).toBeGreaterThan(700);
  });

  it("contains the rules, examples and user-turn note", () => {
    expect(MD).toContain("Refer to the friend only as `{friend}`, and at most once per opener.");
    expect(MD).toContain(
      "If `includeCandleLink` is true, keep each opener at or below 230 characters",
    );
    expect(MD).toContain('"Text me back or the curse will get you 👻" → threat and curse talk.');
    expect(MD).toContain(
      "**User turn:** the validated request as JSON, minus `nodeId`. Nothing else.",
    );
  });

  it.skipIf(!existsSync(SPEC_PATH))("carries every §14.4 line verbatim", () => {
    const spec = readFileSync(SPEC_PATH, "utf8");
    const section = spec.slice(
      spec.indexOf("### 14.4 Prompt design"),
      spec.indexOf("### 14.5 Output schema"),
    );
    const quoted = section
      .split("\n")
      .filter((l) => l.startsWith("> ") && l.length > 2)
      .map((l) => l.slice(2));
    const bullets = section.split("\n").filter((l) => l.startsWith("- (") || l.startsWith('- "'));
    expect(quoted.length).toBeGreaterThanOrEqual(11);
    expect(bullets.length).toBe(9);
    for (const line of [...quoted, ...bullets]) expect(MD, line).toContain(line);
  });
});

describe("buildOpenerUserTurn", () => {
  it("sends the request minus nodeId, in a fixed key order", () => {
    const turn = buildOpenerUserTurn({
      nodeId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      lang: "hinglish",
      vibe: "warm",
      howWeKnew: "hostel",
      gap: "3-10y",
      memory: "{friend} and the terrace chai",
      includeCandleLink: true,
    });
    expect(turn).toBe(
      '{"lang":"hinglish","vibe":"warm","howWeKnew":"hostel","gap":"3-10y","memory":"{friend} and the terrace chai","includeCandleLink":true}',
    );
    expect(turn).not.toContain("nodeId");
  });
});
