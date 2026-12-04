// clientEventId dedupe (FR-CURSE-020, P-CORE-h). Models `events.client_event_id`: the server stores
// the first successful result and returns it unchanged for any retry with the same id.
import type { ReducerOk, ReducerResult } from "@sd/contracts";

export type AppliedResults<S, E> = Map<string, ReducerOk<S, E>>;

export type ApplyOnceResult<S, E> = ReducerResult<S, E> & {
  /** True when the result came from the store; the caller must not write or perform effects. */
  replayed: boolean;
};

/** The dedupe key is per player, like the unique index `(player_id, client_event_id)`. */
export const dedupeKey = (playerId: string, clientEventId: string): string =>
  `${playerId}:${clientEventId}`;

/**
 * Runs `fn` at most once per `clientEventId` that succeeded.
 * - Seen before: returns the stored result with `effects: []` and `replayed: true`; `fn` is not
 *   called. The current state is whatever the store holds now, not the stored snapshot.
 * - New and `fn` succeeds: stores and returns it.
 * - New and `fn` fails: nothing is stored (a failed request writes no `events` row), so a retry
 *   re-evaluates against the then-current state.
 */
export function applyOnce<S, E>(
  applied: AppliedResults<S, E>,
  clientEventId: string,
  fn: () => ReducerResult<S, E>,
): ApplyOnceResult<S, E> {
  const stored = applied.get(clientEventId);
  if (stored !== undefined) return { ok: true, state: stored.state, effects: [], replayed: true };
  const result = fn();
  if (result.ok) applied.set(clientEventId, result);
  return { ...result, replayed: false };
}
