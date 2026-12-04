import path from "node:path";
import { defineConfig } from "vitest/config";

const pkgs = path.resolve(import.meta.dirname, "packages");
const web = path.resolve(import.meta.dirname, "apps/web/src");

const exclude = ["**/node_modules/**", "**/.next/**", "e2e/**"];

export default defineConfig({
  // apps/web/tsconfig.json keeps "jsx": "preserve" for Next; tests that import web .tsx modules (OG cards) need the
  // automatic React runtime instead.
  oxc: { jsx: { runtime: "automatic", importSource: "react" } },
  resolve: {
    alias: [
      { find: /^@sd\/([a-z-]+)$/, replacement: `${pkgs}/$1/src/index.ts` },
      { find: /^@sd\/([a-z-]+)\/(.+)$/, replacement: `${pkgs}/$1/src/$2.ts` },
      // apps/web's own "@/…" path alias (apps/web/tsconfig.json), for tests that import web modules.
      { find: /^@\/(.+)$/, replacement: `${web}/$1` },
    ],
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["packages/**/*.test.ts", "apps/web/src/**/*.test.ts", "scripts/**/*.test.ts"],
          exclude: [...exclude, "**/*.prop.test.ts", "**/*.int.test.ts", "**/*.contract.test.ts"],
          environment: "node",
        },
      },
      {
        extends: true,
        test: {
          name: "props",
          include: ["packages/**/*.prop.test.ts", "apps/web/src/**/*.prop.test.ts"],
          exclude,
          environment: "node",
          setupFiles: ["./vitest.fc-setup.ts"],
          testTimeout: process.env.FC_TIER === "deep" ? 600_000 : 30_000,
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["supabase/tests/**/*.int.test.ts", "apps/web/src/**/*.int.test.ts"],
          exclude,
          environment: "node",
          setupFiles: ["./vitest.int-setup.ts"],
          testTimeout: 60_000,
          fileParallelism: false,
        },
      },
      {
        // Contract layer (§18.1): schema-level tests in packages/contracts/test (no server; they also run in `unit`)
        // and route-level `*.contract.test.ts` files that call every /api route on the running app (APP_URL,
        // default http://localhost:3000) backed by the local Supabase stack. Vitest ignores `fileParallelism` inside a
        // project block, so `pnpm test:contracts` passes --no-file-parallelism (as `test:integration` does).
        extends: true,
        test: {
          name: "contracts",
          include: ["packages/contracts/test/**/*.test.ts", "supabase/tests/**/*.contract.test.ts"],
          exclude,
          environment: "node",
          setupFiles: ["./vitest.int-setup.ts"],
          testTimeout: 60_000,
          fileParallelism: false,
        },
      },
    ],
  },
});
