"use client";
// Coffin Drop (§9.4, §17.2.15, FR-G-COFFIN-*; brief §5 H6): a 7×6 rack. Tap a column (or keys 1–7 / ←→ then Enter)
// to drop. Pieces are told apart by finish and emboss, never colour alone: light wood with a flame emboss for you,
// dark wood with a ghost emboss for them. Until the rendered pieces (Kenney Graveyard) land, the finish is a flat
// kraft / dark tone and the emboss is the sprite glyph — a game token, not a drawn coffin.
//
// Each drop falls 350 ms on a `linear()` gravity curve and settles with one 80 ms bounce; the knock and haptic 8 fire
// at impact (H6_DROP; Calm: a 120 ms fade). A win plays H6 (lib/fx/timelines/h6.ts): the other pieces dim to 35%,
// the four winners open one by one releasing a small rising light, a thread of light joins them, the "FOUR IN A ROW!"
// board drops in on kraft, then the bond candle in the header grows. The loser reads "So close. Rematch?".
// Every move is announced ("Your coffin landed in column 3, row 2").
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { coffinKeyToColumn } from "@sd/games";
import { toast } from "@/components/shared";
import { Icon } from "@/components/shared/Icon";
import { sound } from "@/lib/sound";
import { isCalm } from "@/lib/fx/timeline";
import { useTimeline } from "@/lib/fx/useTimeline";
import {
  DROP_CALM_MS,
  DROP_FALL_MS,
  DROP_SETTLE_MS,
  H6,
  H6_DROP,
  WIN_DIM_OPACITY,
  WIN_LIGHT_RISE_PX,
  gravityEasing,
} from "@/lib/fx/timelines/h6";
import { useFeatureT, useT } from "@/lib/i18n";
import { cx, isTyping, seatName, themName, type GameAdapter } from "../core";
import { langAttr, pickLine } from "../lines";
import { growCandle } from "../room-fx";
import { ARCADE_STRINGS } from "../strings";
import { KeyHint, WhatsAppLink } from "./fx";

type Cell = 0 | 1 | null;
type CoffinPublic = {
  board: Cell[][];
  turnSeat: 0 | 1;
  moves: number;
  winner: 0 | 1 | null;
  draw: boolean;
  winningLine: [number, number][] | null;
  lastDrop: { row: number; col: number; seat: 0 | 1 } | null;
  legalColumns: number[];
};

const ROWS = 6;
const COLS = 7;
const GRAVITY = gravityEasing(12);

/** A rack piece: finish + emboss carry who it belongs to (never colour alone). */
export function Piece({ mine, className }: { mine: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-piece={mine ? "you" : "them"}
      className={cx(
        "flex size-full items-center justify-center rounded-[3px]",
        mine ? "bg-kraft text-ink" : "bg-ink-soft text-bone",
        className,
      )}
      style={{
        boxShadow: mine
          ? "inset 0 1px 0 rgb(255 240 210 / 0.45), inset 0 -2px 0 rgb(0 0 0 / 0.25), 0 2px 3px rgb(0 0 0 / 0.55)"
          : "inset 0 1px 0 rgb(255 240 210 / 0.18), inset 0 -2px 0 rgb(0 0 0 / 0.35), 0 2px 3px rgb(0 0 0 / 0.55)",
      }}
    >
      <Icon
        name={mine ? "matches" : "ghost"}
        className="size-[62%]"
        style={{
          filter: mine
            ? "drop-shadow(0 1px 0 rgb(255 240 210 / 0.5))"
            : "drop-shadow(0 -1px 0 rgb(0 0 0 / 0.6))",
        }}
      />
    </span>
  );
}

type WinFx = { dim: boolean; lids: number; thread: boolean; board: boolean };
const WIN_DONE: WinFx = { dim: true, lids: 4, thread: true, board: true };
const WIN_NONE: WinFx = { dim: false, lids: 0, thread: false, board: false };

