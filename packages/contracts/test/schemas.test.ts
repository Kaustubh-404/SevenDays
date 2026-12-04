// Validates: FR-PRIV-005, FR-ENGINE-007
// Contract layer, schema level (§18.1 "Contract | Zod schemas in packages/contracts | every route rejects unknown keys").
// The package's exports are enumerated at run time, so a new schema can't slip past:
//   - every request schema (exports named …Request / …Query, plus every schema an /api route uses as its body or
//     query) is strict all the way down: an unknown key is rejected at the top level and inside every nested object;
//   - every response schema (…Response, StatsDto, RoomProjection, ErrorBody) accepts a representative valid sample;
//   - every one of them has a sample in ./samples.ts, and every sample names a real export.
// The route-level half (each running /api route answers an unknown key with 422 invalid_request) lives in
// supabase/tests/routes.contract.test.ts.
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import * as contracts from "../src/index";
import { apiRoutes } from "./route-inventory";
import { REQUEST_SAMPLES, RESPONSE_SAMPLES } from "./samples";

const UNKNOWN_KEY = "zzUnknownKey";

type Schema = z.ZodType;
type Def = { type: string } & Record<string, unknown>;
const isSchema = (v: unknown): v is Schema =>
  typeof v === "object" && v !== null && "_zod" in v && typeof (v as { safeParse?: unknown }).safeParse === "function";
const defOf = (s: Schema): Def => (s as unknown as { _zod: { def: Def } })._zod.def;

const SCHEMAS = new Map(
  Object.entries(contracts as Record<string, unknown>).filter((e): e is [string, Schema] => isSchema(e[1])),
);

/** Body and query schema identifiers of every /api route handler (`route({ body: X, query: Y, … })`). */
const ROUTE_REFS = apiRoutes().flatMap((r) =>
  (["body", "query"] as const).flatMap((kind) => (r[kind] ? [{ file: r.file, method: r.method, kind, name: r[kind] }] : [])),
);
/** Inline route schemas (e.g. `query: z.strictObject({ handle })` in /api/haunt/available) are checked at route level. */
const INLINE = (name: string) => name.startsWith("z.");

const REQUEST_NAMES = [
  ...new Set([
    ...[...SCHEMAS.keys()].filter((n) => /(Request|Query)$/.test(n)),
    ...ROUTE_REFS.filter((r) => !INLINE(r.name)).map((r) => r.name),
  ]),
].sort();
/** Body shapes (objects or unions of them); enums such as `GhostResponse` are values, not response bodies. */
const isBodyShape = (n: string) => ["object", "union"].includes(defOf(SCHEMAS.get(n)!).type);
const RESPONSE_NAMES = [
  ...new Set([...[...SCHEMAS.keys()].filter((n) => /Response$/.test(n) && isBodyShape(n)), "StatsDto", "RoomProjection", "ErrorBody"]),
].sort();

/** Paths (dot-joined) of objects inside `s` that do not reject unknown keys. */
function nonStrictObjects(s: Schema, at: string[] = [], seen = new Set<Schema>()): string[] {
  if (seen.has(s)) return [];
  seen.add(s);
  const d = defOf(s);
  const sub = (x: unknown, p: string[]) => (isSchema(x) ? nonStrictObjects(x, p, seen) : []);
  switch (d.type) {
    case "object": {
      const catchall = d["catchall"];
      const own = isSchema(catchall) && defOf(catchall).type === "never" ? [] : [at.join(".") || "(root)"];
      const shape = d["shape"] as Record<string, unknown>;
      return [...own, ...Object.entries(shape).flatMap(([k, v]) => sub(v, [...at, k]))];
    }
    case "optional":
    case "nullable":
    case "default":
    case "prefault":
    case "readonly":
    case "catch":
    case "nonoptional":
      return sub(d["innerType"], at);
    case "array":
      return sub(d["element"], [...at, "[]"]);
    case "tuple":
      return [...(d["items"] as unknown[]).flatMap((x, i) => sub(x, [...at, String(i)])), ...sub(d["rest"], [...at, "…"])];
    case "union":
      return (d["options"] as unknown[]).flatMap((x) => sub(x, at));
    case "intersection":
      return [...sub(d["left"], at), ...sub(d["right"], at)];
    case "pipe":
      return [...sub(d["in"], at), ...sub(d["out"], at)];
    case "record":
    case "map":
      // A record accepts any key by design; no request schema may contain one.
      return [`${at.join(".") || "(root)"} (record)`];
    case "lazy":
      return sub((d["getter"] as () => unknown)(), at);
    default:
      return [];
  }
}

