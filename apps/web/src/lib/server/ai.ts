import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { OpenersSchema, type DraftRequest } from "@sd/contracts";
import { buildOpenerUserTurn, OPENER_SYSTEM_PROMPT_V1 } from "@sd/copy/prompt";
import { env } from "./env";

export type ModelCall =
  | { kind: "ok"; output: unknown; usage: Record<string, number | null>; stopReason: string | null }
  | { kind: "refusal" | "max_tokens" | "unparsed"; stopReason: string | null }
  | { kind: "timeout" | "rate_limited" | "connection" | "status" | "unavailable" };

let client: Anthropic | null = null;
function anthropic(): Anthropic | null {
  const key = env().ANTHROPIC_API_KEY;
  if (!key) return null;
  if (!client) client = new Anthropic({ apiKey: key, timeout: 20_000, maxRetries: 1 });
  return client;
}

/**
 * One drafting call (§14.5): claude-opus-5-5, effort low, structured output via Zod, the frozen system prompt
 * cached, server-side refusal fallbacks. Never logs or returns request/response bodies.
 */
export async function callOpenerModel(req: DraftRequest, timeoutMs: number): Promise<ModelCall> {
  const c = anthropic();
  if (!c) return { kind: "unavailable" };

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const msg = await c.beta.messages.parse(
      {
        model: "claude-opus-5-5",
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        cache_control: { type: "ephemeral" },
        system: [{ type: "text", text: OPENER_SYSTEM_PROMPT_V1 }],
        // the validated request minus nodeId and regen: chips + redacted memory only (§14.4 user turn)
        messages: [{ role: "user", content: buildOpenerUserTurn(req) }],
        output_config: { effort: "low", format: betaZodOutputFormat(OpenersSchema) },
      },
      { signal: ac.signal, timeout: timeoutMs + 500 },
    );
    const usage = {
      input: msg.usage.input_tokens ?? null,
      output: msg.usage.output_tokens ?? null,
      cacheRead: msg.usage.cache_read_input_tokens ?? null,
    };
    if (msg.stop_reason === "refusal") return { kind: "refusal", stopReason: msg.stop_reason };
    if (msg.stop_reason === "max_tokens") return { kind: "max_tokens", stopReason: msg.stop_reason };
    if (msg.parsed_output == null) return { kind: "unparsed", stopReason: msg.stop_reason ?? null };
    return { kind: "ok", output: msg.parsed_output, usage, stopReason: msg.stop_reason ?? null };
  } catch (e) {
    if (ac.signal.aborted) return { kind: "timeout" };
    if (e instanceof Anthropic.RateLimitError) return { kind: "rate_limited" };
    if (e instanceof Anthropic.APIConnectionError) return { kind: "connection" };
    if (e instanceof Anthropic.APIError) return { kind: "status" };
    return { kind: "status" };
  } finally {
    clearTimeout(timer);
  }
}
