import "server-only";
import { z } from "zod";

const Env = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(10),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10),
  ANTHROPIC_API_KEY: z.string().optional(),
  DRAFT_MODE: z.enum(["live", "mock", "off"]).default("mock"),
  DRAFT_DAILY_CAP: z.coerce.number().int().min(0).default(2000),
  DRAFT_USER_HOURLY: z.coerce.number().int().min(0).default(8),
  DRAFT_USER_DAILY: z.coerce.number().int().min(0).default(20),
  AI_PROVIDER: z.enum(["anthropic", "bedrock"]).default("anthropic"),
  AWS_REGION: z.string().optional(),
  CRON_SECRET: z.string().min(16),
  LINK_TOKEN_SECRET: z.string().min(16),
  DEMO_INVITE_TOKEN: z.string().regex(/^[A-Za-z0-9_-]{22}$/).optional(),
  NEXT_PUBLIC_FLAGS: z.string().default(""),
  POLAROID_MAX_BYTES: z.coerce.number().int().default(2_097_152),
  OG_STATIC: z.string().optional(),
});
export type ServerEnv = z.infer<typeof Env>;

let cached: ServerEnv | null = null;
/** Validated server environment. Throws once, loudly, on misconfiguration (never logs values). */
export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = Env.safeParse(process.env);
  if (!parsed.success) {
    const keys = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Server environment is incomplete: ${keys}`);
  }
  cached = parsed.data;
  return cached;
}

export const siteUrl = () => env().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
export const flagOn = (flag: string) =>
  env().NEXT_PUBLIC_FLAGS.split(",").map((s) => s.trim()).includes(flag);
/** Fixed ids of the demo partition (supabase/seed.sql). */
export const TOMBSTONE_PLAYER_ID = "00000000-0000-4000-8000-0000000000d0";
export const DEMO_ROOT_NODE_ID = "de000000-0000-4000-8000-000000000000";
