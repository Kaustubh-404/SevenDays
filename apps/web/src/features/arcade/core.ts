"use client";
// The board ↔ room contract. Every board renders from an `ArcadeView` (the viewer projection) and acts through a
// `GameAdapter`, so the SAME board runs against a server room (useServerRoom) or a local Kavya game (useBotRoom).
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { CostumeId, Move, RoomKind, RoomMode, RoomStatus } from "@sd/contracts";
import { GAME_NAMES } from "@sd/contracts";
import type { DeckChoice, Envelope, Seat, SealPhase } from "@sd/games";

export type SeatInfo = {
  seat: Seat;
  handle: string | null;
  displayName: string | null;
  costumeId: CostumeId | null;
  isYou: boolean;
  joined: boolean;
  /** Kavya (DEMO GHOST · bot). */
  bot: boolean;
};

/** The viewer projection, normalised for both sources. */
export type ArcadeView = {
  /** API room id (server) or the local seed (bot). Also the AAD room id for envelopes. */
  roomId: string;
  /** Room seed (= room id on the server): Remember When prompts and chips derive from it. */
  seed: string;
  kind: RoomKind;
  mode: RoomMode;
  status: RoomStatus;
  version: number;
  e2e: boolean;
  yourSeat: Seat;
  seats: [SeatInfo, SeatInfo];
  phase: string;
  round: number;
  turnSeat: Seat | null;
  public: Record<string, unknown>;
  yours: Record<string, unknown>;
  theirs: Record<string, unknown> | null;
  winnerSeat: Seat | null;
  expiresAt: string;
  lastMoveAt: string | null;
  canClaimForfeit: boolean;
  canNudge: boolean;
  bonded: boolean;
};

export type MoveResult =
  { ok: true } | { ok: false; code: string; message: string; silent?: boolean };

export type RealtimeLink = {
  live: boolean;
  partnerOnline: boolean;
  broadcast(event: string, payload: Record<string, unknown>): void;
  onMessage(h: (event: string, payload: Record<string, unknown>) => void): () => void;
};

export interface GameAdapter {
  source: "server" | "bot";
  view: ArcadeView;
  /** The viewer's deck locale (prompt chips, flavour lines). */
  locale: DeckChoice;
  /** Room key (E2E games). */
  key: CryptoKey | null;
  /** Send a plaintext move (quick games, next_round, finish, result). */
  send(move: Move): Promise<MoveResult>;
  /** Encrypt a validated payload for (round, phase, your seat) and send `{type:"seal"}`. */
  seal(phase: SealPhase, round: number, payload: unknown): Promise<MoveResult>;
  /** Decrypt an envelope sealed by `seat` for (round, phase) and validate it. */
  open<T>(
    env: Envelope,
    phase: SealPhase,
    round: number,
    seat: Seat,
    schema: { parse(x: unknown): T },
  ): Promise<T>;
  /** Link the opponent can use to come back (nudges, share lines). */
  link: string | null;
  /** Kavya's latest line (bot games). */
  botLine: string | null;
  /** Live channel (Tracking). */
  realtime: RealtimeLink | null;
}

export const gameName = (k: RoomKind): string => GAME_NAMES[k];
export const other = (s: Seat): Seat => (s === 0 ? 1 : 0);

export function opponentOf(v: ArcadeView): SeatInfo {
  return v.seats[other(v.yourSeat)];
}
export function meOf(v: ArcadeView): SeatInfo {
  return v.seats[v.yourSeat];
}
/** Display name for a seat in copy ("@meera" / "Kavya"). */
export function seatName(o: SeatInfo): string {
  if (o.bot) return "Kavya";
  return o.handle ? `@${o.handle}` : "your friend";
}
/** Display name for the opponent in copy ("@meera" / "Kavya"). */
export function themName(v: ArcadeView): string {
  return seatName(opponentOf(v));
}

// ---------- locale (§9.2: India → in, US → us, else mixed) ----------

