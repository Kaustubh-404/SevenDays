#!/usr/bin/env node
// `pnpm new:game <name>`: scaffold a new Arcade game on the shared engine (§19.1 "Adding a game", ADR-008).
//
//   pnpm new:game "Ouija Board" [--short ouija] [--prefix OUIJA] [--mode sealed_rounds|alternating_turns]
//                               [--tag quick|catch-up] [--priority P2] [--owner C] [--root <dir>] [--dry-run] [--force]
//
// Creates (never overwrites unless --force):
//   1. docs/modules/game-<kebab>.md              module doc from docs/modules/_template.md
//   2. packages/games/src/<camel>.ts             pure reducer stub implementing the engine's GameModule contract
//   3. packages/games/src/<camel>.bot.ts         Kavya (DEMO GHOST · bot) script stub
//   4. packages/games/src/decks/<short>.json     deck stub with en / hinglish / hi text
//   5. packages/games/src/<camel>.prop.test.ts   properties reusing P-ENGINE-c/d plus game-specific todos
//   6. e2e/<kebab>.spec.ts                       E2E stub (test.fixme until the board exists)
// and prints the hand-wired steps (contracts RoomKind, migration enum, engine MODULES, Arcade registry tile,
// keyboard map, demo registry) with ready-to-paste snippets. Prints the elapsed time: §19.1 asks us to time
// each game, because the scaffold should make games 3 and 4 much faster than game 1.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const t0 = process.hrtime.bigint();
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const argv = process.argv.slice(2);
const opts = { _: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith("--")) {
    const k = a.slice(2);
    if (["dry-run", "force", "help"].includes(k)) opts[k] = true;
    else opts[k] = argv[++i];
  } else opts._.push(a);
}
const raw = opts._.join(" ").trim();
if (!raw || opts.help) {
  console.log(
    'Usage: pnpm new:game "<Game Name>" [--short id] [--prefix FR-PREFIX] [--mode sealed_rounds|alternating_turns]',
  );
  console.log(
    "                     [--tag quick|catch-up] [--priority P2] [--owner C] [--root dir] [--dry-run] [--force]",
  );
  process.exit(raw ? 0 : 2);
}

const words = raw
  .replace(/[^A-Za-z0-9 _-]/g, "")
  .split(/[\s_-]+/)
  .filter(Boolean)
  .map((w) => w.toLowerCase());
if (!words.length || !/^[a-z]/.test(words[0])) {
  console.error('new:game: the name must start with a letter, e.g. pnpm new:game "Ouija Board"');
  process.exit(2);
}
const title = raw.replace(/\s+/g, " ");
const kebab = words.join("-");
const snake = words.join("_");
const camel =
  words[0] +
  words
    .slice(1)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");
const pascal = camel[0].toUpperCase() + camel.slice(1);
const short = (
  opts.short ?? (words.length > 1 ? words.map((w) => w[0]).join("") : words[0])
).toLowerCase();
const prefix = (opts.prefix ?? short).toUpperCase();
const mode = opts.mode ?? "sealed_rounds";
const tag = opts.tag ?? "quick";
const priority = opts.priority ?? "P2";
const owner = opts.owner ?? "C";
const root = resolve(opts.root ?? REPO);
if (!["sealed_rounds", "alternating_turns"].includes(mode)) {
  console.error(
    "new:game: --mode must be sealed_rounds or alternating_turns (realtime games are stretch; copy tracking.ts).",
  );
  process.exit(2);
}

const files = [];
const add = (path, body) => files.push({ path, body });

