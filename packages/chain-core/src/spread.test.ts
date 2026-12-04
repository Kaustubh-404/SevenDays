// Validates: FR-SPREAD-001, FR-SPREAD-007, FR-SPREAD-010, P-STATS-b
import { describe, expect, it } from "vitest";
import { SpreadNode } from "@sd/contracts";
import {
  SPREAD_ID_VECTORS,
  replyLevel,
  spreadId,
  spreadRowFromNode,
  toColumns,
  toSpreadNode,
} from "./spread";
import { R, S, W, drive, freshRoot } from "./testkit/fixtures";

describe("spreadId", () => {
  it.each(SPREAD_ID_VECTORS)("%s → %s", (uuid, id) => {
    expect(spreadId(uuid)).toBe(id);
    expect(spreadId(uuid.toUpperCase())).toBe(id);
  });

  it("pads small values and uses only the first 15 hex digits, shifted right by 1", () => {
    expect(spreadId("00000000-0000-0000-0000-000000000000")).toBe("0000000000");
    expect(spreadId("00000000-0000-4000-8000-000000000001")).toBe("000000008G"); // 0x400 >> 1 = 512 = 8·62 + 16
    expect(spreadId("3f2504e0-4f89-41d3-ffff-ffffffffffff")).toBe("AVE5HMaHUc");
  });

  it("rejects non-uuids", () => {
    expect(() => spreadId("not-a-uuid")).toThrow(TypeError);
  });
});

describe("projection (§7.1)", () => {
  const uuidA = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
  const uuidB = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

  it("reply levels: verified beats self-reported", () => {
    expect(replyLevel({ ghostReplied: "unknown" }, [])).toBe(0);
    expect(replyLevel({ ghostReplied: "yes" }, [])).toBe(1);
    expect(
      replyLevel({ ghostReplied: "no" }, [
        { verifiedAt: new Date("2026-12-04T00:00:00Z"), response: "heart" },
      ]),
    ).toBe(2);
    expect(
      replyLevel({ ghostReplied: "yes" }, [
        { verifiedAt: new Date("2026-12-04T00:00:00Z"), response: "not_now" },
      ]),
    ).toBe(1);
  });

  it("projects only the allowed fields, with short ids", () => {
    const parent = freshRoot(uuidA, "p-1");
    const { node } = drive(
      { ...parent, id: uuidB, parentId: uuidA, depth: 1, path: [uuidA, uuidB] },
      ["pass", W, S, R],
    );
    const sn = toSpreadNode(
      spreadRowFromNode(node, [{ verifiedAt: new Date("2026-12-04T00:00:00Z"), response: "none" }]),
    );
    expect(SpreadNode.parse(sn)).toEqual(sn);
    expect(sn).toEqual({
      id: "KjE2VKnfbK",
      p: "AVE5HMaHUc",
      d: 1,
      s: "l",
      e: "o",
      t: Math.floor(node.cursedAt.getTime() / 1000),
      lt: Math.floor(node.liftedAt!.getTime() / 1000),
      rp: 0,
      v: 1,
      demo: 0,
    });
    expect(JSON.stringify(sn)).not.toMatch(/p-1|deadline|player/);
  });

  it("bot-owned and demo nodes are flagged for the demo reel", () => {
    const row = spreadRowFromNode(freshRoot(uuidA), []);
    expect(toSpreadNode({ ...row, ownerIsBot: true }).demo).toBe(1);
    expect(toSpreadNode({ ...row, isDemo: true }).demo).toBe(1);
  });

  it("columns are index-aligned", () => {
    const a = toSpreadNode(spreadRowFromNode(freshRoot(uuidA), []));
    const b = toSpreadNode(spreadRowFromNode(freshRoot(uuidB), []));
    const cols = toColumns([a, b]);
    expect(cols.id).toEqual([a.id, b.id]);
    expect(Object.values(cols).every((c) => c.length === 2)).toBe(true);
  });

  it("never joins a city to a node (§7.1, FR-SPREAD-010)", () => {
    const row = { ...spreadRowFromNode(freshRoot(uuidA), []), city: "Pune" } as Parameters<typeof toSpreadNode>[0];
    expect(JSON.stringify(toSpreadNode(row))).not.toContain("Pune");
    expect(Object.keys(toColumns([toSpreadNode(row)]))).not.toContain("city");
  });
});
