// ESLint flat config (§11.2, §15.4). Owner: C. `pnpm lint` runs `eslint . --max-warnings=0`.
//
// The import rules are the lint half of the privacy promise ("your ghost's name never leaves your phone"):
//   - apps/web/src/lib/api.ts (the network chokepoint) never imports lib/ghosts, and lib/ghosts never imports it;
//   - only lib/ghosts may import `idb` (IndexedDB);
//   - client code (components/, features/, lib/ except lib/server) never imports lib/server (service-role client);
//   - packages/*-core and packages/games stay pure: no next, react, @supabase/*, node:*;
//   - no dangerouslySetInnerHTML anywhere; no fetch/XHR/EventSource/sendBeacon in client code outside lib/api.ts;
//   - wire types (…Request/…Response/…Dto) are declared only in packages/contracts (best effort; game plaintext
//     "…Payload" schemas are encrypted before they travel, so they are not wire types).
// The static guard scripts/guards/privacy-scan.mjs (G1) repeats the network and import checks transitively.
import nextPlugin from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

const WEB = "apps/web/src";
const CODE = "**/*.{ts,tsx,mts,cts,js,jsx,mjs}";

const MSG = {
  ghosts:
    "lib/ghosts (LocalOnly data) must never reach the network chokepoint. See docs/guidelines/privacy.md.",
  api: "lib/ghosts must not know the network layer (lib/api.ts). See docs/guidelines/privacy.md.",
  idb: "IndexedDB is only used inside apps/web/src/lib/ghosts (§15.4 layer 2).",
  server:
    "lib/server holds the service-role client and is server-only. Call it from app/api route handlers or server components.",
  pure: "Pure packages (packages/*-core, packages/games) must not import next, react, @supabase/* or node:* (§11.2).",
};

const ghostsImport = {
  group: [
    "@/lib/ghosts",
    "@/lib/ghosts/*",
    "**/lib/ghosts",
    "**/lib/ghosts/*",
    "./ghosts",
    "./ghosts/*",
  ],
  message: MSG.ghosts,
};
const apiImport = { group: ["@/lib/api", "**/lib/api", "../api", "../../api"], message: MSG.api };
const serverImport = {
  group: [
    "@/lib/server",
    "@/lib/server/*",
    "**/lib/server",
    "**/lib/server/*",
    "./server",
    "./server/*",
    "../server",
    "../server/*",
  ],
  message: MSG.server,
};
const idbPath = { name: "idb", message: MSG.idb };

/** One `no-restricted-imports` entry per file group (flat config replaces, never merges, a rule's options). */
const restrictImports = (patterns, paths = []) => ["error", { patterns, paths }];

const egressGlobals = [
  {
    name: "fetch",
    message:
      "Client code calls the network only through apps/web/src/lib/api.ts (the privacy chokepoint).",
  },
  { name: "XMLHttpRequest", message: "Use apps/web/src/lib/api.ts." },
  { name: "EventSource", message: "Use apps/web/src/lib/api.ts." },
];
const egressProps = [
  { object: "window", property: "fetch", message: "Use apps/web/src/lib/api.ts." },
  { object: "globalThis", property: "fetch", message: "Use apps/web/src/lib/api.ts." },
  { object: "self", property: "fetch", message: "Use apps/web/src/lib/api.ts." },
  {
    object: "navigator",
    property: "sendBeacon",
    message: "No beacons: analytics are first-party counters via lib/api.ts.",
  },
];

const WIRE_NAME = "/(Request|Response|Dto|DTO)$/";
const restrictedSyntax = [
  {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message: "No dangerouslySetInnerHTML (§15.2 T13). React escaping only.",
  },
  {
    selector: "Property[key.name='dangerouslySetInnerHTML']",
    message: "No dangerouslySetInnerHTML (§15.2 T13). React escaping only.",
  },
];
const wireTypeSyntax = [
  {
    selector: `TSInterfaceDeclaration[id.name=${WIRE_NAME}]`,
    message:
      "Wire types come only from @sd/contracts (§11.2). Import the type instead of declaring it here.",
  },
  {
    selector: `TSTypeAliasDeclaration[id.name=${WIRE_NAME}]`,
    message:
      "Wire types come only from @sd/contracts (§11.2). Import the type instead of declaring it here.",
  },
  {
    selector: `VariableDeclarator[id.name=${WIRE_NAME}] > CallExpression[callee.object.name='z']`,
    message: "Request/response schemas live in packages/contracts (§11.2).",
  },
];

