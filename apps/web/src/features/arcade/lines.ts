// Deterministic flavour lines from the game decks (§9.2): locale-filtered, picked by a salt so both players and a
// reload see the same line.
import type { Lang, RoomKind } from "@sd/contracts";
import {
  deckFor,
  fillTemplate,
  hashString,
  textFor,
  type DeckChoice,
  type DeckItem,
} from "@sd/games";

export function pickItem(
  kind: RoomKind,
  group: string,
  locale: DeckChoice,
  salt: string,
  tag?: string,
): DeckItem | null {
  const all = deckFor(kind, locale, { group, ...(tag ? { tag } : {}) });
  const pool = all.length > 0 ? all : deckFor(kind, "mixed", { group, ...(tag ? { tag } : {}) });
  if (pool.length === 0) return null;
  return pool[hashString(salt) % pool.length] ?? null;
}

export function pickLine(
  kind: RoomKind,
  group: string,
  locale: DeckChoice,
  salt: string,
  lang: Lang,
  vars: Record<string, string | number> = {},
  tag?: string,
): string | null {
  const it = pickItem(kind, group, locale, salt, tag);
  return it ? fillTemplate(textFor(it, lang), vars) : null;
}

/** Hindi deck text needs lang="hi" on its element (§17.9). */
export const langAttr = (lang: Lang): { lang?: string } => (lang === "hi" ? { lang: "hi" } : {});