// ---- 1. module doc ---------------------------------------------------------------------------------------------
const tplPath = join(REPO, "docs/modules/_template.md");
const tpl = existsSync(tplPath) ? readFileSync(tplPath, "utf8") : "# Module: `{{module}}`\n";
const doc = tpl
  .replace(
    /^> Copy this file[\s\S]*?\n\n/m,
    `> Scaffolded by \`pnpm new:game "${title}"\`. Fill sections 1–3 before writing the reducer.\n\n`,
  )
  .replaceAll("{{module}}", `game-${kebab}`)
  .replaceAll("{{owner}}", owner)
  .replaceAll("{{priority}}", priority)
  .replaceAll("{{depends}}", "13 `game-engine`")
  .replaceAll(
    "{{code}}",
    `\`packages/games/src/${camel}.ts\`, \`packages/games/src/${camel}.bot.ts\`, \`packages/games/src/decks/${short}.json\`, \`apps/web/src/features/arcade/boards/${pascal}Board.tsx\``,
  )
  .replaceAll("{{spec}}", "§9 (add a §9.x section for this game first), §5.14, §18.2")
  .replaceAll("{{fr}}", `FR-G-${prefix}-001`)
  .replaceAll("{{prop}}", `P-GAME-${short}-a`)
  .replaceAll("{{propFile}}", `packages/games/src/${camel}.prop.test.ts`)
  .replaceAll("{{e2e}}", "E2E-…")
  .replace(
    "- [ ] Module doc reviewed by the owner",
    [
      "- [ ] Spec: add §9.x (rules, phases, deck schema), FR-G-" +
        prefix +
        "-* rows in §5.14 and P-GAME-" +
        short +
        "-* rows in §18.2; re-extract `docs/requirements.json` (`SPEC_PATH=../Seven_Days_Spec.md node scripts/guards/trace.mjs --extract`)",
      "- [ ] Module doc reviewed by the owner",
      `- [ ] \`${camel}.ts\` reducer: init / reduce / project / isFinished / winnerSeat / turnSeat / seatsToAct / checkInvariants / MAX_MOVES`,
      `- [ ] Properties: reuse P-ENGINE-a…g (engine.prop.test.ts covers every kind once it is in MODULES) + P-GAME-${short}-*`,
      `- [ ] Kavya bot script in \`${camel}.bot.ts\` (P-ENGINE-f bot parity)`,
      `- [ ] Deck \`decks/${short}.json\` in en, hinglish and hi; \`node scripts/guards/copy-lint.mjs\` green`,
      "- [ ] Contracts: add the kind to `RoomKind`, `ROOM_MODE_OF`, `GAME_NAMES` and the move schema (owner A)",
      "- [ ] Migration: `alter type public.room_kind add value '" + snake + "'` (owner A)",
      "- [ ] Engine: add the module to `MODULES` and `GameStateMap` in `packages/games/src/engine.ts`",
      "- [ ] Arcade registry tile + keyboard map in `packages/games/src/registry.ts`; demo registry entry",
      `- [ ] Board in \`apps/web/src/features/arcade/boards/${pascal}Board.tsx\` with keyboard play and text alternatives (owner B review)`,
      `- [ ] E2E \`e2e/${kebab}.spec.ts\` un-fixme'd and green on the preview`,
    ].join("\n"),
  );
add(`docs/modules/game-${kebab}.md`, doc);