export default defineConfig(
  globalIgnores([
    "**/node_modules/**",
    "**/.next/**",
    "**/.next-*/**",
    "apps/web/public/**", // static assets incl. the generated calm-init.js
    "**/dist/**",
    "**/coverage/**",
    "**/.turbo/**",
    "**/playwright-report/**",
    "**/test-results/**",
    "**/*.tsbuildinfo",
    "**/next-env.d.ts",
    "supabase/.temp/**",
    "supabase/.branches/**",
    ".code-review-graph/**",
    "docs/**",
    "evidence/**",
    "seed-contacts/**",
  ]),

  // TypeScript (syntax-level rules; type-aware linting is left to `pnpm typecheck`).
  ...tseslint.configs.recommended,
  {
    name: "sd/typescript",
    files: ["**/*.{ts,tsx,mts,cts}"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" },
      ],
    },
  },

  // Next.js and React hooks, only for the web app.
  {
    name: "sd/next",
    files: [`apps/web/**/*.{ts,tsx,js,jsx}`],
    plugins: { ...nextPlugin.configs["core-web-vitals"].plugins },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
    },
    settings: { next: { rootDir: "apps/web" } },
  },
  {
    name: "sd/react-hooks",
    files: [`apps/web/**/*.{ts,tsx,js,jsx}`],
    ...reactHooks.configs.flat.recommended,
  },

  // ---- no-restricted-imports, one non-overlapping block per file group -------------------------------------
  {
    name: "sd/imports/chokepoint",
    files: [`${WEB}/lib/api.ts`],
    rules: { "no-restricted-imports": restrictImports([ghostsImport, serverImport], [idbPath]) },
  },
  {
    name: "sd/imports/ghosts",
    files: [`${WEB}/lib/ghosts/**/${CODE.slice(3)}`],
    rules: { "no-restricted-imports": restrictImports([apiImport, serverImport]) },
  },
  {
    name: "sd/imports/server",
    files: [`${WEB}/lib/server/**/${CODE.slice(3)}`],
    rules: { "no-restricted-imports": restrictImports([ghostsImport], [idbPath]) },
  },
  {
    name: "sd/imports/client",
    files: [
      `${WEB}/components/**/${CODE.slice(3)}`,
      `${WEB}/features/**/${CODE.slice(3)}`,
      `${WEB}/lib/**/${CODE.slice(3)}`,
    ],
    ignores: [`${WEB}/lib/api.ts`, `${WEB}/lib/ghosts/**`, `${WEB}/lib/server/**`],
    rules: { "no-restricted-imports": restrictImports([serverImport], [idbPath]) },
  },
  {
    name: "sd/imports/app",
    files: [`${WEB}/**/${CODE.slice(3)}`],
    ignores: [`${WEB}/components/**`, `${WEB}/features/**`, `${WEB}/lib/**`],
    rules: { "no-restricted-imports": restrictImports([], [idbPath]) },
  },
  {
    name: "sd/imports/pure-packages",
    files: ["packages/*-core/**/*.{ts,tsx,mts}", "packages/games/**/*.{ts,tsx,mts}"],
    // Tests run in Node and may read sources (e.g. a purity test that scans imports); they never ship.
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": restrictImports(
        [
          {
            group: [
              "next",
              "next/*",
              "react",
              "react/*",
              "react-dom",
              "react-dom/*",
              "@supabase/*",
              "node:*",
            ],
            message: MSG.pure,
          },
        ],
        ["fs", "path", "os", "child_process", "crypto", "http", "https", "net"].map((name) => ({
          name,
          message: MSG.pure,
        })),
      ),
    },
  },

  // ---- network egress in client code ----------------------------------------------------------------------------
  {
    name: "sd/egress/client",
    files: [
      `${WEB}/components/**/${CODE.slice(3)}`,
      `${WEB}/features/**/${CODE.slice(3)}`,
      `${WEB}/lib/**/${CODE.slice(3)}`,
    ],
    ignores: [`${WEB}/lib/api.ts`, `${WEB}/lib/server/**`, "**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-globals": ["error", ...egressGlobals],
      "no-restricted-properties": ["error", ...egressProps],
    },
  },

  // ---- XSS and wire types ------------------------------------------------------------------------------------------
  {
    name: "sd/syntax/web-and-packages",
    files: [`${WEB}/**/${CODE.slice(3)}`, `packages/**/${CODE.slice(3)}`],
    // packages/privacy wraps any outgoing request generically (the chokepoint core), so it is exempt from the
    // wire-type naming rule; it still gets the dangerouslySetInnerHTML rule below.
    ignores: ["packages/contracts/**", "packages/privacy/**", "**/*.test.{ts,tsx}"],
    rules: { "no-restricted-syntax": ["error", ...restrictedSyntax, ...wireTypeSyntax] },
  },
  {
    name: "sd/syntax/everywhere-else",
    files: [CODE],
    ignores: [`${WEB}/**`, "packages/**"],
    rules: { "no-restricted-syntax": ["error", ...restrictedSyntax] },
  },
  {
    name: "sd/syntax/contracts-and-privacy",
    files: ["packages/contracts/**/*.{ts,tsx}", "packages/privacy/**/*.{ts,tsx}"],
    rules: { "no-restricted-syntax": ["error", ...restrictedSyntax] },
  },

  // Node scripts (guards, seeds) run in Node, not the browser.
  {
    name: "sd/node-scripts",
    files: ["scripts/**/*.{mjs,js,ts}", "*.config.{ts,mjs,js}", "vitest.*.ts"],
    rules: { "no-console": "off" },
  },
);
