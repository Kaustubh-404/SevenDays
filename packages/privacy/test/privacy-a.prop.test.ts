// Validates: FR-PRIV-001, FR-PRIV-002, FR-AI-002, P-PRIV-a
// P-PRIV-a: for random action sequences over the curse flow with arbitrary ghost names (Latin, Devanagari,
// Tamil, Arabic, emoji, multi-word), numbers and memories, an instrumented client records every request that
// passes the chokepoint. No recorded URL, header or body ever contains a registered name token, number or
// label; every buggy "leak" request is blocked; and the honest requests (including the redacted draft) are
// never blocked.
import { DRAFT_TONES, GAPS, HOW_WE_KNEW, LANGS } from "@sd/contracts";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  NAME_FIXTURES,
  buildDraftPayload,
  buildShareUrl,
  clearSecrets,
  foldToken,
  guardRequest,
  nameTokens,
  registerSecret,
} from "../src/index";
import type { OutgoingRequest } from "../src/index";

afterEach(() => clearSecrets());

// Words that appear in honest, non-secret request text; generated names avoid them so liveness is meaningful.
const VOCAB = new Set(
  [
    "post",
    "get",
    "api",
    "curse",
    "pass",
    "advance",
    "draft",
    "ghost",
    "link",
    "rooms",
    "room",
    "move",
    "events",
    "nodeid",
    "clientEventId",
    "event",
    "summon",
    "lift",
    "column",
    "type",
    "meta",
    "content",
    "application",
    "json",
    "accept",
    "lang",
    "vibe",
    "howweknew",
    "gap",
    "memory",
    "includecandlelink",
    "true",
    "false",
    "null",
    "friend",
    "tape",
    "opened",
    "channel",
    "whatsapp",
    "found",
    ...LANGS,
    ...DRAFT_TONES,
    ...HOW_WE_KNEW,
  ].map((w) => w.toLowerCase()),
);

const ALPHABETS = [
  "abcdefghijklmnopqrstuvwxyz",
  "ABCDEFGHIJKLMNOPQRSTUVWXYZéüñ",
  "अआइईउऊएऐओऔकखगघचछजझटठडढतथदधनपफबभमयरलवशसह",
  "கஙசஞடணதநபமயரலவழளறன",
  "ابتثجحخدذرزسشصضطظعغفقكلمنهوي",
];
const word = fc
  .constantFrom(...ALPHABETS)
  .chain((alpha) => fc.string({ unit: fc.constantFrom(...alpha), minLength: 3, maxLength: 9 }));
const name = fc
  .oneof(
    fc.constantFrom(
      NAME_FIXTURES.ascii,
      NAME_FIXTURES.devanagari,
      NAME_FIXTURES.tamil,
      NAME_FIXTURES.emoji,
      NAME_FIXTURES.rtl,
      NAME_FIXTURES.long64,
      NAME_FIXTURES.multiWord,
    ),
    word,
    fc.tuple(word, word).map(([a, b]) => `${a} ${b}`),
    fc.tuple(word, fc.constantFrom(" 🌸", "!", "-ji", " (gym)")).map(([a, b]) => a + b),
  )
  .filter((n) => nameTokens(n).length > 0 && nameTokens(n).every((t) => !VOCAB.has(foldToken(t))));
const phone = fc.oneof(
  fc.constantFrom("98765 43210", "+1 (415) 555-0134", "+91 99999 12345", "098765-43210"),
  fc.stringMatching(/^[6-9]\d{9}$/),
  fc.stringMatching(/^\+\d{1,3} \d{3,5}[ -]\d{4,6}$/),
);
const filler = fc.constantFrom(
  "the",
  "and",
  "I",
  "at",
  "hostel",
  "canteen",
  "chai",
  "rain",
  "2012",
  "बारिश",
  "का",
  "!",
  ",",
);
const memory = (n: string, p: string) =>
  fc
    .array(
      fc.oneof(
        filler,
        fc.constant(n),
        fc.constant(n.toUpperCase()),
        fc.constant(p),
        fc.constant("x@example.com"),
      ),
      { maxLength: 10 },
    )
    .map((parts) => parts.join(" "));

