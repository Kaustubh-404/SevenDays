"use client";
// /haunt — The Haunt home (§17.2.9; FR-BOND-005/014, FR-CANDLE-004…008, FR-WHISPER-001…005, FR-PROF-001/011).
// Every friendship is a candle: dimmest first, one-tap things to do together, what needs you, and the whispers inbox.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  GAME_NAMES,
  type BondListItem,
  type BondListResponse,
  type BondSuggestion,
  type CostumeId,
  type MeResponse,
  type RoomListItem,
  type RoomListResponse,
  type SummonDto,
  type SummonListResponse,
  type WhisperItem,
  type WhisperListResponse,
} from "@sd/contracts";
import { ARCADE_TILES } from "@sd/games";
import { CANDLE_LINE } from "@sd/copy";
import { api, type ApiResult } from "@/lib/api";
import { currentToken, getSupa } from "@/lib/supabase/client";
import { cacheHaunt, cachedHaunt } from "@/lib/ghosts";
import { refreshMe, useMe } from "@/lib/hooks/useMe";
import { subscribe } from "@/lib/realtime";
import { serverNow } from "@/lib/clock";
import { track } from "@/lib/analytics";
import { useT, useFeatureT } from "@/lib/i18n";
import { risenFlames } from "@/lib/fx/timelines/h4";
import { CostumeAvatar } from "@/components/objects/CostumeAvatar";
import { Placeholder } from "@/components/objects/Placeholder";
import { Sticker } from "@/components/objects/Sticker";
import {
  ErrorState,
  GhostButton,
  PrimaryButton,
  Sheet,
  toast,
  useOnline,
} from "@/components/shared";
import { Icon, type IconName } from "@/components/shared/Icon";
import { hauntStrings } from "./strings";
import { WhisperList } from "./WhisperList";
import { InviteCard } from "./InviteCard";
import { LitRow, ReservedSpine, type LitRowRelight } from "./LitRow";
import { useRelight, type RelitCandle } from "./actions";
import { ConfirmSheet, Notice, SectionTitle, linkBtn, textLink } from "./ui";
import { KIND_KEY, PENDING_GHOST_KEY, agoDays } from "./util";

type Profile = NonNullable<MeResponse["profile"]>;
type Status = "booting" | "loading" | "ready" | "error" | "offline-empty";

async function fromCache<T>(key: string): Promise<T | null> {
  try {
    const c = await cachedHaunt(key);
    return c ? (c.payload as T) : null;
  } catch {
    return null;
  }
}
function toCache(key: string, payload: unknown) {
  void cacheHaunt(key, payload).catch(() => undefined);
}

