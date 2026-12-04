// The curse lifecycle reducer (§6.2, §6.3 transitions T1–T14) and node creation.
// Pure: `now` is injected, nothing reads a clock, nothing draws randomness (§10.4).
import type {
  Effect,
  EventType,
  GhostReply,
  NodeEdge,
  NodeState,
  ReducerResult,
} from "@sd/contracts";
import { CURSE_MS, GHOST_REPLY_WINDOW_MS, err, isActiveState, ok } from "@sd/contracts";

export type PassCount = 0 | 1 | 2 | 3;

/** The server's view of one person's curse (the `nodes` row, §12.2), in camelCase with `Date`s. */
export type NodeRecord = {
  id: string;
  playerId: string;
  parentId: string | null;
  rootId: string;
  edge: NodeEdge;
  /** Generations below the root (roots are 0). */
  depth: number;
  /** Node ids from the root down to this node, inclusive (the `ltree` path). */
  path: string[];
  state: NodeState;
  cursedAt: Date;
  deadlineAt: Date;
  warmedAt: Date | null;
  summonedAt: Date | null;
  reachedOutAt: Date | null;
  liftedAt: Date | null;
  lapsedAt: Date | null;
  brokenAt: Date | null;
  rewindsUsed: 0 | 1;
  ghostReplied: GhostReply;
  passesUsed: PassCount;
  isDemo: boolean;
};

export type GhostReplyValue = Exclude<GhostReply, "unknown">;

/** Events handled by `nodeReducer`. Creation (`claim`/`root`/`demo`/ghost join) is `createNode`. */
export type NodeEvent =
  | { type: "warm" }
  | { type: "summon" }
  | { type: "reached_out" }
  | { type: "ghost_replied"; value: GhostReplyValue }
  | { type: "deadline" }
  | { type: "rewind"; hasOtherActive: boolean }
  | { type: "break" };

export type NodeEventType = NodeEvent["type"];
export const NODE_EVENT_TYPES = [
  "warm",
  "summon",
  "reached_out",
  "ghost_replied",
  "deadline",
  "rewind",
  "break",
] as const satisfies readonly NodeEventType[];

/** Reducer context (§10.4). `actor`, when given, must own the node. */
export type NodeCtx = { now: Date; actor?: string };

const GHOST_REPLY_VALUES: readonly string[] = ["yes", "not_yet", "no"];

const analytics = (type: EventType): Effect => ({ kind: "analytics", type });

/**
 * Applies one lifecycle event to a node (§6.3 T4–T14).
 *
 * Effects are descriptions the route performs after its write commits: an `analytics` effect (the
 * `events` row) for every transition, plus `revoke_links` on break (T13). Stats counters and the
 * `spread` broadcasts in the table's Effects column are written by database triggers (§7.2,
 * §10.5.1 step 6), so the reducer does not emit them; nothing is ever sent to another person about a
 * lapse or a break (FR-CURSE-019).
 *
 * Any event not allowed from the current state, or whose guard fails, returns
 * `illegal_transition` (T14); the input node is never mutated.
 */
export function nodeReducer(
  node: NodeRecord,
  event: NodeEvent,
  ctx: NodeCtx,
): ReducerResult<NodeRecord, Effect> {
  if (ctx.actor !== undefined && ctx.actor !== node.playerId) return err("forbidden");
  const now = ctx.now;
  const illegal = err("illegal_transition");

  switch (event.type) {
    case "warm": {
      // T4: received → warmed, guard passes_used ≥ 1.
      if (node.state === "received" && node.passesUsed >= 1) {
        return ok({ ...node, state: "warmed", warmedAt: now }, [analytics("warmed")]);
      }
      // T5: rewound stays rewound, guard warmed_at is null and passes_used ≥ 1.
      if (node.state === "rewound" && node.warmedAt === null && node.passesUsed >= 1) {
        return ok({ ...node, warmedAt: now }, [analytics("warmed")]);
      }
      return illegal;
    }
    case "summon": {
      // T6: warmed → summoned.
      if (node.state === "warmed") {
        return ok({ ...node, state: "summoned", summonedAt: now }, [analytics("summoned")]);
      }
      // T7: rewound stays rewound, guard warmed_at not null.
      if (node.state === "rewound" && node.warmedAt !== null) {
        return ok({ ...node, summonedAt: now }, [analytics("summoned")]);
      }
      return illegal;
    }
    case "reached_out": {
      // T8: summoned → lifted. T9: rewound → lifted, guard warmed_at and summoned_at not null.
      const t8 = node.state === "summoned";
      const t9 = node.state === "rewound" && node.warmedAt !== null && node.summonedAt !== null;
      if (t8 || t9) {
        return ok({ ...node, state: "lifted", reachedOutAt: now, liftedAt: now }, [
          analytics("reached_out"),
        ]);
      }
      return illegal;
    }
    case "ghost_replied": {
      // T10: lifted, v in (yes, not_yet, no), at most 30 days after the lift.
      if (
        node.state === "lifted" &&
        node.liftedAt !== null &&
        GHOST_REPLY_VALUES.includes(event.value) &&
        now.getTime() - node.liftedAt.getTime() <= GHOST_REPLY_WINDOW_MS
      ) {
        return ok({ ...node, ghostReplied: event.value }, [analytics("ghost_replied")]);
      }
      return illegal;
    }
    case "deadline": {
      // T11: any active state → lapsed, guard now ≥ deadline_at. Open invites keep their own expiry.
      if (isActiveState(node.state) && now.getTime() >= node.deadlineAt.getTime()) {
        return ok({ ...node, state: "lapsed", lapsedAt: now }, [analytics("lapsed")]);
      }
      return illegal;
    }
    case "rewind": {
      // T12: lapsed → rewound, guard rewinds_used = 0 and no other active node. Progress kept.
      if (node.state === "lapsed" && node.rewindsUsed === 0 && !event.hasOtherActive) {
        return ok(
          {
            ...node,
            state: "rewound",
            rewindsUsed: 1,
            deadlineAt: new Date(now.getTime() + CURSE_MS),
          },
          [analytics("rewound")],
        );
      }
      return illegal;
    }
    case "break": {
      // T13: any active state → broken; revoke the node's open invites and ghost links.
      if (isActiveState(node.state)) {
        return ok({ ...node, state: "broken", brokenAt: now }, [
          analytics("broken"),
          { kind: "revoke_links", nodeId: node.id },
        ]);
      }
      return illegal;
    }
    default: {
      const _exhaustive: never = event;
      void _exhaustive;
      return illegal;
    }
  }
}

