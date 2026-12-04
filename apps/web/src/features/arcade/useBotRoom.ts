"use client";
// Local bot adapter (FR-ENGINE-010, P-ENGINE-f): a two-seat room run entirely in this tab by the SAME reducers the
// server uses (createRoom + reduceRoom). Seat 0 is you; seat 1 is Kavya (DEMO GHOST · bot), driven by createBotSeat
// with its "thinking" delay. Nothing is sent anywhere except one whitelisted `bot_game` analytics event per game.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CostumeId, Lang, Move, RoomKind } from "@sd/contracts";
import { ERROR_MESSAGE, GAME_KIND_CODE } from "@sd/contracts";
import {
  KAVYA,
  createBotSeat,
  createRng,
  createRoom,
  decryptAs,
  deckItem,
  encryptPayload,
  generateRoomKey,
  importRoomKey,
  kavyaReaction,
  planToMoveAsync,
  project,
  promptIdsFor,
  reduceRoom,
  rememberWhen,
  textFor,
  DeeperPayload,
  GuessPayload,
  MarkPayload,
  WritePayload,
  type BotPlan,
  type BotSeat,
  type BotView,
  type DeckChoice,
  type Envelope,
  type RoomState,
  type Rng,
  type Seat,
  type SealPhase,
} from "@sd/games";
import { reportClientEvent } from "@/lib/analytics";
import type { ArcadeView, GameAdapter, MoveResult, SeatInfo } from "./core";

type LocalGame = {
  seed: string;
  key: CryptoKey;
  state: RoomState;
  bot: BotSeat;
  rng: Rng;
  deck: DeckChoice;
  no: number;
};

const BOT_SEAT: Seat = 1;
const HUMAN: Seat = 0;

function botView(g: LocalGame, me: SeatInfo): ArcadeView {
  const v = project(g.state, HUMAN);
  const kavya: SeatInfo = {
    seat: BOT_SEAT,
    handle: KAVYA.name,
    displayName: `${KAVYA.name} (${KAVYA.label})`,
    costumeId: KAVYA.costumeId as CostumeId,
    isYou: false,
    joined: true,
    bot: true,
  };
  return {
    roomId: g.seed,
    seed: g.seed,
    kind: v.kind,
    mode: v.mode,
    status: v.status,
    version: v.version,
    e2e: v.e2e,
    yourSeat: HUMAN,
    seats: [me, kavya],
    phase: v.phase,
    round: v.round,
    turnSeat: v.turnSeat,
    public: v.public,
    yours: v.yours,
    theirs: v.theirs,
    winnerSeat: v.winnerSeat,
    expiresAt: v.expiresAt,
    lastMoveAt: v.lastMoveAt,
    canClaimForfeit: false,
    canNudge: false,
    bonded: false,
  };
}

async function open<T>(
  g: LocalGame,
  env: Envelope | null,
  phase: SealPhase,
  round: number,
  seat: Seat,
  schema: { parse(x: unknown): T },
) {
  if (!env) return null;
  try {
    return await decryptAs(g.key, env, { roomId: g.seed, round, phase, seat }, schema);
  } catch {
    return null;
  }
}

/** What Kavya's seat can legitimately know: only what seat 1 could decrypt or compute. */
async function buildBotView(g: LocalGame): Promise<BotView> {
  const s = g.state;
  if (s.kind === "since_we_last_spoke" && s.game.phase === "guess") {
    return {
      theirWrite: await open(
        g,
        s.game.envelopes.write[HUMAN],
        "write",
        s.game.round,
        HUMAN,
        WritePayload,
      ),
    };
  }
  if (
    s.kind === "remember_when" &&
    s.game.phase === "answer" &&
    s.game.promptIds === null &&
    s.game.round === 4
  ) {
    const a = await open(g, s.game.envelopes.deeper[HUMAN], "deeper", 3, HUMAN, DeeperPayload);
    const b = await open(
      g,
      s.game.envelopes.deeper[BOT_SEAT],
      "deeper",
      3,
      BOT_SEAT,
      DeeperPayload,
    );
    return { promptIds: promptIdsFor(g.seed, 4, rememberWhen.deeperYes(a, b), s.game.deck) };
  }
  return {};
}

