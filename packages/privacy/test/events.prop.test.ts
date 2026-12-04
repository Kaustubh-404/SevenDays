// Validates: FR-PRIV-005, P-PRIV-d
// P-PRIV-d: `events.meta` holds only the whitelisted keys (channel, lang, game_kind, step, found) with enum or
// boolean values. Any other key, any free-text value, or a non-boolean `found` is rejected.
import {
  CLIENT_EVENT_TYPES,
  ClientEventRequest,
  EVENT_META_KEYS,
  EventMeta,
  META_CHANNEL,
  META_GAME_KIND,
  META_STEP,
} from "@sd/contracts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

const ENUMS: Record<string, readonly string[]> = {
  channel: META_CHANNEL,
  lang: ["en", "hinglish", "hi"],
  game_kind: META_GAME_KIND,
  step: META_STEP,
};
const validMeta = fc.record(
  {
    channel: fc.constantFrom(...META_CHANNEL),
    lang: fc.constantFrom("en" as const, "hinglish" as const, "hi" as const),
    game_kind: fc.constantFrom(...META_GAME_KIND),
    step: fc.constantFrom(...META_STEP),
    found: fc.boolean(),
  },
  { requiredKeys: [] },
);
const extraKey = fc
  .string({ minLength: 1, maxLength: 20 })
  .filter((k) => !(EVENT_META_KEYS as readonly string[]).includes(k) && k !== "__proto__");

describe("P-PRIV-d: event meta whitelist", () => {
  it("accepts whitelisted keys with enum/boolean values", () => {
    fc.assert(
      fc.property(validMeta, (m) => {
        expect(EventMeta.safeParse(m).success).toBe(true);
      }),
    );
  });

  it("rejects any extra key, whatever its value", () => {
    fc.assert(
      fc.property(validMeta, extraKey, fc.jsonValue(), (m, key, value) => {
        expect(EventMeta.safeParse({ ...m, [key]: value }).success).toBe(false);
      }),
    );
  });

  it("rejects free text in enum fields and non-booleans in found", () => {
    fc.assert(
      fc.property(
        validMeta,
        fc.constantFrom(...Object.keys(ENUMS)),
        fc.string(),
        (m, key, text) => {
          fc.pre(!(ENUMS[key] ?? []).includes(text));
          expect(EventMeta.safeParse({ ...m, [key]: text }).success).toBe(false);
        },
      ),
    );
    fc.assert(
      fc.property(
        validMeta,
        fc.oneof(fc.string(), fc.integer(), fc.constant(null), fc.object()),
        (m, v) => {
          expect(EventMeta.safeParse({ ...m, found: v }).success).toBe(false);
        },
      ),
    );
  });

  it("whatever parses holds only whitelisted keys and enum/boolean values", () => {
    fc.assert(
      fc.property(fc.oneof(fc.object(), validMeta, fc.anything()), (input) => {
        const parsed = EventMeta.safeParse(input);
        if (!parsed.success) return;
        for (const [key, value] of Object.entries(parsed.data)) {
          expect((EVENT_META_KEYS as readonly string[]).includes(key)).toBe(true);
          if (key === "found") expect(typeof value).toBe("boolean");
          else expect(ENUMS[key]).toContain(value);
        }
      }),
    );
  });

  it("the public client-event route accepts only its three types with whitelisted meta", () => {
    fc.assert(
      fc.property(fc.constantFrom(...CLIENT_EVENT_TYPES), validMeta, (type, meta) => {
        expect(ClientEventRequest.safeParse({ type, meta }).success).toBe(true);
      }),
    );
    fc.assert(
      fc.property(fc.string(), validMeta, (type, meta) => {
        fc.pre(!(CLIENT_EVENT_TYPES as readonly string[]).includes(type));
        expect(ClientEventRequest.safeParse({ type, meta }).success).toBe(false);
      }),
    );
    fc.assert(
      fc.property(
        fc.constantFrom(...CLIENT_EVENT_TYPES),
        validMeta,
        extraKey,
        fc.string(),
        (type, meta, key, v) => {
          expect(ClientEventRequest.safeParse({ type, meta, [key]: v }).success).toBe(false);
          expect(ClientEventRequest.safeParse({ type, meta: { ...meta, [key]: v } }).success).toBe(
            false,
          );
        },
      ),
    );
  });
});
