// Validates: FR-SPREAD-004, FR-SPREAD-007, P-STATS-a
import { describe, expect, it } from "vitest";
import { statsDiff, statsProjection } from "./stats";
import type { StatsInput, StatsNodeRow } from "./stats";

const d = new Date("2026-12-03T10:00:00Z");
const node = (id: string, over: Partial<StatsNodeRow> = {}): StatsNodeRow => ({
  id,
  playerId: `p-${id}`,
  edge: "pass",
  depth: 1,
  isDemo: false,
  reachedOutAt: null,
  liftedAt: null,
  ghostReplied: "unknown",
  ...over,
});
const player = (id: string, over: Partial<StatsInput["players"][number]> = {}) => ({
  id,
  isBot: false,
  isDemo: false,
  city: null,
  cityOptIn: false,
  ...over,
});

describe("statsProjection (§7.4)", () => {
  it("counts each definition and excludes demo and bot rows", () => {
    const input: StatsInput = {
      players: [
        player("p-a", { city: "Pune", cityOptIn: true }),
        player("p-b", { city: "Pune", cityOptIn: true }),
        player("p-c", { city: "Pune", cityOptIn: true }),
        player("p-d", { city: "Austin", cityOptIn: true }),
        player("p-e"),
        player("p-kavya", { isBot: true, city: "Austin", cityOptIn: true }),
        player("p-demo", { isDemo: true }),
      ],
      nodes: [
        node("a", { edge: "root", depth: 0, reachedOutAt: d, liftedAt: d, ghostReplied: "yes" }),
        node("b", { depth: 1, reachedOutAt: d, liftedAt: d, ghostReplied: "yes" }),
        node("c", { depth: 2 }),
        node("d", { edge: "ghost", depth: 2 }),
        node("e", { depth: 3, ghostReplied: "yes", reachedOutAt: d, liftedAt: d }),
        node("kavya", { depth: 9, reachedOutAt: d, liftedAt: d }),
        node("demo", { edge: "demo", isDemo: true, depth: 12, reachedOutAt: d, liftedAt: d }),
      ],
      invites: [
        { kind: "pass", status: "claimed", fromNodeId: "a", claimedNodeId: "b" },
        { kind: "pass", status: "claimed", fromNodeId: "b", claimedNodeId: "c" },
        { kind: "pass", status: "open", fromNodeId: "b", claimedNodeId: null },
        { kind: "pass", status: "claimed", fromNodeId: "demo", claimedNodeId: null },
        { kind: "root", status: "claimed", fromNodeId: null, claimedNodeId: "a" },
      ],
      ghostLinks: [
        { nodeId: "a", verifiedAt: d, response: "heart" },
        { nodeId: "a", verifiedAt: d, response: "joined" },
        { nodeId: "b", verifiedAt: d, response: "none" },
        { nodeId: "kavya", verifiedAt: d, response: "heart" },
      ],
      bonds: [
        { status: "active", playerLo: "p-a", playerHi: "p-b", isDemo: false },
        { status: "pending", playerLo: "p-a", playerHi: "p-c", isDemo: false },
        { status: "active", playerLo: "p-a", playerHi: "p-kavya", isDemo: false },
        { status: "active", playerLo: "p-b", playerHi: "p-c", isDemo: true },
      ],
      rooms: [
        { status: "finished", isDemo: false, playerIds: ["p-a", "p-b"] },
        { status: "finished", isDemo: false, playerIds: ["p-a", "p-kavya"] },
        { status: "active", isDemo: false, playerIds: ["p-a", "p-c"] },
        { status: "finished", isDemo: false, playerIds: ["p-a"] },
      ],
    };
    expect(statsProjection(input)).toEqual({
      cursed: 5,
      passed: 2,
      reachedOut: 3,
      verified: 2,
      repliesSelf: 2, // b and e; a is verified (L2b) so it is not double counted
      repliesVerified: 1,
      replies: 3,
      ghostsJoined: 1,
      lifted: 3,
      maxDepth: 3,
      bonds: 1,
      gamesFinished: 1,
      cities: 1,
    });
  });

  it("diffs two snapshots", () => {
    const empty = statsProjection({
      nodes: [],
      invites: [],
      ghostLinks: [],
      bonds: [],
      rooms: [],
      players: [],
    });
    expect(statsDiff(empty, { ...empty, cursed: 2 })).toEqual([
      { key: "cursed", expected: 0, actual: 2 },
    ]);
  });
});