export type BotRoomOpts = {
  kind: RoomKind;
  lang: Lang;
  locale: DeckChoice;
  me: { handle: string | null; costumeId: CostumeId | null };
};

export function useBotRoom(opts: BotRoomOpts) {
  const { kind, lang, locale } = opts;
  const [game, setGame] = useState<LocalGame | null>(null);
  const [gameNo, setGameNo] = useState(1);
  const [botLine, setBotLine] = useState<string | null>(null);
  const gameRef = useRef<LocalGame | null>(null);
  const planned = useRef<{ seed: string; version: number; plan: BotPlan | null } | null>(null);
  const botPlain = useRef(new Map<string, unknown>());
  const reported = useRef(0);

  const lineText = useCallback(
    (id: string | undefined | null) => {
      const item = id ? deckItem(id) : undefined;
      return item ? textFor(item, lang) : null;
    },
    [lang],
  );

  // create a fresh local room per game number
  useEffect(() => {
    let live = true;
    void (async () => {
      const raw = generateRoomKey();
      const key = await importRoomKey(raw);
      const seed = `kavya-${crypto.randomUUID()}`;
      const rng = createRng(seed);
      const state = createRoom(kind, {
        now: new Date(),
        seed,
        bothSeated: true,
        deck: locale,
        firstSeat: gameNo % 2 === 1 ? HUMAN : BOT_SEAT,
        practice: true,
      }) as RoomState;
      const g: LocalGame = {
        seed,
        key,
        state,
        rng,
        deck: locale,
        no: gameNo,
        bot: createBotSeat(kind, { seat: BOT_SEAT, rng, deck: locale, lang }),
      };
      if (!live) return;
      gameRef.current = g;
      planned.current = null;
      botPlain.current.clear();
      setGame(g);
      setBotLine(null);
      if (reported.current !== gameNo) {
        reported.current = gameNo;
        reportClientEvent("bot_game", { game_kind: GAME_KIND_CODE[kind] });
      }
    })();
    return () => {
      live = false;
    };
    // lang only changes Kavya's text, not the game
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, gameNo, locale]);

  const commit = useCallback(
    async (prev: LocalGame, next: RoomState, by: Seat, plan?: BotPlan) => {
      const g: LocalGame = { ...prev, state: next };
      gameRef.current = g;
      setGame(g);
      // Kavya's lines: her own plan line first, then a reaction to what just got revealed
      const fromPlan = lineText(plan?.lineId);
      if (fromPlan) {
        setBotLine(fromPlan);
        return;
      }
      const ps = prev.state;
      if (ps.kind === "trick_or_treat" && next.kind === "trick_or_treat") {
        const before = ps.game.trustLog.length;
        if (next.game.trustLog.length > before) {
          const c = next.game.choices[before];
          const tag =
            c?.[HUMAN] === "trick" ? "tricked" : c?.[BOT_SEAT] === "treat" ? "treat" : null;
          const item = tag ? kavyaReaction(g.rng, kind, g.deck, tag) : null;
          setBotLine(item ? textFor(item, lang) : null);
        }
      } else if (ps.kind === "since_we_last_spoke" && next.kind === "since_we_last_spoke") {
        if (ps.game.phase !== "reveal" && next.game.phase === "reveal") {
          const w = await open(
            g,
            next.game.envelopes.write[HUMAN],
            "write",
            next.game.round,
            HUMAN,
            WritePayload,
          );
          const myGuess = botPlain.current.get(`${next.game.round}|guess`) as
            GuessPayload | undefined;
          const tag = w && myGuess ? (myGuess.guess === w.fib ? "caught" : "fooled") : "truth";
          const item = kavyaReaction(g.rng, kind, g.deck, tag);
          setBotLine(item ? textFor(item, lang) : null);
        }
      } else if (ps.kind === "remember_when" && next.kind === "remember_when") {
        if (next.game.history.length > ps.game.history.length) {
          const marks = botPlain.current.get(`${ps.game.round}|mark`) as MarkPayload | undefined;
          const tag = !marks
            ? "close"
            : marks.marks.includes("never")
              ? "never"
              : marks.marks.every((m) => m === "same")
                ? "same"
                : "close";
          const item = kavyaReaction(g.rng, kind, g.deck, tag);
          setBotLine(item ? textFor(item, lang) : null);
        }
      }
      void by;
    },
    [kind, lang, lineText],
  );

  // Kavya's turn: plan once per state version, think, then feed the same reducer
  const version = game?.state.version ?? -1;
  const seed = game?.seed ?? null;
  const status = game?.state.status ?? null;
  useEffect(() => {
    const g = gameRef.current;
    if (!g || status !== "active") return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      let entry = planned.current;
      if (!entry || entry.version !== g.state.version || entry.seed !== g.seed) {
        const view = await buildBotView(g);
        if (cancelled) return;
        entry = { seed: g.seed, version: g.state.version, plan: g.bot.plan(g.state, view) };
        planned.current = entry;
      }
      const plan = entry.plan;
      if (!plan || cancelled) return;
      timer = setTimeout(() => {
        void (async () => {
          if (plan.kind === "seal")
            botPlain.current.set(`${plan.round}|${plan.phase}`, plan.payload);
          const move = await planToMoveAsync(plan, BOT_SEAT, (payload, aad) =>
            encryptPayload(g.key, payload, { ...aad, roomId: g.seed }),
          );
          const cur = gameRef.current;
          if (cancelled || !cur || cur.seed !== g.seed || cur.state.version !== g.state.version)
            return;
          const r = reduceRoom(
            cur.state,
            { type: "move", seat: BOT_SEAT, move },
            { now: new Date(), seed: cur.seed },
          );
          if (r.ok) await commit(cur, r.state, BOT_SEAT, plan);
          else planned.current = null;
        })();
      }, plan.delayMs);
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [version, seed, status, commit]);

  const send = useCallback(
    async (move: Move): Promise<MoveResult> => {
      const g = gameRef.current;
      if (!g) return { ok: false, code: "network", message: "" };
      const r = reduceRoom(
        g.state,
        { type: "move", seat: HUMAN, move },
        { now: new Date(), seed: g.seed },
      );
      if (!r.ok) return { ok: false, code: r.code, message: ERROR_MESSAGE[r.code] };
      await commit(g, r.state, HUMAN);
      return { ok: true };
    },
    [commit],
  );

  const seal = useCallback(
    async (phase: SealPhase, round: number, payload: unknown): Promise<MoveResult> => {
      const g = gameRef.current;
      if (!g) return { ok: false, code: "network", message: "" };
      const env = await encryptPayload(g.key, payload, {
        roomId: g.seed,
        round,
        phase,
        seat: HUMAN,
      });
      return send({ type: "seal", phase, round, env });
    },
    [send],
  );

  const openEnv = useCallback(
    async <T>(
      env: Envelope,
      phase: SealPhase,
      round: number,
      seat: Seat,
      schema: { parse(x: unknown): T },
    ): Promise<T> => {
      const g = gameRef.current;
      if (!g) throw new Error("no game");
      return decryptAs(g.key, env, { roomId: g.seed, round, phase, seat }, schema);
    },
    [],
  );

  const me = useMemo<SeatInfo>(
    () => ({
      seat: HUMAN,
      handle: opts.me.handle,
      displayName: null,
      costumeId: opts.me.costumeId,
      isYou: true,
      joined: true,
      bot: false,
    }),
    [opts.me.handle, opts.me.costumeId],
  );

  const adapter = useMemo<GameAdapter | null>(() => {
    if (!game) return null;
    return {
      source: "bot",
      view: botView(game, me),
      locale: game.deck,
      key: game.key,
      send,
      seal,
      open: openEnv,
      link: null,
      botLine,
      realtime: null,
    };
  }, [game, me, send, seal, openEnv, botLine]);

  const restart = useCallback(() => setGameNo((n) => n + 1), []);
  return { adapter, restart, gameNo };
}
