// The /api route inventory, read from disk (apps/web/src/app/api/**/route.ts), so the contract tests cover every route
// that exists, including ones added later. Each handler is `export const METHOD = route({ name, auth, body?, query?,
// … }, fn)` (apps/web/src/lib/server/handler.ts); this reads that options object.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

export const API_DIR = path.resolve(import.meta.dirname, "../../../apps/web/src/app/api");

export type RouteEntry = {
  /** e.g. "bonds/[id]/relight/route.ts" */
  file: string;
  /** e.g. "/api/bonds/[id]/relight" */
  path: string;
  method: "GET" | "POST" | "PATCH" | "DELETE" | "PUT";
  /** The handler's `auth` mode, or null if the options object has none (not a `route()` handler). */
  auth: "public" | "optional" | "player" | "handle" | null;
  /** Identifier (or `z.strictObject` for an inline schema) of the body/query schema, when the handler takes one. */
  body: string | null;
  query: string | null;
  /** The handler's whole source file, for static checks. */
  source: string;
};

/** The `{ … }` options object of `route(…)` or `route<…>(…)`, where `from` points just past `route`. */
function optionsObject(src: string, from: number): string {
  let i = from;
  while (/\s/.test(src[i] ?? "")) i++;
  if (src[i] === "<") {
    // skip the type arguments, which may themselves hold parentheses and braces (`import("zod").infer<…>`, `{ id: string }`)
    for (let depth = 0; i < src.length; i++) {
      if (src[i] === "<") depth++;
      else if (src[i] === ">" && --depth === 0) break;
    }
    i++;
  }
  const open = src.indexOf("{", src.indexOf("(", i));
  let depth = 0;
  for (let j = open; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}" && --depth === 0) return src.slice(open, j + 1);
  }
  return "";
}

export function apiRoutes(): RouteEntry[] {
  const out: RouteEntry[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir).sort()) {
      const p = path.join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f === "route.ts") {
        const source = readFileSync(p, "utf8");
        const rel = path.relative(API_DIR, p).split(path.sep).join("/");
        const urlPath = `/api/${rel.replace(/\/?route\.ts$/, "")}`.replace(/\/$/, "");
        for (const m of source.matchAll(/export\s+(?:const|async\s+function|function)\s+(GET|POST|PATCH|DELETE|PUT)\b(\s*=\s*route\b)?/g)) {
          const opts = m[2] ? optionsObject(source, m.index! + m[0].length) : "";
          out.push({
            file: rel,
            path: urlPath,
            method: m[1] as RouteEntry["method"],
            auth: (/\bauth:\s*"(\w+)"/.exec(opts)?.[1] as RouteEntry["auth"]) ?? null,
            body: /\bbody:\s*([A-Za-z_][\w.]*)/.exec(opts)?.[1] ?? null,
            query: /\bquery:\s*([A-Za-z_][\w.]*)/.exec(opts)?.[1] ?? null,
            source,
          });
        }
      }
    }
  };
  walk(API_DIR);
  return out;
}
