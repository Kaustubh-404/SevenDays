// Validates: FR-SAFE-002, FR-PROF-011, FR-WHISPER-001, FR-PRIV-009, FR-AI-010
// Copy completeness and lint (guard G2 backstop): every en key exists in hinglish and hi, placeholders match,
// no banned phrase anywhere, OSD lines ≤ 32 characters, and the §17.12 deck is verbatim.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { WHISPER_KINDS } from "@sd/contracts";
import type { WhisperKind } from "@sd/contracts";
import { describe, expect, it } from "vitest";
import {
  BANNED_COPY,
  BANNED_COPY_ALLOW,
  COPY,
  COPY_IDS,
  LANG_LABEL,
  OSD_IDS,
  OSD_MAX,
  OSD_SAMPLE_VARS,
  detectLang,
  en,
  findBanned,
  hi,
  hinglish,
  interpolate,
  isCopyId,
  rwResultId,
  swlsResultId,
  t,
  totVerdictId,
  whisperCopyId,
  whisperText,
} from "../src/index";
import type { CopyId } from "../src/index";

const LANGS = ["en", "hinglish", "hi"] as const;
const placeholders = (s: string) =>
  [...new Set(s.match(/\{[A-Za-z_][A-Za-z0-9_]*\}/g) ?? [])].sort();
const SPEC_PATH =
  process.env["SPEC_PATH"] ??
  fileURLToPath(new URL("../../../../Seven_Days_Spec.md", import.meta.url));
const specAvailable = existsSync(SPEC_PATH);

