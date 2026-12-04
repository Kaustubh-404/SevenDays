// `sim check`: replays an anonymous staging export through the real rules and reports violations
// of P-CORE-a…f (plus any other illegal transition, as P-CORE-i) with the minimal event slice.
// Pure: the CLI reads the file.
import type { NodeEvent, NodeRecord } from "@sd/chain-core";
import { checkForest, createNode, nodeReducer, recordPass } from "@sd/chain-core";
import { isActiveState } from "@sd/contracts";

/**
 * One line of the export (JSON lines). Ids are opaque aliases, never real ids or names:
 * `{"at":"2026-12-03T05:00:00Z","type":"claimed","node":"n7","player":"a3","parent":"n2","depth":1}`
 */
export type AnonEvent = {
  at: string;
  type: string;
  node: string;
  player?: string;
  parent?: string | null;
  value?: "yes" | "not_yet" | "no";
  depth?: number;
};

export type CheckProperty =
  "P-CORE-a" | "P-CORE-b" | "P-CORE-c" | "P-CORE-d" | "P-CORE-e" | "P-CORE-f" | "P-CORE-i";
export type CheckViolation = {
  property: CheckProperty;
  node: string;
  message: string;
  slice: AnonEvent[];
};
export type CheckReport = {
  events: number;
  nodes: number;
  skipped: number;
  violations: CheckViolation[];
  dataIssues: string[];
};

const CREATE: Record<string, "claim" | "root" | "demo" | "ghost"> = {
  claimed: "claim",
  root_started: "root",
  orphan_restart: "root",
  demo_joined: "demo",
  ghost_joined: "ghost",
};
const LIFECYCLE = new Set([
  "pass_created",
  "warmed",
  "summoned",
  "reached_out",
  "ghost_replied",
  "lapsed",
  "rewound",
  "broken",
]);

/** Parses JSON lines; blank lines and `#` comments are ignored. */
export function parseEventLines(text: string): { events: AnonEvent[]; errors: string[] } {
  const events: AnonEvent[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const s = line.trim();
    if (s === "" || s.startsWith("#")) return;
    try {
      const o = JSON.parse(s) as Partial<AnonEvent>;
      if (typeof o.at !== "string" || typeof o.type !== "string" || typeof o.node !== "string") {
        errors.push(`line ${i + 1}: needs string fields at, type, node`);
        return;
      }
      if (!Number.isFinite(Date.parse(o.at))) {
        errors.push(`line ${i + 1}: unparseable time ${o.at}`);
        return;
      }
      events.push(o as AnonEvent);
    } catch {
      errors.push(`line ${i + 1}: not JSON`);
    }
  });
  return { events, errors };
}

