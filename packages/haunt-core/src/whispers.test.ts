// Validates: FR-WHISPER-002, FR-WHISPER-003, FR-WHISPER-005
import { describe, expect, it } from "vitest";
import { dedupeKey, deepLink, unreadBadge, utcHour, whisperDedupe } from "./whispers";

const ME = "me-1";

describe("dedupe buckets (§8.7 table)", () => {
  it("keys bond whispers on the bond id alone", () => {
    expect(whisperDedupe(ME, { kind: "bond_request", bondId: "b1" })).toEqual({
      key: dedupeKey(ME, "bond_request", "b1"),
      recipient: ME,
      kind: "bond_request",
      subjectId: "b1",
      bucket: "",
    });
    expect(whisperDedupe(ME, { kind: "bond_formed", bondId: "b1" }).bucket).toBe("");
  });

  it("keys your_turn on room id + version", () => {
    const first = whisperDedupe(ME, { kind: "your_turn", roomId: "r1", version: 3 });
    const second = whisperDedupe(ME, { kind: "your_turn", roomId: "r1", version: 4 });
    expect(first.bucket).toBe("3");
    expect(first.key).not.toBe(second.key);
    expect(whisperDedupe(ME, { kind: "your_turn", roomId: "r1", version: 3 }).key).toBe(first.key);
  });

  it("batches reaction whispers by polaroid id + UTC hour", () => {
    const at = new Date("2026-12-02T10:45:00Z");
    const sameHour = new Date("2026-12-02T10:05:00Z");
    const nextHour = new Date("2026-12-02T11:05:00Z");
    expect(utcHour(at)).toBe("2026-12-02T10");
    expect(whisperDedupe(ME, { kind: "reaction", polaroidId: "p1", at }).key).toBe(
      whisperDedupe(ME, { kind: "reaction", polaroidId: "p1", at: sameHour }).key,
    );
    expect(whisperDedupe(ME, { kind: "reaction", polaroidId: "p1", at }).key).not.toBe(
      whisperDedupe(ME, { kind: "reaction", polaroidId: "p1", at: nextHour }).key,
    );
  });

  it("keys summon_new on summon id + rise number", () => {
    expect(whisperDedupe(ME, { kind: "summon_new", summonId: "s1", rise: 0 }).bucket).toBe("0");
    expect(whisperDedupe(ME, { kind: "summon_new", summonId: "s1", rise: 2 }).bucket).toBe("2");
    expect(whisperDedupe(ME, { kind: "summon_confirmed", summonId: "s1" }).bucket).toBe("");
  });

  it("keys candle_flickering on bond id + entry count and curse_reminder on node id + day", () => {
    expect(whisperDedupe(ME, { kind: "candle_flickering", bondId: "b1", entry: 2 }).bucket).toBe("2");
    expect(whisperDedupe(ME, { kind: "curse_reminder", nodeId: "n1", day: 3 }).bucket).toBe("3");
    expect(whisperDedupe(ME, { kind: "curse_reminder", nodeId: "n1", day: 6 }).key).not.toBe(
      whisperDedupe(ME, { kind: "curse_reminder", nodeId: "n1", day: 3 }).key,
    );
  });

  it("separates recipients", () => {
    expect(whisperDedupe("a", { kind: "bond_formed", bondId: "b1" }).key).not.toBe(
      whisperDedupe("b", { kind: "bond_formed", bondId: "b1" }).key,
    );
  });
});

describe("deepLink (FR-WHISPER-005, §8.7 table)", () => {
  it("links every kind to its subject", () => {
    expect(deepLink({ kind: "bond_request" })).toBe("/haunt#requests");
    expect(deepLink({ kind: "bond_formed", handle: "meera" })).toBe("/u/meera");
    expect(deepLink({ kind: "your_turn", roomId: "r1", token: "tok" })).toBe("/g/tok");
    expect(deepLink({ kind: "your_turn", roomId: "r1" })).toBe("/arcade#room-r1");
    expect(deepLink({ kind: "game_finished", roomId: "r1" })).toBe("/arcade#room-r1");
    expect(deepLink({ kind: "polaroid_tagged", polaroidId: "p1" })).toBe("/wall#p1");
    expect(deepLink({ kind: "reaction", polaroidId: "p1" })).toBe("/wall#p1");
    expect(deepLink({ kind: "summon_new", summonId: "s1" })).toBe("/summons#s1");
    expect(deepLink({ kind: "summon_confirmed", summonId: "s1" })).toBe("/summons#s1");
    expect(deepLink({ kind: "candle_flickering", handle: "meera" })).toBe("/u/meera");
    expect(deepLink({ kind: "curse_reminder" })).toBe("/curse");
    expect(deepLink({ kind: "ghost_lit" })).toBe("/curse");
    expect(deepLink({ kind: "ghost_lit", handle: "meera" })).toBe("/u/meera");
  });
});

describe("unreadBadge (FR-WHISPER-003)", () => {
  it("caps at 9+", () => {
    expect(unreadBadge(0)).toBe("");
    expect(unreadBadge(-2)).toBe("");
    expect(unreadBadge(1)).toBe("1");
    expect(unreadBadge(9)).toBe("9");
    expect(unreadBadge(10)).toBe("9+");
    expect(unreadBadge(240)).toBe("9+");
  });
});
