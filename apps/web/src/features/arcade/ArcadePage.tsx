"use client";
// /arcade (§17.2.14, §9.8): game tiles, "Your games", a one-at-a-time flickering-candle suggestion, the bond picker
// and the link hand-off. `?room=<id>` (and whisper deep links `/arcade#room-<id>`) open that room in place;
// `?with=<handle>` preselects a bond.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { X } from "@/components/shared/icons";
import type {
  BondListItem,
  BondListResponse,
  RoomKind,
  RoomListItem,
  RoomListResponse,
} from "@sd/contracts";
import { ROOM_KINDS, isE2EKind } from "@sd/contracts";
import { ARCADE_TILES } from "@sd/games";
import { Candle, CostumeAvatar, LightPool, Sticker } from "@/components/objects";
import { EmptyState, ErrorState, GhostButton, Sheet, toast } from "@/components/shared";
import { newId, api } from "@/lib/api";
import { flag } from "@/lib/flags";
import { useMe } from "@/lib/hooks/useMe";
import { useFeatureT, useT } from "@/lib/i18n";
import { cx, daysLeft, gameName, useNow } from "./core";
import { GameRoomPage } from "./GameRoomPage";
import { GameTile, type OpenRoom } from "./GameTile";
import { ShareLinkSheet } from "./ShareLinkSheet";
import { roomHref, startRoom } from "./start";
import { ARCADE_STRINGS } from "./strings";
import { Icon } from "@/components/shared/Icon";

/** Boards built in features/arcade/boards (a tile without one shows "Coming soon"). */
const BOARD_BUILT: Record<RoomKind, boolean> = {
  since_we_last_spoke: true,
  remember_when: true,
  coffin_drop: true,
  trick_or_treat: true,
  tracking: true,
};
const BAND_ORDER: Record<BondListItem["candle"], number> = {
  flickering: 0,
  embers: 1,
  ghosting: 2,
  lit: 3,
};

// dismissed suggestion (sessionStorage; short-lived local UI state only)
const SUGGEST_KEY = "sd.arcade.suggest-dismissed";
const suggestListeners = new Set<() => void>();
function readDismissed(): boolean {
  try {
    return sessionStorage.getItem(SUGGEST_KEY) === "1";
  } catch {
    return false;
  }
}
function dismissSuggestion() {
  try {
    sessionStorage.setItem(SUGGEST_KEY, "1");
  } catch {
    /* ignore */
  }
  suggestListeners.forEach((l) => l());
}
function useDismissed(): boolean {
  return useSyncExternalStore(
    (l) => {
      suggestListeners.add(l);
      return () => suggestListeners.delete(l);
    },
    readDismissed,
    () => true,
  );
}

type Load<T> =
  | { s: "idle" }
  | { s: "loading" }
  | { s: "ok"; data: T }
  | { s: "error"; code: string; message: string };