export function checkEvents(input: readonly AnonEvent[]): CheckReport {
  // Stable sort by time; file order breaks ties.
  const events = input
    .map((e, i) => ({ e, i, t: Date.parse(e.at) }))
    .sort((a, b) => a.t - b.t || a.i - b.i)
    .map((x) => x.e);
  const nodes = new Map<string, NodeRecord>();
  const report: CheckReport = {
    events: events.length,
    nodes: 0,
    skipped: 0,
    violations: [],
    dataIssues: [],
  };
  const seen = new Set<string>();

  // Minimal slice: the node's own events up to the violation, plus only the creation events of the
  // other nodes involved (its parent, path or the player's other active node).
  const sliceFor = (upto: number, ids: readonly string[]) =>
    events
      .slice(0, upto + 1)
      .filter((e) => e.node === ids[0] || (ids.includes(e.node) && CREATE[e.type] !== undefined));
  const violate = (
    property: CheckProperty,
    node: string,
    message: string,
    upto: number,
    ids: string[],
  ) => {
    const key = `${property}|${node}|${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    report.violations.push({ property, node, message, slice: sliceFor(upto, ids) });
  };
  const activeOf = (player: string, except?: string) =>
    [...nodes.values()].filter(
      (n) => n.playerId === player && n.id !== except && isActiveState(n.state),
    );

  events.forEach((e, idx) => {
    const now = new Date(e.at);
    const kind = CREATE[e.type];
    if (kind !== undefined) {
      if (nodes.has(e.node)) {
        report.dataIssues.push(`${e.node}: created twice (${e.type} at ${e.at})`);
        return;
      }
      const player = e.player ?? `anon:${e.node}`;
      const parentId = e.parent ?? null;
      const parent = parentId === null ? null : (nodes.get(parentId) ?? null);
      const ids = parentId === null ? [e.node] : [e.node, parentId];
      if (parentId !== null && parent === null) {
        violate("P-CORE-a", e.node, `parent ${parentId} not found when ${e.type}`, idx, ids);
        return;
      }
      if ((kind === "claim" || kind === "ghost") && parent === null) {
        violate("P-CORE-a", e.node, `${e.type} without a parent`, idx, ids);
        return;
      }
      if (parent !== null && kind !== "demo") {
        const pathPlayers = parent.path.map((id) => nodes.get(id)?.playerId);
        if (pathPlayers.includes(player)) {
          violate("P-CORE-b", e.node, `player is already on the parent's path (cycle)`, idx, [
            e.node,
            ...parent.path,
          ]);
        }
      }
      if (e.player !== undefined && activeOf(player).length > 0) {
        violate("P-CORE-d", e.node, `player already had an active node`, idx, [
          e.node,
          ...activeOf(player).map((n) => n.id),
        ]);
      }
      const r = createNode({
        kind,
        id: e.node,
        playerId: player,
        parent: kind === "root" ? null : parent,
        now,
      });
      if (!r.ok) {
        violate("P-CORE-b", e.node, `node cannot be created (${r.code})`, idx, ids);
        return;
      }
      if (e.depth !== undefined && e.depth !== r.state.depth) {
        violate(
          "P-CORE-a",
          e.node,
          `exported depth ${e.depth} ≠ parent depth + 1 = ${r.state.depth}`,
          idx,
          ids,
        );
      }
      nodes.set(e.node, r.state);
      return;
    }
    if (!LIFECYCLE.has(e.type)) {
      report.skipped++;
      return;
    }
    const node = nodes.get(e.node);
    if (node === undefined) {
      report.dataIssues.push(`${e.node}: ${e.type} before the node was created`);
      return;
    }
    if (e.type === "pass_created") {
      const r = recordPass(node);
      if (r.ok) nodes.set(e.node, r.state);
      else
        violate(
          "P-CORE-c",
          e.node,
          `pass ${node.passesUsed + 1} while ${node.state} (${r.code})`,
          idx,
          [e.node],
        );
      return;
    }
    const others = activeOf(node.playerId, node.id);
    const ev: NodeEvent =
      e.type === "warmed"
        ? { type: "warm" }
        : e.type === "summoned"
          ? { type: "summon" }
          : e.type === "reached_out"
            ? { type: "reached_out" }
            : e.type === "ghost_replied"
              ? { type: "ghost_replied", value: e.value ?? "yes" }
              : e.type === "lapsed"
                ? { type: "deadline" }
                : e.type === "rewound"
                  ? { type: "rewind", hasOtherActive: others.length > 0 }
                  : { type: "break" };
    const r = nodeReducer(node, ev, { now });
    if (r.ok) {
      nodes.set(e.node, r.state);
      return;
    }
    const where = `${e.type} while ${node.state}`;
    switch (e.type) {
      case "warmed":
        violate(
          node.passesUsed < 1 ? "P-CORE-c" : "P-CORE-e",
          e.node,
          `${where}${node.passesUsed < 1 ? " before pass 1" : ""}`,
          idx,
          [e.node],
        );
        break;
      case "summoned":
      case "reached_out":
        violate(
          "P-CORE-e",
          e.node,
          node.state === "lifted" ? `${where} (lifted twice)` : where,
          idx,
          [e.node],
        );
        break;
      case "lapsed":
        violate(
          "P-CORE-f",
          e.node,
          now < node.deadlineAt ? `${where} before its deadline` : where,
          idx,
          [e.node],
        );
        break;
      case "rewound":
        if (others.length > 0)
          violate("P-CORE-d", e.node, `${where} with another active node`, idx, [
            e.node,
            ...others.map((n) => n.id),
          ]);
        else
          violate(
            "P-CORE-f",
            e.node,
            node.rewindsUsed === 1 ? `${where} (second rewind)` : where,
            idx,
            [e.node],
          );
        break;
      default:
        violate("P-CORE-i", e.node, where, idx, [e.node]);
    }
  });

  // Static invariants over the final forest.
  for (const v of checkForest([...nodes.values()])) {
    violate(v.property, v.nodeId, v.message, events.length - 1, [v.nodeId]);
  }
  report.nodes = nodes.size;
  return report;
}
