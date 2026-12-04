// POST /api/draft — 3 AI openers with template fallback (§14, FR-AI-001…010). The payload carries only chips and a
// redacted memory with {friend}; the server re-rejects PII. Bodies are never logged.
import { createHash } from "node:crypto";
import { containsPii, DraftRequest, type DraftResponse } from "@sd/contracts";
import { assembleOpeners, mockOpeners } from "@sd/copy/opener-validator";
import { checkTextAllowed } from "@sd/haunt-core/profanity";
import { route } from "@/lib/server/handler";
import { enforceLimits, per } from "@/lib/server/rate-limit";
import { fail } from "@/lib/server/errors";
import { env } from "@/lib/server/env";
import { loadOwnedNode, logEvent } from "@/lib/server/curse";
import { callOpenerModel } from "@/lib/server/ai";

export const maxDuration = 30;

// 10-minute in-memory de-duplication per function instance absorbs double taps (§14.8). Keyed by an input hash.
const recent = new Map<string, { at: number; body: DraftResponse }>();

export const POST = route(
  { name: "draft", auth: "player", body: DraftRequest, maxBytes: 4096 },
  async (c) => {
    const b = c.body;
    const e = env();
    if (b.memory && containsPii(b.memory)) return fail("pii_detected");
    const node = await loadOwnedNode(b.nodeId, c.playerId);
    if (!(["summoned", "rewound"].includes(node.state) || node.is_demo)) return fail("illegal_transition");

    // a double tap with identical input is served from the 10-minute dedupe without charging the quota
    const key = createHash("sha256").update(c.playerId + JSON.stringify(b)).digest("hex");
    const cached = recent.get(key);
    if (cached && Date.now() - cached.at < 600_000) return cached.body;
    const hourly = await enforceLimits([
      per.hour(`draft:p:${c.playerId}`, e.DRAFT_USER_HOURLY),
      per.day(`draft:pd:${c.playerId}`, e.DRAFT_USER_DAILY),
    ]);
    const remainingThisHour = hourly?.remaining ?? 0;

    const seed = Number.parseInt(key.slice(0, 8), 16);
    let mode: DraftResponse["mode"] = e.DRAFT_MODE === "live" ? "live" : e.DRAFT_MODE === "mock" ? "mock" : "template";
    let modelOutput: unknown = null;
    const started = Date.now();
    let outcome = "skipped";

    if (mode === "mock") {
      const body: DraftResponse = { mode: "mock", openers: mockOpeners(b.lang), remainingThisHour };
      await logEvent("draft_ok", { playerId: c.playerId, meta: { lang: b.lang }, isDemo: node.is_demo });
      return body;
    }
    const abusive = b.memory ? !checkTextAllowed(b.memory) : false;
    if (mode === "live" && !abusive) {
      // global daily cap (FR-AI-007, FR-OPS-004): beyond it, templates only
      try {
        await enforceLimits([per.day("draft:global", e.DRAFT_DAILY_CAP)]);
        const call = await callOpenerModel(b, 6_000);
        outcome = call.kind;
        if (call.kind === "ok") modelOutput = call.output;
        console.log(JSON.stringify({ rid: c.rid, route: "draft.model", outcome: call.kind, ms: Date.now() - started,
          ...(call.kind === "ok" ? { usage: call.usage, stop: call.stopReason } : {}) }));
      } catch {
        outcome = "global_cap";
      }
    }
    const assembled = assembleOpeners({ modelOutput, req: b, mode: modelOutput ? "live" : "template", seed });
    if (!modelOutput || assembled.aiKept === 0) mode = "template";
    const body: DraftResponse = { mode, openers: assembled.openers, remainingThisHour };
    recent.set(key, { at: Date.now(), body });
    if (recent.size > 500) recent.delete(recent.keys().next().value as string);
    console.log(JSON.stringify({ rid: c.rid, route: "draft.result", mode, aiKept: assembled.aiKept, outcome }));
    await logEvent(mode === "live" ? "draft_ok" : "draft_template", { playerId: c.playerId, meta: { lang: b.lang }, isDemo: node.is_demo });
    return body;
  },
);
