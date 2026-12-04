// Validates: FR-ENGINE-001, FR-ENGINE-010
// Static guard for §10.4 / §11.2: reducers and bots never read the clock or a global random source, and the
// package stays pure. (eslint already bans next/react/@supabase/node:* imports here; this repeats it cheaply.)
import { describe, expect, it } from "vitest";

declare global {
  interface ImportMeta {
    glob(pattern: string, opts: { query: "?raw"; import: "default"; eager: true }): Record<string, string>;
  }
}

const all = import.meta.glob("./*.ts", { query: "?raw", import: "default", eager: true });
const sources = Object.entries(all).filter(([f]) => !f.endsWith(".test.ts") && !f.endsWith("testkit.ts"));

describe("package purity", () => {
  it("reads every source file", () => {
    expect(sources.map(([f]) => f)).toEqual(expect.arrayContaining(["./engine.ts", "./bot.ts", "./coffinDrop.ts", "./crypto.ts"]));
  });
  it("has no clock reads or Math.random in source files", () => {
    for (const [f, code] of sources) expect(code, f).not.toMatch(/Math\.random|Date\.now|new Date\(\)/);
  });
  it("imports no react, next, @supabase or node:* modules", () => {
    for (const [f, code] of sources) expect(code, f).not.toMatch(/from\s+["'](react|next|@supabase\/[^"']+|node:[^"']+)["']/);
  });
});
