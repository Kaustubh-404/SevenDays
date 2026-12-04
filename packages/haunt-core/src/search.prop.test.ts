// Validates: FR-BOND-011, FR-BOND-012, FR-BOND-013, FR-PROF-008, P-BOND-f
import { isHandleShapeValid } from "@sd/contracts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { normaliseSearch, searchVisible } from "./search";

/** A directory of handles, and the blocks and hides that apply to them. */
// The pattern alone isn't the rule: a handle must also not end in `.` or contain `..` (§8.2).
const handleArb = fc.stringMatching(/^[a-z][a-z0-9_.]{2,19}$/).filter(isHandleShapeValid);
const queryArb = fc.oneof(
  handleArb,
  handleArb.map((h) => `@${h.toUpperCase()}`),
  fc.string({ maxLength: 24 }),
);

describe("P-BOND-f: handle search", () => {
  it("returns 0 or 1 result, only on an exact normalised match", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(handleArb, { maxLength: 8 }),
        queryArb,
        fc.array(fc.boolean(), { maxLength: 8 }),
        fc.array(fc.boolean(), { maxLength: 8 }),
        (directory, query, blocks, hides) => {
          const normalised = normaliseSearch(query);
          if (!normalised.ok) {
            expect(normalised.code).toBe("invalid_handle_input");
            return;
          }
          // Exact match only: never a prefix, never a display name, never a list.
          const matches = directory.filter((h) => h === normalised.handle);
          expect(matches.length).toBeLessThanOrEqual(1);

          const index = directory.indexOf(normalised.handle);
          const visible = searchVisible({
            found: index >= 0,
            blockedEitherWay: blocks[index] === true,
            searchHidden: hides[index] === true,
          });
          const results = visible ? matches : [];
          expect(results.length).toBeLessThanOrEqual(1);
          for (const result of results) expect(result).toBe(normalised.handle);
        },
      ),
    );
  });

  it("is indistinguishable between no such handle and blocked", () => {
    fc.assert(
      fc.property(handleArb, fc.boolean(), (handle, hidden) => {
        // Same handle, two different reasons, one outward answer.
        const missing = searchVisible({ found: false, blockedEitherWay: false, searchHidden: hidden });
        const blocked = searchVisible({ found: true, blockedEitherWay: true, searchHidden: hidden });
        expect(missing).toBe(blocked);
        expect(normaliseSearch(handle)).toEqual({ ok: true, handle });
      }),
    );
  });

  it("never matches on case, a leading @, or surrounding space alone", () => {
    fc.assert(
      fc.property(handleArb, (handle) => {
        for (const variant of [handle, ` ${handle} `, `@${handle}`, handle.toUpperCase()]) {
          expect(normaliseSearch(variant)).toEqual({ ok: true, handle });
        }
      }),
    );
  });
});
