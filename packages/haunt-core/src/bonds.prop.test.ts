// Validates: FR-BOND-001, FR-BOND-003, FR-BOND-006, FR-BOND-008, FR-BOND-009, FR-SAFE-004,
// P-BOND-a, P-BOND-b, P-BOND-c, P-BOND-d
import { MAX_ACTIVE_BONDS, MAX_OUTGOING_PENDING } from "@sd/contracts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { bondReducer, checkLimits, pairKey } from "./bonds";
import type { Bond, BondEvent } from "./bonds";

const PLAYERS = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444",
] as const;

const T0 = Date.UTC(2026, 11, 2, 10, 0, 0);
const DAY = 86_400_000;

const player = (i: number): string => PLAYERS[i % PLAYERS.length] ?? PLAYERS[0];
const pairId = (a: string, b: string): string => {
  const { lo, hi } = pairKey(a, b);
  return `${lo}|${hi}`;
};

/**
 * The test ledger: the clock, the blocks table, and who has consented to each pair. Consent is
 * what P-BOND-b is about, and it is not stored on the row — the sequence of events is the only
 * place it exists, so the test tracks it alongside.
 */
interface Ledger {
  nowMs: number;
  consent: Map<string, Set<string>>;
  blocks: Set<string>;
  nextId: number;
}

/** The system under test: the `bonds` table, one row per unordered pair. */
type Rows = Map<string, Bond>;

const blockedEitherWay = (ledger: Ledger, a: string, b: string): boolean =>
  ledger.blocks.has(`${a}|${b}`) || ledger.blocks.has(`${b}|${a}`);

const consentOf = (ledger: Ledger, key: string): Set<string> => {
  const existing = ledger.consent.get(key);
  if (existing !== undefined) return existing;
  const fresh = new Set<string>();
  ledger.consent.set(key, fresh);
  return fresh;
};

/** Coverage counters, so the invariants above can't pass vacuously. */
const seen = { active: 0, endedByBlock: 0, pending: 0 };

function checkInvariants(ledger: Ledger, rows: Rows): void {
  const activePerPlayer = new Map<string, number>();
  for (const [key, row] of rows) {
    // P-BOND-a: one row per unordered pair, stored lo < hi.
    expect(pairId(row.playerLo, row.playerHi)).toBe(key);
    expect(row.playerLo < row.playerHi).toBe(true);
    expect(row.requestedBy === row.playerLo || row.requestedBy === row.playerHi).toBe(true);

    if (row.status === "pending") seen.pending += 1;
    if (row.status === "active") {
      seen.active += 1;
      // P-BOND-b: both sides consented.
      const consent = consentOf(ledger, key);
      expect(consent.has(row.playerLo)).toBe(true);
      expect(consent.has(row.playerHi)).toBe(true);
      for (const member of [row.playerLo, row.playerHi]) {
        activePerPlayer.set(member, (activePerPlayer.get(member) ?? 0) + 1);
      }
    }

    if (blockedEitherWay(ledger, row.playerLo, row.playerHi)) {
      // P-BOND-c: a block leaves no active or pending bond.
      expect(row.status).toBe("ended");
      seen.endedByBlock += 1;
    }
  }
  // P-BOND-d.
  for (const count of activePerPlayer.values()) {
    expect(count).toBeLessThanOrEqual(MAX_ACTIVE_BONDS);
  }
}

/** Runs one event against the row for a pair and stores the result. */
function step(
  ledger: Ledger,
  rows: Rows,
  a: string,
  b: string,
  event: BondEvent,
  onOk: (row: Bond | null, consent: Set<string>) => void,
): void {
  const key = pairId(a, b);
  const res = bondReducer(rows.get(key) ?? null, event, {
    now: new Date(ledger.nowMs),
    bondId: `bond-${ledger.nextId}`,
    blockedEitherWay: blockedEitherWay(ledger, a, b),
  });
  if (res.ok) {
    ledger.nextId += 1;
    if (res.state !== null) rows.set(key, res.state);
    onOk(res.state, consentOf(ledger, key));
  }
  checkInvariants(ledger, rows);
}

class RequestCommand implements fc.Command<Ledger, Rows> {
  constructor(
    readonly from: number,
    readonly to: number,
  ) {}
  check(): boolean {
    return player(this.from) !== player(this.to);
  }
  run(ledger: Ledger, rows: Rows): void {
    const from = player(this.from);
    const to = player(this.to);
    step(ledger, rows, from, to, { type: "request", from, to, origin: "handle_request" }, (row, consent) => {
      if (row !== null && row.status === "pending") {
        consent.clear();
        consent.add(from);
      }
    });
  }
  toString(): string {
    return `request(${this.from} → ${this.to})`;
  }
}