type Action =
  | { kind: "nameGhost"; name: string; phone: string; memory: string }
  | { kind: "addLabel"; label: string }
  | { kind: "pass" }
  | { kind: "advance"; event: "summon" | "lift" }
  | {
      kind: "draft";
      lang: (typeof LANGS)[number];
      vibe: (typeof DRAFT_TONES)[number];
      how: (typeof HOW_WE_KNEW)[number];
      gap: (typeof GAPS)[number];
      candle: boolean;
    }
  | { kind: "ghostLink"; signAs: string }
  | { kind: "move"; column: number }
  | {
      kind: "leak";
      what: "name" | "phone" | "label";
      where: "body" | "url" | "header";
      shape: "plain" | "upper" | "json" | "url";
    };

const ghostAction = fc
  .tuple(name, phone)
  .chain(([n, p]) =>
    memory(n, p).map((m): Action => ({ kind: "nameGhost", name: n, phone: p, memory: m })),
  );
const action: fc.Arbitrary<Action> = fc.oneof(
  ghostAction,
  name.map((label): Action => ({ kind: "addLabel", label })),
  fc.constant<Action>({ kind: "pass" }),
  fc.constantFrom<Action>({ kind: "advance", event: "summon" }, { kind: "advance", event: "lift" }),
  fc
    .record({
      lang: fc.constantFrom(...LANGS),
      vibe: fc.constantFrom(...DRAFT_TONES),
      how: fc.constantFrom(...HOW_WE_KNEW),
      gap: fc.constantFrom(...GAPS),
      candle: fc.boolean(),
    })
    .map((r): Action => ({ kind: "draft", ...r })),
  fc.constantFrom("Dev", "Anu", "").map((signAs): Action => ({ kind: "ghostLink", signAs })),
  fc.integer({ min: 0, max: 6 }).map((column): Action => ({ kind: "move", column })),
  fc
    .record({
      what: fc.constantFrom("name" as const, "phone" as const, "label" as const),
      where: fc.constantFrom("body" as const, "url" as const, "header" as const),
      shape: fc.constantFrom("plain" as const, "upper" as const, "json" as const, "url" as const),
    })
    .map((r): Action => ({ kind: "leak", ...r })),
);

interface Recorded {
  url: string;
  headers: string;
  body: string;
}

/** Independent oracle with the §15.4 matching rules: does `text` contain any of the secrets? */
function leaks(text: string, names: readonly string[], phones: readonly string[]): boolean {
  const variants = [text, safeUrl(text), safeJson(text), safeUrl(safeUrl(text))].map((v) =>
    v.normalize("NFC").toLowerCase().split("{friend}").join(" "),
  );
  const words = new Set(variants.flatMap((v) => v.split(/[^\p{L}\p{M}\p{N}]+/u)));
  for (const n of names)
    for (const tok of nameTokens(n)) if (words.has(foldToken(tok))) return true;
  const runs = variants
    .flatMap((v) => v.match(/\d(?:[\s\-.()+]*\d)*/g) ?? [])
    .map((r) => r.replace(/\D/g, ""));
  for (const p of phones) {
    const tail = p.replace(/\D/g, "").slice(-7);
    if (tail.length === 7 && runs.some((r) => r.includes(tail))) return true;
  }
  return false;
}
function safeUrl(text: string): string {
  return text.replace(/\+/g, " ").replace(/(?:%[0-9A-Fa-f]{2})+/g, (seq) => {
    try {
      return decodeURIComponent(seq);
    } catch {
      return seq;
    }
  });
}
function safeJson(text: string): string {
  return text
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\[nrtbf]/g, " ");
}

class InstrumentedClient {
  readonly recorded: Recorded[] = [];
  blockedHonest = 0;
  blockedLeaks = 0;
  readonly names: string[] = [];
  readonly phones: string[] = [];
  readonly labels: string[] = [];
  ghost: { name: string; phone: string; memory: string } | null = null;
  private seq = 0;

  constructor(private readonly nodeId: string) {}

  private send(req: OutgoingRequest, honest: boolean) {
    const g = guardRequest(req);
    if (g.ok) {
      this.recorded.push({
        url: g.url,
        headers: Object.entries(req.headers ?? {})
          .map(([k, v]) => `${k}: ${v}`)
          .join("\n"),
        body: g.body ?? "",
      });
    } else if (honest) this.blockedHonest++;
    else this.blockedLeaks++;
    return g.ok;
  }

  private eventId() {
    this.seq++;
    // Hex letters only, so synthetic ids never form digit runs that could look like a phone number.
    const tail = this.seq
      .toString(6)
      .replace(/\d/g, (d) => "abcdef"[Number(d)] ?? "f")
      .padStart(12, "f");
    return `ffffffff-ffff-4fff-afff-${tail}`;
  }

