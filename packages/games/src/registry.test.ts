// Validates: FR-ENGINE-002, FR-ENGINE-008, FR-G-COFFIN-004, FR-G-TRACK-002
import { ROOM_KINDS } from "@sd/contracts";
import { describe, expect, it } from "vitest";
import { ARCADE_TILES, tileFor } from "./registry";

describe("Arcade tiles (§9.8)", () => {
  it("lists every game once, in spec order, with its tag, length and mode", () => {
    expect(ARCADE_TILES.map((t) => t.kind)).toEqual([...ROOM_KINDS]);
    expect(ARCADE_TILES.map((t) => [t.name, t.tag, t.length])).toEqual([
      ["Since We Last Spoke", "catch-up", "2–4 min"],
      ["Remember When", "catch-up", "2–4 min"],
      ["Coffin Drop", "quick", "3–6 min"],
      ["Trick or Treat", "quick", "2 min"],
      ["Tracking", "live", "3–5 min"],
    ]);
    expect(tileFor("since_we_last_spoke")).toMatchObject({ e2e: true, mode: "sealed_rounds" });
    expect(tileFor("coffin_drop")).toMatchObject({ e2e: false, mode: "alternating_turns", maxMoves: 42 });
    expect(tileFor("tracking")).toMatchObject({ shipped: false, flag: "tracking", mode: "realtime", maxMoves: 0 });
    for (const t of ARCADE_TILES) expect(t.keyboard.length).toBeGreaterThan(0);
  });
});