/** Every plain-object position in a JSON value (the root included), as a key path. */
function objectPaths(v: unknown, at: (string | number)[] = []): (string | number)[][] {
  if (Array.isArray(v)) return v.flatMap((x, i) => objectPaths(x, [...at, i]));
  if (v && typeof v === "object") {
    return [at, ...Object.entries(v).flatMap(([k, x]) => objectPaths(x, [...at, k]))];
  }
  return [];
}
function withUnknownKeyAt(sample: unknown, at: (string | number)[]): unknown {
  const copy = structuredClone(sample) as Record<string | number, unknown>;
  let o: Record<string | number, unknown> = copy;
  for (const k of at) o = o[k] as Record<string | number, unknown>;
  o[UNKNOWN_KEY] = "x";
  return copy;
}
const mentionsKey = (issues: unknown): boolean => JSON.stringify(issues).includes(UNKNOWN_KEY);

describe("the contract inventory", () => {
  it("finds the package's schemas, request schemas and response schemas", () => {
    expect(SCHEMAS.size).toBeGreaterThan(50);
    expect(REQUEST_NAMES.length).toBeGreaterThanOrEqual(40);
    expect(RESPONSE_NAMES.length).toBeGreaterThanOrEqual(30);
    expect(ROUTE_REFS.length).toBeGreaterThanOrEqual(35);
  });

  it("every schema an /api route validates with is an exported contract (or an inline strict object)", () => {
    const bad = ROUTE_REFS.filter((r) => (INLINE(r.name) ? r.name !== "z.strictObject" : !SCHEMAS.has(r.name)));
    expect(bad).toEqual([]);
  });

  it("every request schema has a valid sample in samples.ts (add one when you add a schema)", () => {
    expect(REQUEST_NAMES.filter((n) => !(REQUEST_SAMPLES[n]?.length ?? 0))).toEqual([]);
    expect(Object.keys(REQUEST_SAMPLES).filter((n) => !REQUEST_NAMES.includes(n))).toEqual([]);
  });

  it("every response schema has a representative sample in samples.ts", () => {
    expect(RESPONSE_NAMES.filter((n) => !(RESPONSE_SAMPLES[n]?.length ?? 0))).toEqual([]);
    expect(Object.keys(RESPONSE_SAMPLES).filter((n) => !RESPONSE_NAMES.includes(n))).toEqual([]);
  });
});

describe("request schemas reject unknown keys (§13.1.2)", () => {
  it.each(REQUEST_NAMES)("%s is strict at every depth", (name) => {
    expect(nonStrictObjects(SCHEMAS.get(name)!)).toEqual([]);
  });

  it.each(REQUEST_NAMES)("%s: samples parse, and an unknown key in any object is rejected", (name) => {
    const schema = SCHEMAS.get(name)!;
    for (const sample of REQUEST_SAMPLES[name] ?? []) {
      const ok = schema.safeParse(sample);
      expect(ok.success, `${name} sample ${JSON.stringify(sample)}: ${JSON.stringify(ok.error?.issues)}`).toBe(true);
      for (const at of objectPaths(sample)) {
        const res = schema.safeParse(withUnknownKeyAt(sample, at));
        expect(res.success, `${name} accepted an unknown key at [${at.join(".")}]`).toBe(false);
        expect(mentionsKey(res.error?.issues) || defOf(schema).type === "union", `${name} [${at.join(".")}]`).toBe(true);
      }
    }
  });
});

describe("response schemas accept representative samples", () => {
  it.each(RESPONSE_NAMES)("%s", (name) => {
    const schema = SCHEMAS.get(name)!;
    for (const sample of RESPONSE_SAMPLES[name] ?? []) {
      const res = schema.safeParse(sample);
      expect(res.success, `${name}: ${JSON.stringify(res.error?.issues)}`).toBe(true);
    }
  });

  it("error bodies carry a known code (§13.1.4) and nothing else is accepted as a code", () => {
    for (const code of contracts.ERROR_CODES) {
      expect(contracts.ErrorBody.safeParse({ error: { code, message: contracts.ERROR_MESSAGE[code] } }).success).toBe(true);
    }
    expect(contracts.ErrorBody.safeParse({ error: { code: "teapot", message: "no" } }).success).toBe(false);
  });
});