// ---- 2. reducer stub -----------------------------------------------------------------------------------------------
const turnBased = mode === "alternating_turns";
add(
  `packages/games/src/${camel}.ts`,
  `// ${title} (§9.x): ${tag}, ${mode}. Pure reducer on the shared engine (FR-ENGINE-001, ADR-003, ADR-008).
// Scaffolded by \`pnpm new:game\`. Reducers never read the clock or Math.random: use ctx.now and ctx.seed.
import { err, ok } from "@sd/contracts";
import type { Move, ReducerResult } from "@sd/contracts";
import type { GameCtx, GameProjection, Pair, Seat } from "./types";

export const ${snake.toUpperCase()}_KIND = "${snake}" as const;
export const ROUNDS = 3;
/** Upper bound on accepted moves; P-ENGINE-d checks every game finishes within it. */
export const MAX_MOVES = ROUNDS * 2;

export type ${pascal}State = {
  round: number;
  ${turnBased ? "turnSeat: Seat;" : "sealed: Pair<boolean>;"}
  scores: Pair<number>;
  moves: number;
  finished: boolean;
};

export function init(_seed?: string): ${pascal}State {
  return { round: 1, ${turnBased ? "turnSeat: 0," : "sealed: [false, false],"} scores: [0, 0], moves: 0, finished: false };
}

export function reduce(g: ${pascal}State, seat: Seat, move: Move, _ctx?: GameCtx): ReducerResult<${pascal}State> {
  if (g.finished) return err("illegal_move");
  ${turnBased ? 'if (seat !== g.turnSeat) return err("not_your_turn");\n  ' : ""}// TODO(new:game): validate \`move\` (add its schema to packages/contracts/src/rooms.ts) and apply it.
  void move;
  return err("illegal_move");
}

export const isFinished = (g: ${pascal}State): boolean => g.finished;

export function winnerSeat(g: ${pascal}State): Seat | null {
  if (!g.finished || g.scores[0] === g.scores[1]) return null;
  return g.scores[0] > g.scores[1] ? 0 : 1;
}

${turnBased ? `export const turnSeat = (g: ${pascal}State): Seat | null => (g.finished ? null : g.turnSeat);` : `export const turnSeat = (_g: ${pascal}State): Seat | null => null;`}

export const seatsToAct = (g: ${pascal}State): Seat[] =>
  g.finished ? [] : ${turnBased ? "[g.turnSeat]" : "([0, 1] as Seat[]).filter((s) => !g.sealed[s])"};

/** Viewer projection: never include the other seat's sealed content before both sealed (FR-ENGINE-006, P-ENGINE-a). */
export function project(g: ${pascal}State, viewer: Seat): GameProjection {
  void viewer;
  return {
    phase: g.finished ? "over" : "play",
    round: g.round,
    turnSeat: turnSeat(g),
    public: { round: g.round, scores: [...g.scores], finished: g.finished },
    yours: {},
    theirs: null,
  };
}

/** Invariants the reducer must never break (P-ENGINE-c and P-GAME-${short}-*). Returns the violations. */
export function checkInvariants(g: ${pascal}State): string[] {
  const v: string[] = [];
  if (g.round < 1 || g.round > ROUNDS + 1) v.push("round out of range");
  if (g.moves < 0 || g.moves > MAX_MOVES) v.push("moves out of range");
  if (g.scores.some((s) => s < 0)) v.push("negative score");
  return v;
}
`,
);

// ---- 3. bot stub ------------------------------------------------------------------------------------------------------
add(
  `packages/games/src/${camel}.bot.ts`,
  `// Kavya (DEMO GHOST · bot) for ${title}. Runs entirely on the client (FR-ENGINE-010); deterministic from the rng.
import type { Rng } from "./rng";
import type { Seat } from "./types";
import type { ${pascal}State } from "./${camel}";

/** Pick Kavya's move. Must produce only moves the reducer accepts (P-ENGINE-f: bot parity). */
export function kavya${pascal}Move(g: ${pascal}State, seat: Seat, rng: Rng): { type: string } | null {
  void g;
  void seat;
  void rng;
  // TODO(new:game): return a legal move for \`seat\`, chosen with \`rng\` (never Math.random).
  return null;
}
`,
);

// ---- 4. deck stub -------------------------------------------------------------------------------------------------------
add(
  `packages/games/src/decks/${short}.json`,
  JSON.stringify(
    [1, 2, 3].map((n) => ({
      id: `${short}.prompt.0${n}`,
      game: snake,
      group: "prompt",
      locale: "both",
      text: {
        en: `TODO ${title} prompt ${n} (our own wording; checked by copy-lint)`,
        hinglish: `TODO ${title} prompt ${n} (Hinglish, Latin script)`,
        hi: `TODO ${title} prompt ${n} (हिन्दी, native-speaker review)`,
      },
      tags: [],
    })),
    null,
    2,
  ) + "\n",
);

// ---- 5. property test stub ------------------------------------------------------------------------------------------------
add(
  `packages/games/src/${camel}.prop.test.ts`,
  `// Validates: FR-ENGINE-001, P-ENGINE-c, P-ENGINE-d
// TODO(new:game): add FR-G-${prefix}-… and P-GAME-${short}-… to the header once they are in the spec and in
// docs/requirements.json (guard G7 fails on unknown IDs). The engine-wide properties (P-ENGINE-a…g) run for this
// kind automatically once it is registered in MODULES.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAX_MOVES, checkInvariants, init, isFinished } from "./${camel}";

describe("${title} properties", () => {
  it("P-ENGINE-c: the initial state satisfies the game's invariants", () => {
    fc.assert(
      fc.property(fc.string(), (seed) => {
        const g = init(seed);
        expect(checkInvariants(g)).toEqual([]);
        expect(isFinished(g)).toBe(false);
      }),
    );
  });

  it("MAX_MOVES is a positive bound for P-ENGINE-d", () => {
    expect(MAX_MOVES).toBeGreaterThan(0);
  });

  it.todo("P-ENGINE-c: random legal and illegal moves never break checkInvariants");
  it.todo("P-ENGINE-d: random full games finish within MAX_MOVES");
  it.todo("P-ENGINE-f: Kavya vs a scripted human reaches the same final state as two humans");
  it.todo("P-GAME-${short}-a: <the game's own rule>");
});
`,
);