function BondPicker({
  open,
  onOpenChange,
  bonds,
  preselect,
  onPick,
  busy,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  bonds: Load<BondListResponse>;
  preselect: string | null;
  onPick: (b: BondListItem) => void;
  busy: boolean;
}) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const active =
    bonds.s === "ok"
      ? bonds.data.bonds
          .filter((b) => b.status === "active")
          .sort(
            (a, b) =>
              Number(b.other.handle === preselect) - Number(a.other.handle === preselect) ||
              BAND_ORDER[a.candle] - BAND_ORDER[b.candle] ||
              a.flame - b.flame,
          )
      : [];
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={ft("pickBondTitle")}
      description={ft("pickBondHelp")}
    >
      {bonds.s === "loading" || bonds.s === "idle" ? (
        <p role="status" className="py-4 text-bone-dim">
          {ft("loading")}
        </p>
      ) : bonds.s === "error" ? (
        <p role="alert" className="py-4 text-bone">
          {bonds.code === "rate_limited" ? t("CP-ERR-05") : ft("loadErr")}
        </p>
      ) : active.length === 0 ? (
        <p className="py-4 text-base text-bone-dim">{t("CP-GAME-no_bonds")}</p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="bond-picker">
          {active.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => onPick(b)}
                className={cx(
                  "key key-ghost h-auto min-h-16 w-full justify-start gap-3 px-3 py-2 text-left normal-case tracking-normal",
                  b.other.handle === preselect && "outline-2 outline-offset-2 outline-lantern",
                )}
                aria-label={ft("playWith", { handle: `@${b.other.handle}` })}
              >
                <CostumeAvatar
                  costumeId={b.other.avatar.costumeId}
                  photoUrl={b.other.avatar.url}
                  ghosting={b.candle}
                  size={40}
                  handle={b.other.handle}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-base font-semibold text-bone">
                    {b.other.displayName}
                  </span>
                  <span className="truncate text-sm text-bone-dim">@{b.other.handle}</span>
                </span>
                <Candle band={b.candle} flame={b.flame} size="sm" showLabel decorative />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function YourGames({ rooms, onRetry }: { rooms: Load<RoomListResponse>; onRetry: () => void }) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const now = useNow();
  if (rooms.s === "idle") return null;
  if (rooms.s === "loading")
    return (
      <p role="status" className="text-bone-dim">
        {ft("loading")}
      </p>
    );
  if (rooms.s === "error")
    return (
      <ErrorState
        title={rooms.code === "rate_limited" ? t("CP-ERR-05") : ft("loadErr")}
        action={<GhostButton onClick={onRetry}>{ft("retry")}</GhostButton>}
      />
    );
  const order = (r: RoomListItem) =>
    r.yourMove ? 0 : r.status === "active" ? 1 : r.status === "waiting" ? 2 : 3;
  const items = [...rooms.data.items].sort(
    (a, b) => order(a) - order(b) || b.updatedAt.localeCompare(a.updatedAt),
  );
  if (items.length === 0) return <p className="text-base text-bone-dim">{ft("noGames")}</p>;
  const statusText = (r: RoomListItem) => {
    if (r.status === "waiting") return ft("waitingJoin");
    if (r.status === "finished") return ft("statusFinished");
    if (r.status === "abandoned") return ft("statusEnded");
    if (r.status === "expired") return ft("statusWorn");
    const d = daysLeft(r.expiresAt, now);
    return d === 0 ? ft("burnsToday") : t("CP-GAME-burns_out", { n: d });
  };
  return (
    <ul className="flex flex-col gap-3" data-testid="your-games">
      {items.map((r) => (
        <li key={r.roomId} id={`room-${r.roomId}`}>
          <Link
            href={roomHref(r.roomId)}
            className="paper-kraft on-paper flex min-h-14 items-center gap-3 px-3 py-2 text-ink no-underline transition-transform duration-150 hover-fine:-translate-y-0.5"
          >
            {r.opponent ? (
              <CostumeAvatar
                costumeId={r.opponent.costumeId}
                size={40}
                handle={r.opponent.handle}
              />
            ) : (
              <span
                aria-hidden="true"
                className="paper flex size-10 shrink-0 items-center justify-center rounded-full"
              >
                <Icon name="ghost" className="size-6 text-ink" />
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-spine text-base">
                {gameName(r.kind)}
                {r.opponent ? (
                  <span className="font-body normal-case tracking-normal text-ink-soft">
                    {" "}
                    · {ft("withHandle", { handle: `@${r.opponent.handle}` })}
                  </span>
                ) : null}
              </span>
              <span className="truncate text-sm text-ink">{statusText(r)}</span>
            </span>
            {r.yourMove ? (
              <Sticker kind="needs" size="md" seed={`move:${r.roomId}`} className="shrink-0">
                {t("CP-GAME-your_move")}
              </Sticker>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ArcadePage({
  room,
  withHandle,
}: {
  room?: string | null;
  withHandle?: string | null;
}) {
  const router = useRouter();
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const { me, loading: meLoading } = useMe();
  const hasHaunt = Boolean(me?.profile);
  const [bonds, setBonds] = useState<Load<BondListResponse>>({ s: "idle" });
  const [rooms, setRooms] = useState<Load<RoomListResponse>>({ s: "idle" });
  const [picker, setPicker] = useState<RoomKind | null>(null);
  const [needHaunt, setNeedHaunt] = useState(false);
  const [share, setShare] = useState<{ url: string; roomId: string; e2e: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const dismissed = useDismissed();
  const refs = useRef(new Map<string, string>());

  // deep links: /arcade#room-<id> (whispers, your-move cards) → /arcade?room=<id>; /arcade#<kind> (Haunt shortcut
  // tiles) → scroll to that tile and focus its first action
  useEffect(() => {
    const hash = window.location.hash;
    const m = /^#room-([0-9a-f-]{36})$/i.exec(hash);
    if (m && !room) {
      router.replace(roomHref(m[1] ?? ""));
      return;
    }
    const kind = hash.slice(1);
    if (!room && (ROOM_KINDS as readonly string[]).includes(kind)) {
      const el = document.getElementById(kind);
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
    }
  }, [room, router]);

  const [reload, setReload] = useState(0);
  const loadAll = useCallback(() => setReload((n) => n + 1), []);

  useEffect(() => {
    if (room || !hasHaunt) return;
    let live = true;
    void Promise.all([
      api.get<BondListResponse>("/api/bonds", { auth: "token" }),
      api.get<RoomListResponse>("/api/rooms", { auth: "token" }),
    ]).then(([b, r]) => {
      if (!live) return;
      setBonds(b.ok ? { s: "ok", data: b.data } : { s: "error", code: b.code, message: b.message });
      setRooms(r.ok ? { s: "ok", data: r.data } : { s: "error", code: r.code, message: r.message });
    });
    return () => {
      live = false;
    };
  }, [room, hasHaunt, reload]);

  const refFor = (key: string) => {
    const k = refs.current.get(key) ?? newId();
    refs.current.set(key, k);
    return k;
  };

  const begin = async (kind: RoomKind, bond: BondListItem | null) => {
    const key = `${kind}|${bond?.id ?? "link"}`;
    setBusy(true);
    // catch-up games always travel as a link carrying the key (FR-ENGINE-008); quick games with a bond start in-app
    const quickWithBond = Boolean(bond) && !isE2EKind(kind);
    const r = await startRoom({
      kind,
      clientRef: refFor(key),
      ...(quickWithBond && bond ? { bondId: bond.id } : {}),
    });
    setBusy(false);
    if (!r.ok) {
      if (r.code === "handle_required") setNeedHaunt(true);
      else if (r.code === "privacy_block") toast.error(r.message);
      else
        toast.error(
          r.code === "rate_limited"
            ? t("CP-ERR-05")
            : r.code === "network"
              ? t("CP-ERR-03")
              : r.message || t("CP-ERR-04"),
        );
      return;
    }
    refs.current.delete(key);
    setPicker(null);
    if (quickWithBond && r.status === "active") router.push(roomHref(r.roomId));
    else setShare({ url: r.url, roomId: r.roomId, e2e: r.e2e });
  };

  const playWithBond = (kind: RoomKind) => {
    if (!hasHaunt) return setNeedHaunt(true);
    if (bonds.s !== "ok") loadAll();
    setPicker(kind);
  };
  const sendLink = (kind: RoomKind) => {
    if (!hasHaunt) return setNeedHaunt(true);
    void begin(kind, null);
  };

  if (room) return <GameRoomPage key={room} byId={room} />;

  const tiles = ARCADE_TILES.filter((tile) => !tile.flag || flag(tile.flag as "tracking"));
  const flickering =
    bonds.s === "ok"
      ? (bonds.data.bonds.find((b) => b.status === "active" && b.candle === "flickering") ?? null)
      : null;
  const preselected =
    bonds.s === "ok" && withHandle
      ? (bonds.data.bonds.find((b) => b.other.handle === withHandle && b.status === "active") ??
        null)
      : null;

  // an open room per game lifts that box's lid, with the friend's shadow peeking out
  const openRooms = new Map<RoomKind, OpenRoom>();
  if (rooms.s === "ok")
    for (const r of rooms.data.items)
      if ((r.status === "active" || r.status === "waiting") && !openRooms.has(r.kind))
        openRooms.set(r.kind, {
          handle: r.opponent ? `@${r.opponent.handle}` : null,
          costumeId: r.opponent?.costumeId ?? null,
        });

  // rooms waiting on you come first; otherwise the list sits under the tiles (§17.2.14)
  const liveFirst =
    rooms.s === "ok" &&
    rooms.data.items.some((r) => r.status === "active" || r.status === "waiting");
  const yourGames = (
    <section aria-labelledby="your-games" className="flex flex-col gap-3">
      <h2 id="your-games" className="text-2xl text-bone">
        {ft("yourGames")}
      </h2>
      {meLoading ? (
        <p role="status" className="text-bone-dim">
          {ft("loading")}
        </p>
      ) : hasHaunt ? (
        <YourGames rooms={rooms} onRetry={loadAll} />
      ) : (
        <EmptyState
          headingLevel={3}
          title={ft("needHauntTitle")}
          body={ft("needHauntBody")}
          action={
            <Link href="/haunt/claim?next=/arcade" className="key key-lantern no-underline">
              {ft("claimHaunt")}
            </Link>
          }
        />
      )}
    </section>
  );

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 lg:px-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-sign text-display text-bone">{ft("title")}</h1>
        <p className="measure text-base text-bone-dim">{ft("sub")}</p>
      </header>

      {withHandle && hasHaunt ? (
        <p className="flex flex-wrap items-center gap-2 font-hand text-hand text-lantern">
          {ft("playingWith", { handle: `@${withHandle}` })}
          <Link href="/arcade" className="ink-link ml-auto font-body text-sm text-bone">
            {ft("pickSomeoneElse")}
          </Link>
        </p>
      ) : null}

      {!dismissed && flickering && !withHandle ? (
        <aside aria-label={ft("suggestionPlay")}>
          <LightPool
            intensity={flickering.flame / 100}
            spread={24}
            className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <CostumeAvatar
                costumeId={flickering.other.avatar.costumeId}
                photoUrl={flickering.other.avatar.url}
                ghosting="flickering"
                size={40}
                handle={flickering.other.handle}
              />
              <p className="min-w-0 flex-1 text-base text-bone">
                {ft("suggestion", { name: flickering.other.displayName })}
              </p>
              <button
                type="button"
                onClick={dismissSuggestion}
                aria-label={ft("dismiss")}
                className="tap inline-flex shrink-0 items-center justify-center rounded-[6px] text-bone-dim hover-fine:text-bone sm:order-last"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void begin("coffin_drop", flickering)}
              className="key key-lantern shrink-0"
            >
              {ft("suggestionPlay")}
            </button>
          </LightPool>
        </aside>
      ) : null}

      {liveFirst ? yourGames : null}
      <LightPool intensity={0.55} spread={64}>
        <section
          aria-label={ft("title")}
          className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3"
        >
          {tiles.map((tile) => (
            <GameTile
              key={tile.kind}
              tile={tile}
              playable={BOARD_BUILT[tile.kind] || tile.shipped}
              busy={busy || meLoading}
              onPlayWithBond={() =>
                preselected ? void begin(tile.kind, preselected) : playWithBond(tile.kind)
              }
              onSendLink={() => sendLink(tile.kind)}
              open={openRooms.get(tile.kind) ?? null}
            />
          ))}
        </section>
      </LightPool>

      {liveFirst ? null : yourGames}

      <BondPicker
        open={picker !== null}
        onOpenChange={(o) => !o && setPicker(null)}
        bonds={bonds}
        preselect={withHandle ?? null}
        busy={busy}
        onPick={(b) => picker && void begin(picker, b)}
      />

      <Sheet
        open={needHaunt}
        onOpenChange={setNeedHaunt}
        title={ft("needHauntTitle")}
        description={ft("needHauntBody")}
      >
        <div className="flex flex-col gap-2 pb-2">
          <Link href="/haunt/claim?next=/arcade" className="key key-lantern no-underline">
            {ft("claimHaunt")}
          </Link>
          <p className="text-sm text-bone-dim">{t("CP-GAME-no_bonds")}</p>
        </div>
      </Sheet>

      {share ? (
        <ShareLinkSheet
          open
          onOpenChange={(o) => {
            if (!o) setShare(null);
          }}
          url={share.url}
          e2e={share.e2e}
          roomHref={roomHref(share.roomId)}
        />
      ) : null}
    </div>
  );
}
