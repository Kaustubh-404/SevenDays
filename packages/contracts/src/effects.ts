// Reducer effect descriptions (§10.4). Route handlers perform them after the database write succeeds.
import type { BondEventKind, WhisperKind } from "./enums";
import type { EventType, EventMeta } from "./events";

export type Effect =
  | {
      kind: "whisper";
      to: string;
      whisperKind: WhisperKind;
      refId?: string;
      payload?: Record<string, unknown>;
    }
  | {
      kind: "bond_event";
      bondId: string;
      eventKind: BondEventKind;
      sourceId: string;
      actorId: string;
    }
  | { kind: "broadcast"; topic: string; event: string; payload: Record<string, unknown> }
  | { kind: "analytics"; type: EventType; meta?: EventMeta }
  /** T13 (§6.3): revoke the node's open pass invites (status → 'revoked') and its ghost links. */
  | { kind: "revoke_links"; nodeId: string };