/**
 * How a node comes into being:
 * - `claim` (T1): a pass invite was claimed; `edge='pass'`, parent required.
 * - `root` (T2): a fresh tape with no parent; `edge='root'`, depth 0.
 * - `demo` (T3): the demo reel; `edge='demo'`, `isDemo=true`, parent = the demo-reel root
 *   (a parentless demo node is the reel root itself).
 * - `ghost`: a ghost tapped Join on a remembered link (FR-GHOST-005); `edge='ghost'`, parent =
 *   the sender's node.
 */
export type CreateKind = "claim" | "root" | "demo" | "ghost";

export type CreateNodeInput = {
  kind: CreateKind;
  id: string;
  playerId: string;
  parent: NodeRecord | null;
  now: Date;
  isDemo?: boolean;
  /** A root started from a used or dead link (logged as `orphan_restart`, §6.6). */
  orphanRestart?: boolean;
};

const EDGE_OF: Record<CreateKind, NodeEdge> = {
  claim: "pass",
  root: "root",
  demo: "demo",
  ghost: "ghost",
};

const CREATED_EVENT: Record<CreateKind, EventType> = {
  claim: "claimed",
  root: "root_started",
  demo: "demo_joined",
  ghost: "ghost_joined",
};

/**
 * Builds the new node row for T1/T2/T3 and the ghost edge. Callers run the guards first
 * (`checkClaim`, `checkRoot`); this only enforces the shape rules:
 * depth = parent.depth + 1 (0 for roots), path = parent.path + id, rootId = parent's root
 * (self for roots), state `received`, deadline = now + 7 days.
 *
 * The demo partition is closed under descent: a node is demo if its kind is `demo`, the caller
 * says so, or its parent is demo, so demo rows never leak into the real forest (P-STATS-b).
 */
export function createNode(input: CreateNodeInput): ReducerResult<NodeRecord, Effect> {
  const { kind, id, playerId, parent, now } = input;
  if (id.length === 0 || playerId.length === 0) return err("invalid_request");
  if ((kind === "claim" || kind === "ghost") && parent === null) return err("invalid_request");
  if (kind === "root" && parent !== null) return err("invalid_request");
  if (parent !== null && (parent.id === id || parent.path.includes(id))) {
    return err("illegal_transition");
  }

  const isDemo = kind === "demo" || input.isDemo === true || parent?.isDemo === true;
  const node: NodeRecord = {
    id,
    playerId,
    parentId: parent?.id ?? null,
    rootId: parent?.rootId ?? id,
    edge: EDGE_OF[kind],
    depth: parent === null ? 0 : parent.depth + 1,
    path: parent === null ? [id] : [...parent.path, id],
    state: "received",
    cursedAt: now,
    deadlineAt: new Date(now.getTime() + CURSE_MS),
    warmedAt: null,
    summonedAt: null,
    reachedOutAt: null,
    liftedAt: null,
    lapsedAt: null,
    brokenAt: null,
    rewindsUsed: 0,
    ghostReplied: "unknown",
    passesUsed: 0,
    isDemo,
  };
  const type: EventType =
    kind === "root" && input.orphanRestart === true ? "orphan_restart" : CREATED_EVENT[kind];
  return ok(node, [analytics(type)]);
}

/** True when the node counts toward the one-active-curse-per-player rule (FR-CURSE-005). */
export const isActiveNode = (node: Pick<NodeRecord, "state">): boolean => isActiveState(node.state);