// ---- 6. e2e stub ------------------------------------------------------------------------------------------------------------
add(
  `e2e/${kebab}.spec.ts`,
  `// Validates: FR-ENGINE-010
// TODO(new:game): add the E2E-… and FR-G-${prefix}-… IDs once they are in the spec (§18.3) and docs/requirements.json.
import { expect, test } from "@playwright/test";

test.describe("${title}", () => {
  test.fixme("plays one round against Kavya (DEMO GHOST · bot) with no /api/rooms requests", async ({ page }) => {
    const roomCalls: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/rooms")) roomCalls.push(r.url());
    });
    await page.goto("/arcade");
    await page.getByRole("button", { name: /${title}/i }).click();
    await expect(page.getByText("DEMO GHOST · bot")).toBeVisible();
    expect(roomCalls).toEqual([]);
  });

  test.fixme("is fully playable by keyboard", async ({ page }) => {
    await page.goto("/arcade");
  });
});
`,
);

// ---- write --------------------------------------------------------------------------------------------------------------------
const conflicts = files.filter((f) => existsSync(join(root, f.path)));
if (conflicts.length && !opts.force) {
  console.error(`new:game: these files already exist (use --force to overwrite):`);
  for (const f of conflicts) console.error(`  ${f.path}`);
  process.exit(1);
}
for (const f of files) {
  if (opts["dry-run"]) {
    console.log(`would write ${f.path} (${f.body.split("\n").length} lines)`);
    continue;
  }
  mkdirSync(dirname(join(root, f.path)), { recursive: true });
  writeFileSync(join(root, f.path), f.body);
  console.log(`wrote ${f.path}`);
}

console.log(`
Wire it up by hand (owners in brackets; these files are shared, so each change goes through their review):
  1. [A] packages/contracts: add "${snake}" to RoomKind, ROOM_MODE_OF ("${mode}"), GAME_NAMES ("${title}"), and the move schema.
  2. [A] supabase/migrations/<next>_${snake}.sql:  alter type public.room_kind add value '${snake}';
  3. [C] packages/games/src/engine.ts: add \`${snake}: ${camel}\` to MODULES and \`${snake}: ${pascal}State\` to GameStateMap;
         export the module from packages/games/src/index.ts.
  4. [C] Arcade registry tile (packages/games/src/registry.ts, ARCADE_TILES):
         tile("${snake}", "${tag}", "2–4 min", "<keyboard map, e.g. 1–3 pick · Enter seals>", "${priority}", false),
     Keyboard map: every action needs a key (FR-A11Y-002); write it in the tile and in the board's help sheet.
  5. [B] Board: apps/web/src/features/arcade/boards/${pascal}Board.tsx (+ demo registry entry for /demo and "Practise with Kavya").
  6. Spec + traceability: add §9.x, FR-G-${prefix}-* (§5.14), P-GAME-${short}-* (§18.2), an E2E row (§18.3), then
         SPEC_PATH=../Seven_Days_Spec.md node scripts/guards/trace.mjs --extract && pnpm trace
  7. Ship the tile with shipped=false until P-GAME-${short}-* and the E2E are green ("Coming soon", never a broken game).`);

const ms = Number(process.hrtime.bigint() - t0) / 1e6;
console.log(
  `\nScaffolded ${title} in ${ms.toFixed(0)} ms${opts["dry-run"] ? " (dry run)" : ""}. Record the time it takes to finish the game in docs/modules/game-${kebab}.md.`,
);