const US_PREFIXES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Phoenix",
  "America/Anchorage",
  "America/Adak",
  "America/Detroit",
  "America/Indiana",
  "America/Kentucky",
  "America/Boise",
  "America/Juneau",
  "America/Sitka",
  "America/Nome",
  "America/Yakutat",
  "America/Metlakatla",
  "America/Menominee",
  "America/North_Dakota",
  "Pacific/Honolulu",
  "US/",
];

export function deckLocaleFor(tz: string | undefined): DeckChoice {
  if (!tz) return "mixed";
  if (tz === "Asia/Kolkata" || tz === "Asia/Calcutta") return "in";
  if (US_PREFIXES.some((p) => tz === p || tz.startsWith(p.endsWith("/") ? p : `${p}/`) || tz === p))
    return "us";
  return "mixed";
}
export function viewerLocale(): DeckChoice {
  try {
    return deckLocaleFor(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return "mixed";
  }
}
/** `deck` on POST /api/rooms. */
export const apiDeck = (d: DeckChoice): "india" | "us" | "mixed" =>
  d === "in" ? "india" : d === "us" ? "us" : "mixed";

// ---------- clock without impure render calls ----------

let nowValue = typeof window === "undefined" ? 0 : Date.now();
const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setInterval> | null = null;
function subscribeClock(l: () => void) {
  clockListeners.add(l);
  if (!clockTimer) {
    nowValue = Date.now();
    clockTimer = setInterval(() => {
      nowValue = Date.now();
      clockListeners.forEach((x) => x());
    }, 30_000);
  }
  return () => {
    clockListeners.delete(l);
    if (clockListeners.size === 0 && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}
/** Wall-clock milliseconds, refreshed every 30 s (expiry labels). */
export function useNow(): number {
  return useSyncExternalStore(
    subscribeClock,
    () => nowValue,
    () => 0,
  );
}
export function daysLeft(expiresAt: string, now: number): number {
  if (!now) return 7;
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 86_400_000));
}

// ---------- 409 replay: is the intent still legal on the fresh projection? ----------

type Sealed = Record<string, [boolean, boolean]>;
export function stillLegal(v: ArcadeView, move: Move): boolean {
  if (v.status !== "active") return false;
  const pub = v.public;
  const me = v.yourSeat;
  switch (move.type) {
    case "drop":
      return (
        v.turnSeat === me &&
        ((pub.legalColumns as number[] | undefined) ?? []).includes(move.column)
      );
    case "choose":
      return pub.round === move.round && v.yours.choice === null;
    case "seal": {
      const sealed = pub.sealed as Sealed | undefined;
      if (!sealed || v.round !== move.round) return false;
      if (v.kind === "since_we_last_spoke")
        return pub.phase === move.phase && !sealed[move.phase]?.[me];
      if (move.phase === "answer") return v.phase === "answer" && !sealed.answer?.[me];
      if (move.phase === "mark")
        return (v.phase === "reveal" || v.phase === "mark") && !sealed.mark?.[me];
      if (move.phase === "deeper") return v.phase === "deeper" && !sealed.deeper?.[me];
      return false;
    }
    case "next_round":
      return v.phase === "reveal" && !(pub.ready as [boolean, boolean] | undefined)?.[me];
    case "finish":
      return pub.finished !== true;
    case "result": {
      const rep = (pub.reported as Array<{ round: number } | null> | undefined)?.[me];
      return rep?.round !== v.round;
    }
    case "claim_forfeit":
      return v.canClaimForfeit;
  }
}

// ---------- decrypt with a small cache ----------

const openCache = new Map<string, unknown>();

/** Decrypt an envelope once (cached by ciphertext + slot). Returns null while pending; `failed` on a bad key. */
export function useOpened<T>(
  adapter: GameAdapter,
  env: Envelope | null | undefined,
  phase: SealPhase,
  round: number,
  seat: Seat,
  schema: { parse(x: unknown): T },
): { value: T | null; failed: boolean } {
  const cacheKey = env ? `${adapter.view.roomId}|${env.ct}|${phase}|${round}|${seat}` : null;
  const [state, setState] = useState<{ k: string | null; value: T | null; failed: boolean }>({
    k: null,
    value: null,
    failed: false,
  });
  useEffect(() => {
    if (!env || !cacheKey || openCache.has(cacheKey)) return;
    let live = true;
    adapter.open(env, phase, round, seat, schema).then(
      (value) => {
        openCache.set(cacheKey, value);
        if (live) setState({ k: cacheKey, value, failed: false });
      },
      () => {
        if (live) setState({ k: cacheKey, value: null, failed: true });
      },
    );
    return () => {
      live = false;
    };
    // adapter.open is stable per room; schema is a module constant
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);
  if (!cacheKey) return { value: null, failed: false };
  if (openCache.has(cacheKey)) return { value: openCache.get(cacheKey) as T, failed: false };
  return state.k === cacheKey
    ? { value: state.value, failed: state.failed }
    : { value: null, failed: false };
}

// ---------- copy helpers ----------

/** "I learned to surf" → "learned to surf" so "WAIT. You {statement}??" reads naturally. */
export function secondPerson(statement: string): string {
  let s = statement.trim().replace(/[.!?]+$/, "");
  const rules: Array<[RegExp, string]> = [
    [/^i am /i, "are "],
    [/^i'm /i, "are "],
    [/^i’m /i, "are "],
    [/^i've /i, "have "],
    [/^i’ve /i, "have "],
    [/^i was /i, "were "],
    [/^i /i, ""],
  ];
  for (const [re, rep] of rules) {
    if (re.test(s)) {
      s = s.replace(re, rep);
      break;
    }
  }
  if (s.length > 1 && s[0] && s[0] !== s[0].toLowerCase() && s[1] === s[1]?.toLowerCase()) {
    s = s[0].toLowerCase() + s.slice(1);
  }
  // "ran my first marathon" → "ran your first marathon"
  const swaps: Record<string, string> = {
    my: "your",
    me: "you",
    mine: "yours",
    myself: "yourself",
    i: "you",
    "i'm": "you're",
    "i’m": "you’re",
  };
  return s.replace(
    /\b(my|me|mine|myself|i|i'm|i’m)(?=\s|$|[,.!?;:])/gi,
    (w) => swaps[w.toLowerCase()] ?? w,
  );
}

/** Is the keyboard event typing into a text field (so game shortcuts must not fire)? */
export function isTyping(e: KeyboardEvent | ReactKeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (t as HTMLInputElement).type;
    return !["radio", "checkbox", "button", "range", "submit"].includes(type);
  }
  return t.isContentEditable;
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

// ---------- whose move ----------

type Flags = [boolean, boolean];
/** Does the viewer owe a move right now? */
export function yourMove(v: ArcadeView): boolean {
  if (v.status !== "active") return false;
  const me = v.yourSeat;
  const pub = v.public;
  switch (v.kind) {
    case "coffin_drop":
      return v.turnSeat === me;
    case "trick_or_treat":
      return !(pub.sealed as Flags | undefined)?.[me];
    case "since_we_last_spoke": {
      const s = pub.sealed as { write: Flags; guess: Flags } | undefined;
      if (v.phase === "write") return !s?.write[me];
      if (v.phase === "guess") return !s?.guess[me];
      return pub.finished !== true && !(pub.ready as Flags | undefined)?.[me];
    }
    case "remember_when": {
      const s = pub.sealed as { answer: Flags; mark: Flags; deeper: Flags } | undefined;
      if (v.phase === "answer") return !s?.answer[me];
      if (v.phase === "reveal" || v.phase === "mark") return !s?.mark[me];
      if (v.phase === "deeper") return !s?.deeper[me];
      return false;
    }
    case "tracking":
      return true;
  }
}
/** Does the opponent owe a move right now? */
export function theirMove(v: ArcadeView): boolean {
  if (v.status !== "active") return false;
  return yourMove({ ...v, yourSeat: other(v.yourSeat) });
}