  run(a: Action): void {
    switch (a.kind) {
      case "nameGhost":
        // lib/ghosts stores it locally and registers it with the chokepoint; nothing is sent.
        this.ghost = { name: a.name, phone: a.phone, memory: a.memory };
        this.names.push(a.name);
        this.phones.push(a.phone);
        registerSecret("name", a.name);
        registerSecret("phone", a.phone);
        registerSecret("memory", a.memory);
        return;
      case "addLabel":
        this.labels.push(a.label);
        registerSecret("label", a.label);
        return;
      case "pass":
        this.send(
          {
            method: "POST",
            url: "/api/curse/pass",
            body: { nodeId: this.nodeId, clientEventId: this.eventId() },
          },
          true,
        );
        return;
      case "advance":
        this.send(
          {
            method: "POST",
            url: "/api/curse/advance",
            body: { nodeId: this.nodeId, event: a.event, clientEventId: this.eventId() },
          },
          true,
        );
        return;
      case "draft": {
        if (!this.ghost) return;
        const payload = buildDraftPayload({
          nodeId: this.nodeId,
          lang: a.lang,
          vibe: a.vibe,
          howWeKnew: a.how,
          gap: a.gap,
          ghost: { name: this.ghost.name, phone: this.ghost.phone },
          memory: this.ghost.memory,
          // Every local name the device knows, not only this ghost's (FR-AI-002 "any typed name-like token").
          alsoRedact: [...this.names, ...this.labels],
          includeCandleLink: a.candle,
        });
        this.send(
          {
            method: "POST",
            url: "/api/draft",
            headers: { "content-type": "application/json" },
            body: payload,
          },
          true,
        );
        return;
      }
      case "ghostLink": {
        const ok = this.send(
          { method: "POST", url: "/api/ghost-link", body: { nodeId: this.nodeId } },
          true,
        );
        // The candle link with the sender's first name is built on the device and goes into wa.me, not to us.
        if (ok)
          expect(
            buildShareUrl("https://sevendays.example", "/r/AbCdEfGhIjKlMnOpQrStUv", {
              f: a.signAs,
            }),
          ).toContain("/r/");
        return;
      }
      case "move":
        this.send(
          { method: "POST", url: `/api/rooms/${this.nodeId}/move`, body: { column: a.column } },
          true,
        );
        return;
      case "leak": {
        const pool =
          a.what === "name" ? this.names : a.what === "phone" ? this.phones : this.labels;
        const secret = pool[pool.length - 1];
        if (secret === undefined) return;
        const shaped =
          a.shape === "upper"
            ? secret.toUpperCase()
            : a.shape === "json"
              ? JSON.stringify(`x\n${secret}`).slice(1, -1)
              : a.shape === "url"
                ? encodeURIComponent(` ${secret}`)
                : secret;
        const req: OutgoingRequest =
          a.where === "url"
            ? { method: "GET", url: `/api/search?handle=${encodeURIComponent(shaped)}` }
            : a.where === "header"
              ? {
                  method: "POST",
                  url: "/api/events",
                  headers: { "x-debug": shaped },
                  body: { type: "tape_opened" },
                }
              : { method: "POST", url: "/api/polaroids", body: { caption: `with ${shaped}` } };
        this.send(req, false);
        return;
      }
    }
  }
}

describe("P-PRIV-a: nothing local leaves the device", () => {
  it("no recorded request contains a registered secret; leaks are blocked; honest requests pass", () => {
    fc.assert(
      fc.property(
        fc.uuid({ version: 4 }),
        ghostAction,
        fc.array(action, { maxLength: 25 }),
        (nodeId, first, rest) => {
          // Every sequence starts by naming a ghost (as the curse flow does), so drafts and leaks are exercised.
          const actions = [first, ...rest];
          clearSecrets();
          const client = new InstrumentedClient(nodeId);
          let leakAttempts = 0;
          for (const a of actions) {
            const before = client.recorded.length;
            const isLeak =
              a.kind === "leak" &&
              (a.what === "name"
                ? client.names
                : a.what === "phone"
                  ? client.phones
                  : client.labels
              ).length > 0;
            client.run(a);
            if (isLeak) {
              leakAttempts++;
              expect(client.recorded.length).toBe(before);
            }
          }
          for (const r of client.recorded) {
            const all = `${r.url}\n${r.headers}\n${r.body}`;
            expect(leaks(all, [...client.names, ...client.labels], client.phones), all).toBe(false);
          }
          expect(client.blockedLeaks).toBe(leakAttempts);
          expect(client.blockedHonest).toBe(0);
        },
      ),
    );
  });
});