class RespondCommand implements fc.Command<Ledger, Rows> {
  constructor(
    readonly a: number,
    readonly b: number,
    readonly accept: boolean,
  ) {}
  check(): boolean {
    return player(this.a) !== player(this.b);
  }
  run(ledger: Ledger, rows: Rows): void {
    const by = player(this.a);
    const other = player(this.b);
    step(ledger, rows, by, other, { type: "respond", by, accept: this.accept }, (row, consent) => {
      if (row === null) return;
      if (row.status === "active") consent.add(by);
      if (row.status === "ended") consent.clear();
    });
  }
  toString(): string {
    return `respond(${this.a}, accept=${this.accept})`;
  }
}

class EndCommand implements fc.Command<Ledger, Rows> {
  constructor(
    readonly a: number,
    readonly b: number,
  ) {}
  check(): boolean {
    return player(this.a) !== player(this.b);
  }
  run(ledger: Ledger, rows: Rows): void {
    const by = player(this.a);
    const other = player(this.b);
    step(ledger, rows, by, other, { type: "end", by }, (row, consent) => {
      if (row !== null && row.status === "ended") consent.clear();
    });
  }
  toString(): string {
    return `end(${this.a}, ${this.b})`;
  }
}

class BlockCommand implements fc.Command<Ledger, Rows> {
  constructor(
    readonly a: number,
    readonly b: number,
  ) {}
  check(): boolean {
    return player(this.a) !== player(this.b);
  }
  run(ledger: Ledger, rows: Rows): void {
    const by = player(this.a);
    const other = player(this.b);
    ledger.blocks.add(`${by}|${other}`);
    step(ledger, rows, by, other, { type: "block", by, other }, (row, consent) => {
      if (row !== null) consent.clear();
    });
  }
  toString(): string {
    return `block(${this.a} → ${this.b})`;
  }
}

class UnblockCommand implements fc.Command<Ledger, Rows> {
  constructor(
    readonly a: number,
    readonly b: number,
  ) {}
  check(): boolean {
    return true;
  }
  run(ledger: Ledger, rows: Rows): void {
    // §8.10: unblock removes the block only; nothing is restored.
    ledger.blocks.delete(`${player(this.a)}|${player(this.b)}`);
    checkInvariants(ledger, rows);
  }
  toString(): string {
    return `unblock(${this.a} → ${this.b})`;
  }
}

class GhostLinkCommand implements fc.Command<Ledger, Rows> {
  constructor(
    readonly sender: number,
    readonly ghost: number,
    readonly senderHasHaunt: boolean,
  ) {}
  check(): boolean {
    return player(this.sender) !== player(this.ghost);
  }
  run(ledger: Ledger, rows: Rows): void {
    const sender = player(this.sender);
    const ghost = player(this.ghost);
    step(
      ledger,
      rows,
      sender,
      ghost,
      { type: "ghost_link_join", sender, ghost, senderHasHaunt: this.senderHasHaunt },
      (row, consent) => {
        if (row === null) return;
        if (row.status === "active") {
          // The sender consented by creating the remembered link, the ghost by joining.
          consent.add(sender);
          consent.add(ghost);
        } else if (row.status === "pending") {
          consent.clear();
          consent.add(ghost);
        }
      },
    );
  }
  toString(): string {
    return `ghostLink(${this.sender} → ${this.ghost}, hasHaunt=${this.senderHasHaunt})`;
  }
}

class AutoAcceptCommand implements fc.Command<Ledger, Rows> {
  constructor(
    readonly claimant: number,
    readonly other: number,
  ) {}
  check(): boolean {
    return player(this.claimant) !== player(this.other);
  }
  run(ledger: Ledger, rows: Rows): void {
    const claimant = player(this.claimant);
    const other = player(this.other);
    step(ledger, rows, claimant, other, { type: "activate_auto_accept", claimant }, (row, consent) => {
      if (row !== null && row.status === "active") consent.add(claimant);
    });
  }
  toString(): string {
    return `autoAccept(${this.claimant})`;
  }
}

class InviteClaimCommand implements fc.Command<Ledger, Rows> {
  constructor(
    readonly creator: number,
    readonly claimer: number,
  ) {}
  check(): boolean {
    return player(this.creator) !== player(this.claimer);
  }
  run(ledger: Ledger, rows: Rows): void {
    const creator = player(this.creator);
    const claimer = player(this.claimer);
    step(ledger, rows, creator, claimer, { type: "invite_claim", creator, claimer }, (row, consent) => {
      if (row !== null && row.status === "active") {
        // The creator consented by making the single-use link, the claimer by claiming it.
        consent.add(creator);
        consent.add(claimer);
      }
    });
  }
  toString(): string {
    return `inviteClaim(${this.creator} → ${this.claimer})`;
  }
}