export function CoffinDropBoard({ adapter }: { adapter: GameAdapter }) {
  const { t, lang } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const view = adapter.view;
  const pub = view.public as unknown as CoffinPublic;
  const me = view.yourSeat;
  const myTurn = view.status === "active" && view.turnSeat === me;
  const over = view.status !== "active" && view.status !== "waiting";
  const [selected, setSelected] = useState(3);
  const [busy, setBusy] = useState(false);
  const [fullMsg, setFullMsg] = useState<string | null>(null);
  const colRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pieceRefs = useRef(new Map<string, HTMLSpanElement>());
  const line = pub.winningLine ?? [];
  const winOrder = new Map(line.map(([r, c], i) => [`${r}:${c}`, i]));
  const moves = pub.moves ?? 0;
  const last = pub.lastDrop;

  // ---- each drop: the fall (layout effect, so the piece never paints at rest first), then the timeline's knock,
  // haptic and settle ----
  const dropTl = useTimeline(H6_DROP, {
    settle: () => {
      const el = last ? pieceRefs.current.get(`${last.row}:${last.col}`) : undefined;
      el?.animate(
        [
          { transform: "translateY(0)" },
          { transform: "translateY(-7%)" },
          { transform: "translateY(0)" },
        ],
        { duration: DROP_SETTLE_MS, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
      );
    },
  });
  const seenMoves = useRef(moves);
  useLayoutEffect(() => {
    if (moves === seenMoves.current) return;
    seenMoves.current = moves;
    const el = last ? pieceRefs.current.get(`${last.row}:${last.col}`) : undefined;
    if (el && typeof el.animate === "function" && last) {
      if (isCalm())
        el.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: DROP_CALM_MS,
          easing: "ease-out",
        });
      else
        el.animate(
          [
            { transform: `translateY(-${(ROWS - last.row) * 112}%)` },
            { transform: "translateY(0)" },
          ],
          { duration: DROP_FALL_MS, easing: GRAVITY },
        );
    }
    void dropTl.play();
    // play/last are read at the moment the move lands
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves]);

  // ---- H6 on a win; a room that loads already won shows the end state ----
  const hasLine = line.length > 0;
  const [win, setWin] = useState<WinFx>(hasLine ? WIN_DONE : WIN_NONE);
  const winTl = useTimeline(H6, {
    dim: () => setWin((w) => ({ ...w, dim: true })),
    "lid-0": () => setWin((w) => ({ ...w, lids: Math.max(w.lids, 1) })),
    "lid-1": () => setWin((w) => ({ ...w, lids: Math.max(w.lids, 2) })),
    "lid-2": () => setWin((w) => ({ ...w, lids: Math.max(w.lids, 3) })),
    "lid-3": () => setWin((w) => ({ ...w, lids: 4 })),
    thread: () => setWin((w) => ({ ...w, thread: true })),
    board: () => setWin((w) => ({ ...w, board: true })),
    candle: () => growCandle(view.roomId),
  });
  const hadLine = useRef(hasLine);
  useEffect(() => {
    if (!hasLine || hadLine.current) return;
    hadLine.current = true;
    const calm = isCalm();
    // let the winning piece land first
    const id = window.setTimeout(
      () => {
        if (calm) setWin(WIN_DONE);
        void winTl.play();
      },
      calm ? DROP_CALM_MS : DROP_FALL_MS + DROP_SETTLE_MS,
    );
    return () => window.clearTimeout(id);
    // winTl.play is stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLine]);

  const drop = useCallback(
    async (col: number) => {
      if (busy || !myTurn) return;
      void sound.unlock();
      setBusy(true);
      setFullMsg(null);
      const r = await adapter.send({ type: "drop", column: col });
      setBusy(false);
      if (r.ok || r.silent) return;
      if (r.code === "column_full") {
        const el = colRefs.current[col];
        if (el && !isCalm() && typeof el.animate === "function")
          el.animate(
            [0, -6, 6, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
            { duration: 300, easing: "ease-out" },
          );
        setFullMsg(
          pickLine(
            "coffin_drop",
            "full",
            adapter.locale,
            `${view.roomId}|full|${col}|${moves}`,
            lang,
          ) ?? r.message,
        );
      } else if (r.code !== "not_your_turn") {
        toast.error(r.message || ft("errorGeneric"));
      }
    },
    [busy, myTurn, adapter, view.roomId, moves, lang, ft],
  );

  // The key handler reads the column from a ref: "1" then Enter can arrive before React re-renders, and a stale
  // `selected` would drop into the previous column.
  // Same for `drop`: the keydown listener is registered once and always calls the latest drop (a key pressed in the
  // frame between "it's your turn" rendering and a re-subscribed effect would otherwise hit a stale closure).
  const selectedRef = useRef(selected);
  const dropRef = useRef(drop);
  useLayoutEffect(() => {
    selectedRef.current = selected;
    dropRef.current = drop;
  });
  const focusCol = (c: number) => {
    selectedRef.current = c;
    setSelected(c);
    colRefs.current[c]?.focus();
  };

  // keys 1–7 / ←→ select a column, Enter drops (FR-G-COFFIN-004), anywhere on the page outside text fields
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;
      if (document.activeElement?.closest("[role=dialog]")) return;
      const n = coffinKeyToColumn(e.key);
      if (n !== null) {
        e.preventDefault();
        focusCol(n);
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        focusCol((selectedRef.current + (e.key === "ArrowLeft" ? COLS - 1 : 1)) % COLS);
        return;
      }
      if (e.key === "Enter" && document.activeElement?.closest("[data-coffin-board]")) {
        e.preventDefault();
        void dropRef.current(selectedRef.current);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const announce = last
    ? last.seat === me
      ? ft("yourLanded", { c: last.col + 1, r: last.row + 1 })
      : ft("theirLanded", { handle: themName(view), c: last.col + 1, r: last.row + 1 })
    : "";

  // flavour (coffin deck)
  const loc = adapter.locale;
  const salt = `${view.roomId}|${moves}`;
  let headline: string | null = null;
  let flavour: string | null = null;
  const iWon = over && view.winnerSeat === me;
  const iLost = over && view.winnerSeat !== null && view.winnerSeat !== me;
  if (over) {
    if (iWon) {
      headline = t("CP-GAME-05");
      if (!pub.winningLine) flavour = pickLine("coffin_drop", "forfeit", loc, salt, lang);
    } else if (view.winnerSeat !== null) {
      const name = seatName(view.seats[view.winnerSeat]);
      headline = t("CP-GAME-coffin_win", { name });
      flavour = pickLine("coffin_drop", "win", loc, salt, lang, { name });
    } else if (pub.draw) {
      headline = t("CP-GAME-coffin_draw");
      flavour = pickLine("coffin_drop", "draw", loc, salt, lang);
    } else headline = ft("gameOver");
  } else if (last && last.seat !== me && moves % 3 === 0 && view.status === "active") {
    flavour = pickLine("coffin_drop", "taunt", loc, salt, lang);
  }
  const bragText =
    over && iWon && adapter.link
      ? (
          pickLine("coffin_drop", "share", loc, view.roomId, lang, {
            name: themName(view),
            link: "",
          }) ?? ""
        ).trim()
      : null;

  // the thread of light: through the four winners' centres, lifted with their lights
  const pts = [...line]
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
    .map(([r, c]) => `${((c + 0.5) / COLS) * 700},${((ROWS - 1 - r + 0.5) / ROWS) * 600}`);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-col gap-1.5 text-sm text-bone">
          <p className="flex items-center gap-2">
            <span className="block size-6 shrink-0">
              <Piece mine />
            </span>
            {ft("yourPieces", { piece: ft("lanterns") })}
          </p>
          <p className="flex items-center gap-2 text-bone-dim">
            <span className="block size-6 shrink-0">
              <Piece mine={false} />
            </span>
            {ft("theirPieces", { handle: themName(view), piece: ft("ghosts") })}
          </p>
        </div>
        <KeyHint>{ft("coffinKeys")}</KeyHint>
      </div>

      {headline ? (
        <div role="status" className="flex flex-col items-center gap-2 text-center">
          {hasLine ? (
            <p
              aria-hidden={!win.board || undefined}
              className="paper-kraft on-paper whitespace-nowrap px-4 py-2 font-sign text-[min(40px,9.5vw)] leading-[1.1] text-ink transition-[transform,opacity] duration-[400ms] ease-[cubic-bezier(0.23,1,0.32,1)] calm:duration-[120ms]"
              style={{
                opacity: win.board ? 1 : 0,
                transform: win.board ? "rotate(-1.5deg)" : "translateY(-28px) rotate(-1.5deg)",
              }}
            >
              {ft("fourInARow")}
            </p>
          ) : null}
          <p className={cx("text-2xl font-bold", iWon ? "text-lantern" : "text-bone")}>
            {headline}
          </p>
          {flavour ? (
            <p className="text-base text-bone" {...langAttr(lang)}>
              {flavour}
            </p>
          ) : null}
          {iLost ? <p className="font-hand text-hand text-lantern">{ft("soClose")}</p> : null}
        </div>
      ) : flavour || adapter.botLine ? (
        <p className="min-h-6 text-center text-base text-bone-dim" {...langAttr(lang)}>
          {adapter.botLine ?? flavour}
        </p>
      ) : null}

      <div className="paper-kraft mx-auto w-full max-w-[464px] p-2 sm:p-3">
        <div
          role="group"
          aria-label={ft("boardLabel")}
          aria-describedby="coffin-keys"
          data-coffin-board=""
          className="relative grid grid-cols-7 overflow-hidden rounded-[2px] bg-warm-void"
        >
          {Array.from({ length: COLS }, (_, c) => {
            const free = pub.board.reduce((n, row) => n + (row[c] === null ? 1 : 0), 0);
            const isSel = selected === c;
            return (
              <button
                key={c}
                ref={(el) => {
                  colRefs.current[c] = el;
                }}
                type="button"
                tabIndex={isSel ? 0 : -1}
                aria-label={
                  free === 0 ? ft("columnFull", { n: c + 1 }) : ft("columnFree", { n: c + 1, free })
                }
                aria-disabled={!myTurn || busy}
                onFocus={() => setSelected(c)}
                onClick={() => {
                  setSelected(c);
                  void drop(c);
                }}
                className={cx(
                  "relative flex min-h-0 min-w-0 flex-col-reverse focus-visible:z-10 focus-visible:outline-offset-[-3px]",
                  myTurn && "hover-fine:bg-warm-surface",
                  isSel && myTurn && "bg-warm-surface",
                )}
              >
                {Array.from({ length: ROWS }, (_, r) => {
                  const cell = pub.board[r]?.[c] ?? null;
                  const key = `${r}:${c}`;
                  const wi = winOrder.get(key);
                  const isWinner = wi !== undefined;
                  const opened = isWinner && win.lids > wi;
                  return (
                    <span key={r} className="relative block aspect-square w-full p-[9%]">
                      <span
                        aria-hidden="true"
                        className="absolute inset-[9%] rounded-[3px] bg-black/40 shadow-[inset_0_2px_3px_rgb(0_0_0/0.7)]"
                      />
                      {cell !== null ? (
                        <span
                          key={last?.row === r && last?.col === c ? `p-${moves}` : `p-${key}`}
                          ref={(el) => {
                            if (el) pieceRefs.current.set(key, el);
                            else pieceRefs.current.delete(key);
                          }}
                          className="relative block size-full"
                        >
                          <span
                            className="block size-full transition-[transform,opacity] duration-200 ease-out calm:duration-[120ms]"
                            style={{
                              opacity: hasLine && win.dim && !isWinner ? WIN_DIM_OPACITY : 1,
                              transform: opened ? "translateY(-10%)" : "none",
                              transitionDuration: isWinner ? "240ms" : undefined,
                            }}
                          >
                            <Piece mine={cell === me} />
                          </span>
                          {isWinner ? (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute left-1/2 top-1/2 size-3 -ml-1.5 -mt-1.5 rounded-full transition-[transform,opacity] duration-[240ms] ease-out calm:transition-none"
                              style={{
                                background:
                                  "radial-gradient(closest-side, var(--flame-core), color-mix(in oklab, var(--lantern) 50%, transparent) 60%, transparent)",
                                opacity: opened ? 1 : 0,
                                transform: opened ? `translateY(-${WIN_LIGHT_RISE_PX}px)` : "none",
                              }}
                            />
                          ) : null}
                        </span>
                      ) : null}
                    </span>
                  );
                })}
                {isSel && myTurn ? (
                  <span aria-hidden="true" className="absolute inset-x-1.5 top-0 h-1 bg-lantern" />
                ) : null}
              </button>
            );
          })}
          {hasLine ? (
            <svg
              aria-hidden="true"
              viewBox="0 0 700 600"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 size-full transition-[clip-path] duration-200 ease-out calm:duration-[120ms]"
              style={{
                transform: `translateY(-${WIN_LIGHT_RISE_PX}px)`,
                clipPath: win.thread ? "inset(0 0 0 0)" : "inset(0 100% 0 0)",
              }}
            >
              <polyline
                points={pts.join(" ")}
                fill="none"
                stroke="var(--flame-core)"
                strokeOpacity="0.85"
                strokeWidth="2.5"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          ) : null}
        </div>
      </div>
      <p id="coffin-keys" className="sr-only">
        {ft("coffinKeys")}
      </p>
      <p aria-live="polite" className="sr-only" data-testid="coffin-announce">
        {announce}
      </p>
      <p
        aria-live="assertive"
        className="min-h-6 text-center text-base text-lantern"
        data-testid="coffin-error"
        {...langAttr(lang)}
      >
        {fullMsg}
      </p>

      {bragText && adapter.link ? (
        <WhatsAppLink text={bragText} link={adapter.link} variant="ghost" className="self-center">
          {ft("brag")}
        </WhatsAppLink>
      ) : null}
    </div>
  );
}
