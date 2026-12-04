// Integration tests run against the local Supabase stack (`pnpm db:start && pnpm db:reset`).
import { config } from "dotenv";
config({ path: "apps/web/.env.local" });
