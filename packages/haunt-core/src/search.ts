// Handle search (§8.5, FR-BOND-011…013, P-BOND-f).
//
// Exact normalised handle only: no partial matches, no display-name search, no listing, no
// autocomplete. "No such handle" and "blocked either way" are indistinguishable from outside —
// same body, same timing (the route pads to `SEARCH_PAD_MS`).
import { isHandleShapeValid, normaliseHandleInput } from "@sd/contracts";

export type SearchNormalised =
  | { ok: true; handle: string }
  | { ok: false; code: "invalid_handle_input" };

/** Trim, strip a leading `@`, lowercase, then validate the shape. Invalid input → 400. */
export function normaliseSearch(input: string): SearchNormalised {
  const handle = normaliseHandleInput(input);
  if (!isHandleShapeValid(handle)) return { ok: false, code: "invalid_handle_input" };
  return { ok: true, handle };
}

export interface SearchVisibilityInput {
  /** A profile with exactly this normalised handle exists. */
  found: boolean;
  /** Either player blocks the other (§8.10). */
  blockedEitherWay: boolean;
  /** `profiles.search_hidden_at` is set (3 distinct reports, §8.10). */
  searchHidden: boolean;
}

/**
 * True when the minimal card may be returned; false means the identical 404 for every reason
 * (P-BOND-f). A caller cannot tell "no such handle" from "blocked" from "hidden".
 */
export function searchVisible(input: SearchVisibilityInput): boolean {
  return input.found && !input.blockedEitherWay && !input.searchHidden;
}