class ExpireCommand implements fc.Command<Ledger, Rows> {
  constructor(
    readonly a: number,
    readonly b: number,
  ) {}
  check(): boolean {
    return player(this.a) !== player(this.b);
  }
  run(ledger: Ledger, rows: Rows): void {
    const a = player(this.a);
    const b = player(this.b);
    step(ledger, rows, a, b, { type: "expire" }, (row, consent) => {
      if (row !== null && row.status === "ended") consent.clear();
    });
  }
  toString(): string {
    return `expire(${this.a}, ${this.b})`;
  }
}

class TickCommand implements fc.Command<Ledger, Rows> {
  constructor(readonly days: number) {}
  check(): boolean {
    return true;
  }
  run(ledger: Ledger, rows: Rows): void {
    ledger.nowMs += this.days * DAY;
    checkInvariants(ledger, rows);
  }
  toString(): string {
    return `tick(${this.days}d)`;
  }
}

const idx = fc.integer({ min: 0, max: PLAYERS.length - 1 });
const commandsArb = fc.commands<Ledger, Rows>(
  [
    fc.tuple(idx, idx).map(([a, b]) => new RequestCommand(a, b)),
    fc.tuple(idx, idx, fc.boolean()).map(([a, b, accept]) => new RespondCommand(a, b, accept)),
    fc.tuple(idx, idx).map(([a, b]) => new EndCommand(a, b)),
    fc.tuple(idx, idx).map(([a, b]) => new BlockCommand(a, b)),
    fc.tuple(idx, idx).map(([a, b]) => new UnblockCommand(a, b)),
    fc
      .tuple(idx, idx, fc.boolean())
      .map(([a, b, has]) => new GhostLinkCommand(a, b, has)),
    fc.tuple(idx, idx).map(([a, b]) => new AutoAcceptCommand(a, b)),
    fc.tuple(idx, idx).map(([a, b]) => new InviteClaimCommand(a, b)),
    fc.tuple(idx, idx).map(([a, b]) => new ExpireCommand(a, b)),
    fc.integer({ min: 1, max: 40 }).map((d) => new TickCommand(d)),
  ],
  { maxCommands: 40 },
);

describe("P-BOND-a/b/c/d: bond lifecycle (model-based)", () => {
  it("keeps one row per pair, both-sided consent, no bond under a block, and the limits", () => {
    fc.assert(
      fc.property(commandsArb, (commands) => {
        fc.modelRun(
          () => ({
            model: {
              nowMs: T0,
              consent: new Map<string, Set<string>>(),
              blocks: new Set<string>(),
              nextId: 1,
            },
            real: new Map<string, Bond>(),
          }),
          commands,
        );
      }),
    );
  });
});

describe("P-BOND-d: bulk sequences", () => {
  it("never lets a player exceed 150 active bonds or 50 outgoing requests", () => {
    fc.assert(
      fc.property(
        fc.array(fc.boolean(), { minLength: 250, maxLength: 400 }),
        fc.array(fc.boolean(), { minLength: 250, maxLength: 400 }),
        (wantsBond, accepts) => {
          const hub = "00000000-0000-4000-8000-000000000000";
          let active = 0;
          let outgoing = 0;
          const rows: Bond[] = [];

          wantsBond.forEach((wants, i) => {
            if (!wants) return;
            // The route checks the limits before asking the reducer (FR-BOND-009).
            if (checkLimits({ activeBonds: active, outgoingPending: outgoing }) !== null) return;
            const other = `${(10_000 + i).toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`;
            const created = bondReducer(
              null,
              { type: "request", from: hub, to: other, origin: "handle_request" },
              { now: new Date(T0), bondId: `bond-${i}` },
            );
            expect(created.ok).toBe(true);
            if (!created.ok || created.state === null) return;
            outgoing += 1;

            if (accepts[i] === true) {
              if (checkLimits({ activeBonds: active, outgoingPending: 0 }) !== null) return;
              const accepted = bondReducer(
                created.state,
                { type: "respond", by: other, accept: true },
                { now: new Date(T0), bondId: `bond-${i}` },
              );
              expect(accepted.ok).toBe(true);
              if (!accepted.ok || accepted.state === null) return;
              rows.push(accepted.state);
              outgoing -= 1;
              active += 1;
            }

            expect(active).toBeLessThanOrEqual(MAX_ACTIVE_BONDS);
            expect(outgoing).toBeLessThanOrEqual(MAX_OUTGOING_PENDING);
          });

          expect(rows.filter((r) => r.status === "active").length).toBe(active);
          expect(active).toBeLessThanOrEqual(MAX_ACTIVE_BONDS);
        },
      ),
    );
  });
});

describe("the model-based run is not vacuous", () => {
  it("visited pending, active and blocked-then-ended rows", () => {
    expect(seen.pending).toBeGreaterThan(0);
    expect(seen.active).toBeGreaterThan(0);
    expect(seen.endedByBlock).toBeGreaterThan(0);
  });
});