describe("copy tables", () => {
  it("hinglish and hi have exactly the en keys, none empty", () => {
    const keys = Object.keys(en).sort();
    expect(Object.keys(hinglish).sort()).toEqual(keys);
    expect(Object.keys(hi).sort()).toEqual(keys);
    for (const lang of LANGS)
      for (const id of COPY_IDS) expect(COPY[lang][id].trim(), `${lang} ${id}`).not.toBe("");
  });

  it("contains all 108 §17.12 IDs", () => {
    const deck = COPY_IDS.filter((id) => /^CP-[A-Z]+-\d\d$/.test(id));
    expect(deck).toHaveLength(108);
  });

  it("uses the same placeholders in every language", () => {
    for (const id of COPY_IDS) {
      const want = placeholders(en[id]);
      expect(placeholders(hinglish[id]), `hinglish ${id}`).toEqual(want);
      expect(placeholders(hi[id]), `hi ${id}`).toEqual(want);
    }
  });

  it("has no banned phrase in any string (except the documented allow-list)", () => {
    const offenders: string[] = [];
    for (const lang of LANGS) {
      for (const id of COPY_IDS) {
        const allowed = BANNED_COPY_ALLOW[id] ?? [];
        const hits = findBanned(COPY[lang][id], BANNED_COPY).filter((h) => !allowed.includes(h));
        if (hits.length > 0) offenders.push(`${lang} ${id}: ${hits.join(", ")}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("allow-list entries are real (each allowed word actually occurs)", () => {
    for (const [id, words] of Object.entries(BANNED_COPY_ALLOW) as [CopyId, readonly string[]][]) {
      for (const w of words) expect(findBanned(en[id], [w]), `${id} ${w}`).toEqual([w]);
    }
  });

  it("keeps OSD lines ≤ 32 characters with realistic values", () => {
    for (const lang of LANGS) {
      for (const id of OSD_IDS) {
        const s = t(id, lang, OSD_SAMPLE_VARS);
        expect([...s].length, `${lang} ${id}: ${s}`).toBeLessThanOrEqual(OSD_MAX);
      }
    }
  });

  it("flags the Hindi table for native review", () => {
    const src = readFileSync(new URL("../src/strings.hi.ts", import.meta.url), "utf8");
    expect(src.toLowerCase()).toContain("needs native review");
  });

  it("keeps the spec-quoted additions verbatim", () => {
    expect(en["CP-SAFE-pick_drifted"]).toBe(
      "Pick someone you drifted from, not someone who asked for space.",
    );
    expect(en["CP-SAFE-not_asked_away"]).toBe("They haven't asked me to stay away.");
    expect(en["CP-SAFE-cut_off"]).toBe(
      "If someone cut you off, this isn't the way back. That's okay.",
    );
    expect(en["CP-SAFE-report_confirm"]).toBe(
      "Thanks. We'll look within 24 hours. You can also block them.",
    );
    expect(en["CP-ERR-claimed_title"]).toBe("This tape already found its person");
    expect(en["CP-ERR-search_rate"]).toBe("Too many séances. Try again in a few minutes.");
    expect(en["CP-PROF-deleted"]).toBe("Your Haunt is gone. The tape remembers nothing.");
    expect(en["CP-SPREAD-live_lost"]).toBe("Live feed lost — refreshing every few seconds");
    expect(en["CP-GAME-swls_tie"]).toBe("The tape can't decide");
    expect(en["CP-REMIND-d1"]).toBe("The tape is still in your VCR. One text lifts it.");
    expect(en["CP-REMIND-d6"]).toBe("Last night of the curse. Your draft is ready.");
    expect(en["CP-CANDLE-line_flickering"]).toBe(
      "This candle's flickering. A 2-minute game would do it.",
    );
    expect(en["CP-WA-summon"]).toBe("You've been summoned 🕯 {title} — pick a time: {link}");
    expect(en["CP-WA-relight"]).toBe("🕯 lit a candle for you on Seven Days");
  });
});

describe.skipIf(!specAvailable)("§17.12 deck matches the spec verbatim", () => {
  it("English and Hinglish columns", () => {
    const spec = readFileSync(SPEC_PATH, "utf8");
    const start = spec.indexOf("### 17.12 Copy deck");
    const end = spec.indexOf("(108 strings.", start);
    const rows = spec
      .slice(start, end)
      .split("\n")
      .filter((l) => l.startsWith("| CP-"))
      .map((l) => l.split("|").map((c) => c.trim()));
    expect(rows).toHaveLength(108);
    for (const [, id, , english, hinglishText] of rows) {
      expect(isCopyId(id ?? ""), String(id)).toBe(true);
      const cid = id as CopyId;
      expect(en[cid], cid).toBe(english);
      expect(hinglish[cid], cid).toBe(hinglishText);
    }
  });
});

describe("t()", () => {
  it("interpolates {name}-style vars and leaves unknown ones", () => {
    expect(t("CP-TAPE-08", "en", { name: "Riya" })).toBe("Passed to you by Riya.");
    expect(t("CP-CURSE-15", "en")).toBe("Did {friend} reply? (only you see this)");
    expect(t("CP-CURSE-02", "hinglish", { n: 2 })).toBe("COPY 2 / 3");
  });

  it("inserts values literally (no $& patterns, no re-expansion)", () => {
    expect(interpolate("a {x} b", { x: "$& {y}", y: "nope" })).toBe("a $& {y} b");
  });

  it("falls back to English for an unknown language table", () => {
    expect(t("CP-HOME-02", "xx" as never)).toBe(en["CP-HOME-02"]);
  });

  it("LANG_LABEL matches the CP-AI-02 chips", () => {
    expect(Object.values(LANG_LABEL).join(" · ")).toBe(en["CP-AI-02"]);
  });
});

describe("detectLang", () => {
  it("defaults to English and only suggests Hinglish for India signals", () => {
    expect(detectLang(["en-US"], "America/New_York")).toEqual({
      ui: "en",
      suggestion: null,
      offerHindi: false,
    });
    expect(detectLang(["en-IN", "en"], "Asia/Kolkata").suggestion).toBe("hinglish");
    expect(detectLang(["en-GB"], "Asia/Calcutta").suggestion).toBe("hinglish");
    expect(detectLang(["ta"], null).suggestion).toBe("hinglish");
    expect(detectLang(["hi-IN"], "Europe/London")).toEqual({
      ui: "en",
      suggestion: "hinglish",
      offerHindi: true,
    });
    expect(detectLang([], undefined).ui).toBe("en");
  });
});

describe("whispers", () => {
  it("renders every whisper kind in every language", () => {
    for (const kind of WHISPER_KINDS as readonly WhisperKind[]) {
      for (const lang of LANGS) {
        const s = whisperText(kind, {}, lang, {
          handle: "@moth",
          game: "Coffin Drop",
          title: "Chai",
          date: "Sat",
        });
        expect(s.length).toBeGreaterThan(0);
        expect(s).not.toMatch(/\{(handle|game|title|date)\}/);
      }
    }
  });

  it("honours payload variants", () => {
    expect(whisperCopyId("summon_new", { cancelled: true })).toBe(
      "CP-WHISPER-summon_new_cancelled",
    );
    expect(whisperCopyId("summon_new", { rise: 2 })).toBe("CP-WHISPER-summon_new_risen");
    expect(whisperCopyId("reaction", { count: 3 })).toBe("CP-WHISPER-reaction_batched");
    expect(whisperCopyId("reaction", { count: 1 })).toBe("CP-WHISPER-reaction");
    expect(whisperCopyId("curse_reminder", { day: 3 })).toBe("CP-REMIND-d3");
    expect(whisperCopyId("curse_reminder", { lapsed: true })).toBe(
      "CP-WHISPER-curse_reminder_lapsed",
    );
    expect(whisperCopyId("ghost_lit", { response: "joined" })).toBe("CP-WHISPER-ghost_lit_joined");
    expect(whisperText("reaction", { count: 3 }, "en", { handle: "Meera" })).toBe(
      "Meera and 2 others reacted to your Polaroid.",
    );
  });
});

describe("game result lines", () => {
  it("maps scores to lines", () => {
    expect(swlsResultId(1, 1)).toBe("CP-GAME-swls_tie");
    expect(swlsResultId(2, 0)).toBe("CP-GAME-swls_win");
    expect(swlsResultId(0, 2)).toBe("CP-GAME-swls_lose");
    expect([3, 2, 1, 0].map(rwResultId)).toEqual([
      "CP-GAME-rw_3",
      "CP-GAME-rw_2",
      "CP-GAME-rw_1",
      "CP-GAME-rw_0",
    ]);
    expect([100, 80, 79, 50, 49, 20, 19, 0].map(totVerdictId)).toEqual([
      "CP-GAME-tot_high",
      "CP-GAME-tot_high",
      "CP-GAME-tot_mid",
      "CP-GAME-tot_mid",
      "CP-GAME-tot_low",
      "CP-GAME-tot_low",
      "CP-GAME-tot_none",
      "CP-GAME-tot_none",
    ]);
  });
});
