// Content decks (§9.2). All wording is our own. Validated by Zod when this module loads, so a bad deck
// fails the build and every test run. Guard G2 (copy lint) also reads the JSON files.
import { RoomKind } from "@sd/contracts";
import type { Lang } from "@sd/contracts";
import { z } from "zod";
import botKavyaJson from "./decks/bot-kavya.json";
import coffinJson from "./decks/coffin.json";
import rwJson from "./decks/rw.json";
import swlsJson from "./decks/swls.json";
import totJson from "./decks/tot.json";
import trackingJson from "./decks/tracking.json";
import type { DeckChoice } from "./types";

export const DECK_TEXT_MAX = 90;

const Line = z.string().min(1).max(DECK_TEXT_MAX);
export const DeckItemSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/, "ids look like swls.places.03"),
  game: RoomKind,
  group: z.string().min(1).max(40),
  locale: z.enum(["in", "us", "both"]),
  text: z.strictObject({ en: Line, hinglish: Line.optional(), hi: Line.optional() }),
  tags: z.array(z.string().min(1).max(60)).optional(),
  optIn: z.boolean().optional(),
});
export type DeckItem = z.infer<typeof DeckItemSchema>;
export const DeckSchema = z.array(DeckItemSchema);

export const DECK_FILES = ["swls", "rw", "coffin", "tot", "tracking", "bot-kavya"] as const;
export type DeckFile = (typeof DECK_FILES)[number];

function load(name: DeckFile, raw: unknown): readonly DeckItem[] {
  const parsed = DeckSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`Deck ${name}.json is invalid: ${parsed.error.message}`);
  return Object.freeze(parsed.data);
}

/** Every deck, validated. `bot-kavya` is Kavya's (DEMO GHOST · bot) content. */
export const DECKS: Readonly<Record<DeckFile, readonly DeckItem[]>> = Object.freeze({
  swls: load("swls", swlsJson),
  rw: load("rw", rwJson),
  coffin: load("coffin", coffinJson),
  tot: load("tot", totJson),
  tracking: load("tracking", trackingJson),
  "bot-kavya": load("bot-kavya", botKavyaJson),
});

/** The player-facing deck for each game (bot content excluded). */
export const GAME_DECK: Record<RoomKind, DeckFile> = {
  since_we_last_spoke: "swls",
  remember_when: "rw",
  coffin_drop: "coffin",
  trick_or_treat: "tot",
  tracking: "tracking",
};

const BY_ID: ReadonlyMap<string, DeckItem> = new Map(
  DECK_FILES.flatMap((f) => DECKS[f].map((it) => [it.id, it] as const)),
);

export const deckItem = (id: string): DeckItem | undefined => BY_ID.get(id);

/** Is this item eligible for a room/player deck choice? `both` is always eligible (§9.2). */
export function localeMatches(item: Pick<DeckItem, "locale">, deck: DeckChoice): boolean {
  return deck === "mixed" || item.locale === "both" || item.locale === deck;
}

export type DeckFilter = {
  /** Only this group (theme/tier). */
  group?: string;
  /** Include opt-in (tender/deeper) items. Default false. */
  includeOptIn?: boolean;
  /** Read Kavya's deck instead of the player-facing one. */
  bot?: boolean;
  /** Items carrying this tag. */
  tag?: string;
};

/**
 * Items for a game filtered by locale (`in` → in + both; `us` → us + both; `mixed` → all). Sorted by id so
 * seeded selection is stable across clients.
 */
export function deckFor(game: RoomKind, locale: DeckChoice, opts: DeckFilter = {}): DeckItem[] {
  const src = opts.bot ? DECKS["bot-kavya"].filter((it) => it.game === game) : DECKS[GAME_DECK[game]];
  return src
    .filter((it) => localeMatches(it, locale))
    .filter((it) => opts.group === undefined || it.group === opts.group)
    .filter((it) => opts.includeOptIn === true || it.optIn !== true)
    .filter((it) => opts.tag === undefined || (it.tags ?? []).includes(opts.tag))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The text in a language, falling back to English (Hindi falls back to Hinglish first). */
export function textFor(item: DeckItem, lang: Lang): string {
  if (lang === "hi") return item.text.hi ?? item.text.hinglish ?? item.text.en;
  if (lang === "hinglish") return item.text.hinglish ?? item.text.en;
  return item.text.en;
}

/** Fill `{name}`, `{link}`, `{n}`, `{emoji}` placeholders. Unknown placeholders are left as is. */
export function fillTemplate(text: string, vars: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