export function HauntHome() {
  const router = useRouter();
  const { t } = useT();
  const ft = useFeatureT(hauntStrings);
  const online = useOnline();
  const { me, loading: meLoading } = useMe();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [saved, setSaved] = useState(true);
  const [status, setStatus] = useState<Status>("booting");
  const [usedCache, setUsedCache] = useState(false);
  const [bonds, setBonds] = useState<BondListItem[]>([]);
  const [suggestions, setSuggestions] = useState<BondSuggestion[]>([]);
  const [rooms, setRooms] = useState<RoomListItem[]>([]);
  const [summons, setSummons] = useState<SummonDto[]>([]);
  const [whispers, setWhispers] = useState<WhisperListResponse | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const [busyBond, setBusyBond] = useState<string | null>(null);
  const [ghostSheet, setGhostSheet] = useState<BondListItem | null>(null);
  const [friendSheet, setFriendSheet] = useState<string | null>(null);
  // H4: the flames this phone last saw (from its cache at boot, then every fresh load), and the rows to relight.
  const lastFlames = useRef<Map<string, number> | null>(null);
  const [relits, setRelits] = useState<Map<string, LitRowRelight>>(() => new Map());
  const booted = useRef(false);

  const offline = !online || usedCache;

  // ── data ────────────────────────────────────────────────────────────────────────────────────────────────────
  const loadAll = useCallback(async () => {
    const [b, r, s, w] = await Promise.all([
      api.get<BondListResponse>("/api/bonds", { auth: "token" }),
      api.get<RoomListResponse>("/api/rooms", { auth: "token" }),
      api.get<SummonListResponse>("/api/summons?status=all", { auth: "token" }),
      api.get<WhisperListResponse>("/api/whispers", { auth: "token" }),
    ]);
    if (!b.ok && (b.code === "handle_required" || b.code === "unauthenticated")) {
      router.replace("/haunt/claim");
      return;
    }
    let cached = false;
    async function take<T>(res: ApiResult<T>, key: string, set: (v: T) => void): Promise<boolean> {
      if (res.ok) {
        set(res.data);
        toCache(key, res.data);
        return true;
      }
      if (res.code === "network") {
        const c = await fromCache<T>(key);
        if (c) {
          set(c);
          cached = true;
          return true;
        }
      }
      return false;
    }
    const okBonds = await take(b, "bonds", (v) => {
      setBonds(v.bonds);
      if (b.ok) {
        const live = v.bonds.filter((x) => x.status === "active");
        if (lastFlames.current) {
          const risen = risenFlames(lastFlames.current, live);
          if (risen.size > 0) {
            const seq = Date.now();
            setRelits((cur) => {
              const next = new Map(cur);
              for (const [id, r] of risen) next.set(id, { ...r, seq });
              return next;
            });
          }
        }
        lastFlames.current = new Map(live.map((x) => [x.id, x.flame]));
      }
      setSuggestions(v.suggestions);
      const serverMs = Date.parse(v.serverTime);
      setNowMs(b.ok && Number.isFinite(serverMs) ? serverMs : serverNow().getTime());
    });
    await take(r, "rooms", (v) => setRooms(v.items));
    await take(s, "summons", (v) => setSummons(v.items));
    await take(w, "whispers", (v) => setWhispers(v));
    setUsedCache(cached);
    if (okBonds) setStatus("ready");
    else setStatus(!b.ok && b.code === "network" ? "offline-empty" : "error");
  }, [router]);

  // boot: no session or no Haunt → claim (FR-PROF-001); a session we can't reach → this phone's memory
  useEffect(() => {
    if (meLoading || booted.current) return;
    booted.current = true;
    void (async () => {
      const token = await currentToken();
      if (!token) {
        router.replace("/haunt/claim");
        return;
      }
      if (me) {
        if (!me.profile) {
          router.replace("/haunt/claim");
          return;
        }
        setProfile(me.profile);
        setSaved(me.profile.saved);
        toCache("me", me.profile);
      } else {
        const c = await fromCache<Profile>("me");
        if (c) {
          setProfile(c);
          setSaved(c.saved);
        }
      }
      // what this phone saw last time, so a flame that rose since (a game, a Polaroid, a Summon) plays H4
      const seen = await fromCache<BondListResponse>("bonds");
      if (seen)
        lastFlames.current = new Map(
          seen.bonds.filter((x) => x.status === "active").map((x) => [x.id, x.flame]),
        );
      setStatus("loading");
      await loadAll();
    })();
  }, [me, meLoading, loadAll, router]);

  // keep the header in step with /api/me (photo, unsaved banner)
  useEffect(() => {
    if (!booted.current || !me?.profile) return;
    const p = me.profile;
    queueMicrotask(() => {
      setProfile(p);
      setSaved(p.saved);
    });
  }, [me]);

  // live whispers on channel user:<id> (FR-WHISPER-001)
  const refreshTimer = useRef<number | null>(null);
  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(() => {
      void loadAll();
      void refreshMe();
    }, 500);
  }, [loadAll]);
  const handle = profile?.handle ?? null;
  useEffect(() => {
    if (!handle || !online) return;
    let off: (() => void) | null = null;
    let alive = true;
    void getSupa()
      .then((s) => s.auth.getUser())
      .then(({ data }) => {
        if (!alive || !data.user) return;
        off = subscribe("user", data.user.id, (event) => {
          if (event === "whisper_new") scheduleRefresh();
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      off?.();
      if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
    };
  }, [handle, online, scheduleRefresh]);

  // keep this phone's memory of the inbox in step with read marks (offline shell, E2E-21)
  useEffect(() => {
    if (whispers && !usedCache) toCache("whispers", whispers);
  }, [whispers, usedCache]);

  // back online → fresh data
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current && status !== "booting") void loadAll();
    wasOnline.current = online;
  }, [online, status, loadAll]);

  // the #requests / #whispers anchors exist only after data arrives
  useEffect(() => {
    if (status !== "ready") return;
    const id = window.location.hash.slice(1);
    if (id === "requests" || id === "whispers")
      document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [status]);

  // ── actions ─────────────────────────────────────────────────────────────────────────────────────────────────
  const bondsRef = useRef(bonds);
  useEffect(() => {
    bondsRef.current = bonds;
  });
  const onRelit = useCallback((bondId: string, c: RelitCandle) => {
    const before = bondsRef.current.find((b) => b.id === bondId)?.flame;
    if (before !== undefined && c.flame > before) {
      const seq = Date.now();
      setRelits((cur) => new Map(cur).set(bondId, { from: before, to: c.flame, seq }));
    }
    lastFlames.current?.set(bondId, c.flame);
    setBonds((all) =>
      all.map((b) =>
        b.id === bondId
          ? {
              ...b,
              flame: c.flame,
              candle: c.candle,
              lastEventAt: new Date().toISOString(),
              lastEventKind: "relight",
            }
          : b,
      ),
    );
  }, []);
  // The success toast comes from H4 ("{name}'s candle will remember that.").
  const { relight, busyId } = useRelight(onRelit, { quietSuccess: true });

  const respond = async (bond: BondListItem, accept: boolean) => {
    setBusyBond(bond.id);
    const r = await api.post<{ bond: { status: string } }>("/api/bonds/respond", {
      bondId: bond.id,
      accept,
    });
    setBusyBond(null);
    if (!r.ok) {
      toast.error(r.code === "network" ? t("CP-ERR-03") : t("CP-ERR-04"));
      return;
    }
    if (accept) {
      track("bond_formed");
      toast.success(t("CP-HAUNT-04", { handle: bond.other.displayName }));
    } else {
      toast(ft("declined_toast"));
    }
    void loadAll();
    void refreshMe();
  };

  const bondBack = async (s: BondSuggestion) => {
    setBusyBond(s.handle);
    const r = await api.post<{ bond: { status: string } }>("/api/bonds/request", {
      handle: s.handle,
      origin: "chain_pass",
    });
    setBusyBond(null);
    if (!r.ok) {
      toast.error(
        r.code === "network"
          ? t("CP-ERR-03")
          : r.code === "bond_limit"
            ? ft("request_limit")
            : t("CP-ERR-04"),
      );
      return;
    }
    if (r.data.bond.status === "active") {
      track("bond_formed");
      toast.success(t("CP-HAUNT-04", { handle: s.displayName }));
    } else toast.success(ft("request_sent_toast"));
    void loadAll();
  };

  const openWhisper = (w: WhisperItem) => {
    if (w.read || offline) return;
    setWhispers((cur) =>
      cur
        ? {
            ...cur,
            unread: Math.max(0, cur.unread - 1),
            items: cur.items.map((x) => (x.id === w.id ? { ...x, read: true } : x)),
          }
        : cur,
    );
    void api
      .post<{ unread: number }>("/api/whispers/read", { ids: [w.id] }, { auth: "token" })
      .then(() => refreshMe());
  };
  const markAll = async () => {
    const r = await api.post<{ unread: number }>(
      "/api/whispers/read",
      { all: true },
      { auth: "token" },
    );
    if (r.ok) {
      setWhispers((cur) =>
        cur
          ? { ...cur, unread: r.data.unread, items: cur.items.map((x) => ({ ...x, read: true })) }
          : cur,
      );
      void refreshMe();
    }
  };
  const loadMore = async () => {
    if (!whispers?.nextCursor) return;
    setLoadingMore(true);
    const r = await api.get<WhisperListResponse>(
      `/api/whispers?cursor=${encodeURIComponent(whispers.nextCursor)}`,
      { auth: "token" },
    );
    setLoadingMore(false);
    if (r.ok)
      setWhispers((cur) =>
        cur
          ? {
              ...r.data,
              items: [
                ...cur.items,
                ...r.data.items.filter((x) => !cur.items.some((y) => y.id === x.id)),
              ],
            }
          : r.data,
      );
  };

  const sendTape = () => {
    const b = ghostSheet;
    if (!b) return;
    try {
      sessionStorage.setItem(PENDING_GHOST_KEY, b.other.displayName);
    } catch {
      /* storage unavailable: the curse flow just asks for the name */
    }
    setGhostSheet(null);
    router.push("/");
  };

  // ── derived ─────────────────────────────────────────────────────────────────────────────────────────────────
  // The server already orders bonds (FR-BOND-014: fading candles first, then last activity); keep its order so a
  // relit row stays where it is while H4 plays.
  const active = useMemo(() => bonds.filter((b) => b.status === "active"), [bonds]);
  const incoming = useMemo(
    () => bonds.filter((b) => b.status === "pending" && !b.requestedByMe),
    [bonds],
  );
  const outgoing = useMemo(
    () => bonds.filter((b) => b.status === "pending" && b.requestedByMe),
    [bonds],
  );
  const summonsById = useMemo(() => new Map(summons.map((s) => [s.id, s])), [summons]);

  type Need =
    | { key: string; kind: "link"; href: string; icon: IconName; text: string; cta: string }
    | { key: string; kind: "match"; bond: BondListItem };
  const needs = useMemo(() => {
    const out: Need[] = [];
    for (const r of rooms) {
      if (!r.yourMove || r.status !== "active") continue;
      out.push({
        key: `room-${r.roomId}`,
        kind: "link",
        href: `/arcade#room-${r.roomId}`,
        icon: "game",
        text: t("CP-HAUNT-02", {
          handle: r.opponent ? `@${r.opponent.handle}` : "",
          game: GAME_NAMES[r.kind],
        }),
        cta: ft("needs_open_game"),
      });
    }
    const myHandle = profile?.handle;
    for (const s of summons) {
      if (s.status !== "open" || s.isCreator || s.allOptionsPast) continue;
      const voted = s.options.some((o) => o.votes.some((v) => v.handle === myHandle));
      if (voted) continue;
      const creator = s.members.find((m) => m.isCreator);
      out.push({
        key: `summon-${s.id}`,
        kind: "link",
        href: `/summons#${s.id}`,
        icon: "calendar-clock",
        text: t("CP-HAUNT-needs_vote", { handle: creator?.displayName ?? "", title: s.title }),
        cta: ft("needs_pick_time"),
      });
    }
    // fading candles: a match to strike (the relight hand-off), one per friend
    for (const b of active) {
      if (b.candle === "lit") continue;
      out.push({ key: `candle-${b.id}`, kind: "match", bond: b });
    }
    return out.slice(0, 3);
  }, [rooms, summons, active, profile?.handle, t, ft]);

  // ── render ──────────────────────────────────────────────────────────────────────────────────────────────────
  if (status === "booting" || status === "loading") {
    return (
      <div
        className="mx-auto flex w-full max-w-6xl flex-col gap-2 overflow-x-clip px-4 py-6 lg:px-8"
        aria-busy="true"
      >
        <p role="status" className="text-base text-bone-dim">
          {ft("loading")}
        </p>
        <ul aria-hidden="true" className="flex flex-col gap-2 opacity-60">
          {[0, 1, 2].map((i) => (
            <ReservedSpine key={i} label="" srLabel="" />
          ))}
        </ul>
      </div>
    );
  }
  if (status === "offline-empty") {
    return (
      <div className="px-4 py-10">
        <ErrorState
          title={t("CP-ERR-03")}
          body={ft("offline_nothing")}
          action={<PrimaryButton onClick={() => void loadAll()}>{ft("retry")}</PrimaryButton>}
        />
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="px-4 py-10">
        <ErrorState
          title={t("CP-ERR-04")}
          live
          action={<PrimaryButton onClick={() => void loadAll()}>{ft("retry")}</PrimaryButton>}
        />
      </div>
    );
  }

  const empty =
    active.length === 0 &&
    incoming.length === 0 &&
    outgoing.length === 0 &&
    suggestions.length === 0;
  const unread = whispers?.unread ?? 0;
  const sheetBond = friendSheet ? (active.find((b) => b.id === friendSheet) ?? null) : null;
  // Empty slots on the shelf: always three when the shelf is empty, otherwise top the shelf up to three.
  const reserved = active.length === 0 ? 3 : Math.max(0, 3 - active.length);

  const strike = (b: BondListItem) => (
    <button
      type="button"
      onClick={() => void relight(b.id)}
      disabled={offline || busyId === b.id}
      aria-busy={busyId === b.id || undefined}
      className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left text-ink disabled:cursor-not-allowed disabled:opacity-60 hover-fine:bg-paper/40"
    >
      <Icon name="matches" className="size-6 shrink-0 text-ink" />
      <span className="min-w-0 flex-1 text-base font-semibold leading-6">
        {ft("strike_match", { name: b.other.displayName })}
      </span>
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-6xl overflow-x-clip px-4 pb-10 pt-6 lg:px-8">
      {/* 1. header */}
      <header className="flex flex-wrap items-center gap-4">
        {profile ? (
          <CostumeAvatar
            costumeId={profile.costumeId as CostumeId}
            photoUrl={profile.avatarKind === "photo" ? profile.avatarUrl : null}
            size={64}
            alt=""
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl text-bone">{ft("haunt_title")}</h1>
          {profile ? (
            <p className="truncate text-sm text-bone-dim">
              {ft("you_are", { handle: profile.handle })} ·{" "}
              <Link href={`/u/${encodeURIComponent(profile.handle)}`} className={textLink}>
                {ft("my_profile")}
              </Link>
            </p>
          ) : null}
        </div>
        <nav aria-label={ft("haunt_title")} className="flex w-full gap-2 sm:w-auto">
          <Link href="/haunt/search" className={`${linkBtn} flex-1 sm:flex-none`}>
            <Icon name="at" className="size-4" />
            {ft("find_friend")}
          </Link>
          <a href="#whispers" className={`${linkBtn} shrink-0`}>
            {t("CP-WHISPER-title")}
            {unread > 0 ? (
              <span className="rounded-paper bg-lantern px-1.5 text-xs font-bold text-ink">
                <span aria-hidden="true">{unread > 9 ? "9+" : unread}</span>
                <span className="sr-only">{ft("whispers_unread_count", { n: unread })}</span>
              </span>
            ) : null}
          </a>
        </nav>
      </header>

      <div className="mt-4 flex flex-col gap-3">
        {offline ? (
          <Notice icon={<Icon name="offline" className="size-4" />}>
            <p className="font-semibold">{ft("offline_cached")}</p>
            <p className="text-ink-soft">{ft("offline_actions")}</p>
          </Notice>
        ) : null}
        {profile && !saved ? (
          <Notice tone="warm" icon={<Icon name="save" className="size-4" />}>
            <p>
              {t("CP-PROF-05")}{" "}
              <Link
                href="/settings#save"
                className="font-semibold text-ink underline decoration-2 underline-offset-4"
              >
                {ft("unsaved_cta")}
              </Link>
            </p>
          </Notice>
        ) : null}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] lg:grid-rows-[auto_1fr] lg:items-start">
        {/* 2. needs you: a matchbox strip (right column on laptops) */}
        {needs.length > 0 ? (
          <section aria-labelledby="needs-title" className="lg:col-start-2 lg:row-start-1">
            <SectionTitle id="needs-title">{ft("needs_you")}</SectionTitle>
            {needs.some((n) => n.kind === "match") ? (
              <p className="-mt-2 mb-3 text-sm text-bone-dim">{ft("strike_match_hint")}</p>
            ) : null}
            <ul className="paper-kraft on-paper flex flex-col divide-y divide-ink/20 py-1">
              {needs.map((n) => (
                <li key={n.key}>
                  {n.kind === "match" ? (
                    strike(n.bond)
                  ) : (
                    <Link
                      href={n.href}
                      className="flex min-h-12 items-center gap-3 px-3 py-2 text-ink no-underline hover-fine:bg-paper/40"
                    >
                      <Icon name={n.icon} className="size-6 shrink-0" />
                      <span className="min-w-0 flex-1 text-base">{n.text}</span>
                      <span className="ink-link shrink-0 text-sm font-semibold">{n.cta}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* main column */}
        <div className="flex min-w-0 flex-col gap-8 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {incoming.length > 0 || outgoing.length > 0 ? (
            <section aria-labelledby="requests-title" id="requests" className="scroll-mt-20">
              <SectionTitle id="requests-title">{ft("requests_title")}</SectionTitle>
              <ul className="flex flex-col gap-3">
                {incoming.map((b) => (
                  <li
                    key={b.id}
                    className="paper on-paper flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <CostumeAvatar costumeId={b.other.avatar.costumeId} size={44} alt="" />
                      <p className="min-w-0 text-base text-ink">
                        <span className="font-semibold">{b.other.displayName}</span>{" "}
                        <span className="text-ink-soft">
                          {ft("request_in", { handle: b.other.handle })}
                        </span>
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <PrimaryButton
                        onClick={() => void respond(b, true)}
                        busy={busyBond === b.id}
                        disabled={offline}
                        className="flex-1 sm:flex-none"
                      >
                        {t("CP-HAUNT-accept")}
                      </PrimaryButton>
                      <GhostButton
                        onClick={() => void respond(b, false)}
                        disabled={offline || busyBond === b.id}
                        className="flex-1 sm:flex-none"
                      >
                        {ft("decline")}
                      </GhostButton>
                    </div>
                  </li>
                ))}
                {outgoing.map((b) => (
                  <li key={b.id} className="flex items-center gap-3 px-1 py-2">
                    <CostumeAvatar costumeId={b.other.avatar.costumeId} size={36} alt="" />
                    <p className="min-w-0 flex-1 text-sm text-bone-dim">
                      <span className="text-bone">{b.other.displayName}</span> ·{" "}
                      {ft("request_out_note", { handle: b.other.handle })}
                    </p>
                    <Sticker kind="custom" seed={`req:${b.id}`}>
                      {t("CP-HAUNT-request_sent")}
                    </Sticker>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {suggestions.length > 0 ? (
            <section aria-labelledby="suggest-title">
              <SectionTitle id="suggest-title">{ft("suggestions_title")}</SectionTitle>
              <ul className="flex flex-col gap-4">
                {suggestions.map((s) => {
                  const when = agoDays(s.passedAt, nowMs, ft);
                  return (
                    <li
                      key={s.handle}
                      className="light-pool flex flex-col gap-3 py-2 sm:flex-row sm:items-center"
                      style={{ ["--pool-i" as string]: 0.4, ["--pool-spread" as string]: "12px" }}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <CostumeAvatar costumeId={s.costumeId} size={44} alt="" />
                        <p className="min-w-0 text-base text-bone">
                          {s.direction === "they_passed_to_you"
                            ? t("CP-HAUNT-chain_suggest", { handle: s.displayName, ago: when })
                            : ft("suggest_reverse", { handle: s.displayName, ago: when })}
                          <span className="block text-sm text-bone-dim">@{s.handle}</span>
                        </p>
                      </div>
                      <PrimaryButton
                        onClick={() => void bondBack(s)}
                        busy={busyBond === s.handle}
                        disabled={offline}
                        icon={<Icon name="user-plus" className="size-4" />}
                      >
                        {ft("bond_btn")}
                      </PrimaryButton>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {/* 3. the shelf: one lit row per friend, then the reserved spines */}
          {active.length > 0 ? (
            <section aria-labelledby="candles-title" className="relative">
              <SectionTitle id="candles-title">{ft("candles_title")}</SectionTitle>
              <p className="-mt-2 text-sm text-bone-dim">{ft("candles_hint")}</p>
              <div className="relative">
                {/* laptop: the R2 shelf photo behind the rows (a grey placeholder until the capture lands) */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 hidden opacity-25 lg:block"
                >
                  <Placeholder
                    id="R2-shelf"
                    ratio={3 / 2}
                    className="h-full w-full"
                    style={{ aspectRatio: "auto" }}
                  />
                </span>
                <ul className="relative flex flex-col gap-2 lg:px-6 lg:pb-6">
                  {active.map((b) => {
                    const name = b.other.displayName;
                    const h = encodeURIComponent(b.other.handle);
                    return (
                      <LitRow
                        key={b.id}
                        id={`bond-${b.id}`}
                        name={name}
                        handle={b.other.handle}
                        costumeId={b.other.avatar.costumeId}
                        photoUrl={b.other.avatar.kind === "photo" ? b.other.avatar.url : null}
                        flame={b.flame}
                        band={b.candle}
                        profileHref={`/u/${h}`}
                        line={t(CANDLE_LINE[b.candle], { name })}
                        litAgainLabel={ft("lit_again")}
                        relit={relits.get(b.id) ?? null}
                        onRelitToast={() => toast.success(ft("remember_toast", { name }))}
                        candleAction={{
                          label: ft("relight_aria", { name }),
                          onClick: () => void relight(b.id),
                          disabled: offline,
                          busy: busyId === b.id,
                        }}
                        primary={
                          <Link
                            href={`/arcade?with=${h}`}
                            aria-label={ft("play_aria", { name })}
                            aria-disabled={offline || undefined}
                            tabIndex={offline ? -1 : undefined}
                            className={`key key-lantern min-h-11 px-4 text-sm no-underline ${offline ? "pointer-events-none opacity-55" : ""}`}
                          >
                            <Icon name="game" className="size-4" />
                            {t("CP-PROF-play")}
                          </Link>
                        }
                        overflow={
                          <button
                            type="button"
                            onClick={() => setFriendSheet(b.id)}
                            aria-label={ft("row_more", { name })}
                            aria-haspopup="dialog"
                            className="key key-ghost size-11 min-h-11 px-0"
                          >
                            <Icon name="more" className="size-5" />
                          </button>
                        }
                      />
                    );
                  })}
                  {Array.from({ length: reserved }, (_, i) => (
                    <ReservedSpine
                      key={`r${i}`}
                      label={ft("reserved_for")}
                      srLabel={ft("reserved_sr")}
                    />
                  ))}
                </ul>
              </div>
            </section>
          ) : null}

          {empty ? (
            <section aria-labelledby="empty-title" className="flex flex-col gap-3">
              <h2 id="empty-title" className="text-xl text-bone">
                {t("CP-HAUNT-01")}
              </h2>
              <p className="measure text-base text-bone-dim">{ft("empty_shelf_hint")}</p>
              <ul className="flex flex-col gap-2">
                {[0, 1, 2].map((i) => (
                  <ReservedSpine key={i} label={ft("reserved_for")} srLabel={ft("reserved_sr")} />
                ))}
              </ul>
              <Link href="/arcade/kavya/coffin_drop" className={`${linkBtn} mt-2 self-start`}>
                <Icon name="game" className="size-4" />
                <span>{t("CP-HAUNT-play_kavya")}</span>
              </Link>
            </section>
          ) : null}

          {/* 5. invite */}
          <InviteCard offline={offline} />

          {/* 4. arcade shortcuts: box-end labels from the games cupboard */}
          <section aria-labelledby="arcade-title">
            <SectionTitle
              id="arcade-title"
              aside={
                <Link href="/arcade" className={`${textLink} text-sm font-semibold`}>
                  {ft("arcade_all")}
                </Link>
              }
            >
              {ft("arcade_title")}
            </SectionTitle>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 2xl:grid-cols-4">
              {ARCADE_TILES.filter((g) => g.shipped && g.flag === null)
                .slice(0, 4)
                .map((g) => (
                  <li key={g.kind}>
                    <Link
                      href={`/arcade#${g.kind}`}
                      className="paper-kraft on-paper flex h-full min-h-20 flex-col justify-between gap-2 p-3 text-ink no-underline"
                    >
                      <span className="block font-spine text-sm leading-5">{g.name}</span>
                      <span className="block text-sm leading-5 text-ink">
                        {g.tag} · {g.length}
                      </span>
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        </div>

        {/* whispers (right column on laptops) */}
        <div className={`lg:col-start-2 ${needs.length > 0 ? "lg:row-start-2" : "lg:row-start-1"}`}>
          <WhisperList
            items={whispers?.items ?? []}
            unread={unread}
            nextCursor={whispers?.nextCursor ?? null}
            nowMs={nowMs || serverNow().getTime()}
            offline={offline}
            summons={summonsById}
            loadingMore={loadingMore}
            onOpen={openWhisper}
            onMarkAll={() => void markAll()}
            onLoadMore={() => void loadMore()}
          />
        </div>
      </div>

      {/* the friend's sheet: everything the row doesn't show (one primary per row; the rest lives here) */}
      <Sheet
        open={sheetBond !== null}
        onOpenChange={(o) => {
          if (!o) setFriendSheet(null);
        }}
        title={sheetBond ? ft("row_sheet_title", { name: sheetBond.other.displayName }) : ""}
        description={
          sheetBond
            ? `${t("CP-CANDLE-last_together", { ago: agoDays(sheetBond.lastEventAt, nowMs, ft) })}${sheetBond.lastEventKind ? ` · ${ft(KIND_KEY[sheetBond.lastEventKind])}` : ""}`
            : undefined
        }
      >
        {sheetBond ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-bone-dim">@{sheetBond.other.handle}</p>
            <Link
              href={`/summons?new=1&with=${encodeURIComponent(sheetBond.other.handle)}`}
              aria-label={ft("summon_aria", { name: sheetBond.other.displayName })}
              aria-disabled={offline || undefined}
              tabIndex={offline ? -1 : undefined}
              className={`${linkBtn} w-full justify-start ${offline ? "pointer-events-none opacity-55" : ""}`}
            >
              <Icon name="calendar-plus" className="size-4" />
              {t("CP-PROF-summon")}
            </Link>
            <GhostButton
              block
              className="justify-start"
              icon={<Icon name="matches" className="size-4" />}
              onClick={() => {
                const id = sheetBond.id;
                setFriendSheet(null);
                void relight(id);
              }}
              disabled={offline || busyId === sheetBond.id}
              aria-label={ft("relight_aria", { name: sheetBond.other.displayName })}
            >
              {t("CP-PROF-relight")}
            </GhostButton>
            <Link
              href={`/u/${encodeURIComponent(sheetBond.other.handle)}`}
              className={`${linkBtn} w-full justify-start`}
            >
              <Icon name="info" className="size-4" />
              {ft("open_profile_of", { name: sheetBond.other.displayName })}
            </Link>
            {sheetBond.candle === "ghosting" ? (
              <GhostButton
                block
                className="justify-start"
                icon={<Icon name="ghost" className="size-4" />}
                onClick={() => {
                  setFriendSheet(null);
                  setGhostSheet(sheetBond);
                }}
              >
                {t("CP-CANDLE-send_tape")}
              </GhostButton>
            ) : null}
          </div>
        ) : null}
      </Sheet>

      <ConfirmSheet
        open={ghostSheet !== null}
        onOpenChange={(o) => {
          if (!o) setGhostSheet(null);
        }}
        title={ghostSheet ? ft("send_tape_title", { name: ghostSheet.other.displayName }) : ""}
        body={ghostSheet ? ft("send_tape_body", { name: ghostSheet.other.displayName }) : undefined}
        confirmLabel={ft("send_tape_go")}
        cancelLabel={ft("cancel")}
        onConfirm={sendTape}
      />
    </div>
  );
}
