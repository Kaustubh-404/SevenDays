// Validates: FR-PRIV-001, FR-PRIV-002, P-PRIV-a
// LocalOnly<T> is a compile-time brand: request bodies typed NoLocalOnly<B> reject it anywhere inside them.
// The `@ts-expect-error` lines are checked by `tsc -p packages/privacy/tsconfig.json` (tests are in `include`).
import type { DraftRequest } from "@sd/contracts";
import { describe, expect, expectTypeOf, it } from "vitest";
import { guardRequest, localOnly, revealLocal } from "../src/index";
import type { ContainsLocalOnly, LocalOnly, NoLocalOnly } from "../src/index";

/** The shape of `lib/api.ts`'s sender. */
function post<B>(path: string, body: B & NoLocalOnly<B>): string {
  return `${path} ${JSON.stringify(body)}`;
}

interface GhostRecord {
  name: LocalOnly<string>;
  phone?: LocalOnly<string>;
}

describe("LocalOnly brand", () => {
  it("is erased at runtime", () => {
    const name = localOnly("Riya");
    expect(name).toBe("Riya");
    expect(revealLocal(name)).toBe("Riya");
    expect(typeof name).toBe("string");
  });

  it("rejects LocalOnly values anywhere in a request body (type level)", () => {
    const name = localOnly("Riya");
    const ghost: GhostRecord = { name };
    const req: DraftRequest = {
      nodeId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      lang: "en",
      vibe: "warm",
      howWeKnew: "college",
      gap: "3-10y",
      memory: "{friend} and the canteen",
      includeCandleLink: false,
    };

    // Plain data and contracts request types compile.
    expect(post("/api/draft", req)).toContain("/api/draft");
    expect(post("/api/x", { n: 1, list: ["a", "b"], nested: { ok: true }, at: null })).toContain(
      "/api/x",
    );

    // @ts-expect-error a LocalOnly string as a field
    post("/api/x", { memory: name });
    // @ts-expect-error a LocalOnly deep inside arrays and objects
    post("/api/x", { a: { b: [{ c: name }] } });
    // @ts-expect-error a record that holds LocalOnly fields
    post("/api/x", { ghost });
    // @ts-expect-error the body itself
    post("/api/x", name);
    // @ts-expect-error a tuple containing one
    post("/api/x", ["ok", name] as const);
    // @ts-expect-error the chokepoint's own signature is guarded the same way
    guardRequest({ method: "POST", url: "/api/x", body: { label: name } });

    // Revealing is explicit (and the runtime scanner still checks the value).
    expect(post("/api/x", { s: revealLocal(name) })).toContain("Riya");
  });

  it("ContainsLocalOnly detects the brand at any depth", () => {
    expectTypeOf<ContainsLocalOnly<{ a: LocalOnly<string> }>>().toEqualTypeOf<true>();
    expectTypeOf<ContainsLocalOnly<{ a: { b: LocalOnly<number>[] } }>>().toEqualTypeOf<true>();
    expectTypeOf<ContainsLocalOnly<{ a: string; b: number[] }>>().toEqualTypeOf<false>();
    expectTypeOf<ContainsLocalOnly<DraftRequest>>().toEqualTypeOf<false>();
    expectTypeOf<NoLocalOnly<{ a: LocalOnly<string>; b: string }>>().toEqualTypeOf<{
      a: never;
      b: string;
    }>();
  });
});
