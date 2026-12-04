// Validates: FR-WALL-004, FR-WALL-005, FR-WALL-007, FR-WALL-008, FR-SAFE-004,
// P-BOND-e, P-BOND-h
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  canSeePolaroid,
  decodeWallCursor,
  encodeWallCursor,
  reactionVisibility,
  validateTags,
} from "./wall";

const PLAYERS = ["p0", "p1", "p2", "p3", "p4"] as const;
const playerArb = fc.constantFrom(...PLAYERS);
const pairKeyOf = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** A random friendship graph plus a random block list. */
const graphArb = fc
  .record({
    bonds: fc.uniqueArray(fc.tuple(playerArb, playerArb).filter(([a, b]) => a !== b), {
      maxLength: 10,
      selector: ([a, b]) => pairKeyOf(a, b),
    }),
    blocks: fc.uniqueArray(fc.tuple(playerArb, playerArb).filter(([a, b]) => a !== b), {
      maxLength: 6,
    }),
  })
  .map(({ bonds, blocks }) => {
    const active = new Set(bonds.map(([a, b]) => pairKeyOf(a, b)));
    const blocked = new Set(blocks.map(([a, b]) => `${a}>${b}`));
    // §8.10: a block ends the bond, so a blocked pair is never an active bond.
    for (const [a, b] of blocks) active.delete(pairKeyOf(a, b));
    return {
      hasBond: (a: string, b: string): boolean => active.has(pairKeyOf(a, b)),
      blockedEitherWay: (a: string, b: string): boolean =>
        blocked.has(`${a}>${b}`) || blocked.has(`${b}>${a}`),
      activeBondIdsOf: (a: string): string[] =>
        PLAYERS.filter((other) => other !== a && active.has(pairKeyOf(a, other))),
    };
  });

describe("P-BOND-e: Polaroids and reactor lists are readable only by owner or active bond", () => {
  it("over random graphs and read attempts", () => {
    fc.assert(
      fc.property(
        graphArb,
        playerArb,
        playerArb,
        fc.boolean(),
        fc.boolean(),
        (graph, viewer, author, hidden, deleted) => {
          const visible = canSeePolaroid({
            viewer,
            author,
            activeBond: graph.hasBond(viewer, author),
            blockedEitherWay: graph.blockedEitherWay(viewer, author),
            hiddenAt: hidden ? new Date() : null,
            deletedAt: deleted ? new Date() : null,
            hiddenForViewer: false,
          });

          const expected =
            !hidden &&
            !deleted &&
            !graph.blockedEitherWay(viewer, author) &&
            (viewer === author || graph.hasBond(viewer, author));
          expect(visible).toBe(expected);

          // A tag never grants visibility, and only the author sees who reacted.
          expect(reactionVisibility(viewer === author).whoReacted).toBe(viewer === author);
          expect(reactionVisibility(viewer === author).totals).toBe(false);
        },
      ),
    );
  });
});

describe("P-BOND-h: a Polaroid tags at most 5 players, each an active bond of the author", () => {
  it("over random tag sets", () => {
    fc.assert(
      fc.property(graphArb, playerArb, fc.array(playerArb, { maxLength: 8 }), (graph, author, tags) => {
        const bonds = graph.activeBondIdsOf(author);
        const res = validateTags(bonds, tags);
        const unique = [...new Set(tags)];
        if (res.ok) {
          expect(res.tags.length).toBeLessThanOrEqual(5);
          expect(new Set(res.tags).size).toBe(res.tags.length);
          for (const tag of res.tags) {
            expect(bonds).toContain(tag);
            expect(tag).not.toBe(author);
            expect(graph.blockedEitherWay(author, tag)).toBe(false);
          }
          expect(res.tags).toEqual(unique);
        } else {
          const tooMany = unique.length > 5;
          const stranger = unique.some((t) => !bonds.includes(t));
          expect(tooMany || stranger).toBe(true);
        }
      }),
    );
  });
});

describe("wall cursor", () => {
  it("round-trips every created_at and id", () => {
    fc.assert(
      fc.property(
        fc.date({
          min: new Date("2020-01-01T00:00:00Z"),
          max: new Date("2040-01-01T00:00:00Z"),
          noInvalidDate: true,
        }),
        fc.uuid({ version: 4 }),
        (createdAt, id) => {
          const encoded = encodeWallCursor({ createdAt, id });
          expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
          expect(decodeWallCursor(encoded)).toEqual({ createdAt, id });
        },
      ),
    );
  });
});
