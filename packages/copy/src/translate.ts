// `t()` and the language tables. Kept separate from index.ts so other modules can import it without cycles.
import type { Lang } from "@sd/contracts";
import { en } from "./strings.en";
import type { CopyId } from "./strings.en";
import { hi } from "./strings.hi";
import { hinglish } from "./strings.hinglish";

export type { CopyId } from "./strings.en";

export const COPY: Readonly<Record<Lang, Readonly<Record<CopyId, string>>>> = { en, hinglish, hi };
export const COPY_IDS = Object.keys(en) as CopyId[];

export function isCopyId(x: string): x is CopyId {
  return Object.prototype.hasOwnProperty.call(en, x);
}

export type CopyVars = Readonly<Record<string, string | number>>;

/**
 * Fills `{name}`-style placeholders. Unknown placeholders are left as they are (e.g. `{friend}` stays until the
 * device fills it). Values are inserted literally (no `$&`-style replacement patterns).
 */
export function interpolate(template: string, vars?: CopyVars): string {
  if (!vars) return template;
  return template.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (whole, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : whole,
  );
}

/** Looks up a copy string in `lang` (falling back to English when missing or empty) and interpolates `vars`. */
export function t(id: CopyId, lang: Lang, vars?: CopyVars): string {
  const table = COPY[lang] as Readonly<Record<string, string>> | undefined;
  const raw = table?.[id];
  return interpolate(raw !== undefined && raw !== "" ? raw : en[id], vars);
}
