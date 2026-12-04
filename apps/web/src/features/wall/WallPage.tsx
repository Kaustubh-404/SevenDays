"use client";
// /wall — Memory Wall (§17.2.16; FR-WALL-005…011; ui-brief §6 /wall). Friends-only feed, newest first, 20 per page with
// "Load more", no ranking and no counts. The prints hang from jute strings (2 per string on phones, 4 on laptops) with
// a candle pool top-left; loading is the OSD "TRACKING…", the empty wall is an empty string with pegs. Offline: the last 20 this phone saw (lib/ghosts hauntCache) behind a banner. Deep link
// /wall#<id> scrolls to and highlights that Polaroid. No Haunt → /haunt/claim?next=/wall.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, WifiOff } from "@/components/shared/icons";
import { Candle } from "@/components/objects/Candle";
import { LightPool } from "@/components/objects/LightPool";
import type { PolaroidDto, WallResponse } from "@sd/contracts";
import { api } from "@/lib/api";
import { cacheHaunt, cachedHaunt } from "@/lib/ghosts";
import { getCalm } from "@/lib/prefs";
import { useFeatureT, useT } from "@/lib/i18n";
import { EmptyState, ErrorState, GhostButton, PrimaryButton } from "@/components/shared";
import { PolaroidCard } from "@/components/wall/PolaroidCard";
import { wallStrings } from "./strings";
import { EmptyString, StringSegment, Strings, usePrintsPerString } from "./WallStrings";

const CACHE_KEY = "wall";
const MAX_DEEP_LINK_PAGES = 4;

type Status = "loading" | "ready" | "offline" | "error";

export function WallPage() {
  const ft = useFeatureT(wallStrings);
  const { t } = useT();
  const router = useRouter();
  const [items, setItems] = useState<PolaroidDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const per = usePrintsPerString();
  const itemsRef = useRef<PolaroidDto[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const fetchPage = useCallback(
    (after: string | null) =>
      api.get<WallResponse>(`/api/wall${after ? `?cursor=${encodeURIComponent(after)}` : ""}`, {
        auth: "token",
      }),
    [],
  );

  /** Load from the top until at least `minCount` items (keeps "Load more" pages after a change) or the end. */
  const load = useCallback(
    async (minCount = 0): Promise<{ items: PolaroidDto[]; cursor: string | null } | null> => {
      let all: PolaroidDto[] = [];
      let next: string | null = null;
      let first = true;
      do {
        const r = await fetchPage(next);
        if (!r.ok) {
          if (r.code === "unauthenticated" || r.code === "handle_required") {
            router.replace(`/haunt/claim?next=${encodeURIComponent("/wall")}`);
            return null;
          }
          if (!first) break; // keep what we have
          if (r.code === "network") {
            const cached = await cachedHaunt(CACHE_KEY).catch(() => null);
            const payload = cached?.payload as { items?: PolaroidDto[] } | undefined;
            if (payload?.items?.length) {
              setItems(payload.items);
              setCursor(null);
              setStatus("offline");
              return { items: payload.items, cursor: null };
            }
            setError(t("CP-ERR-03"));
          } else {
            setError(
              r.code === "rate_limited"
                ? t("CP-ERR-05")
                : r.code === "privacy_block"
                  ? r.message
                  : t("CP-ERR-04"),
            );
          }
          setStatus("error");
          return null;
        }
        if (first) void cacheHaunt(CACHE_KEY, { items: r.data.items.slice(0, 20) }).catch(() => {});
        first = false;
        all = [...all, ...r.data.items.filter((x) => !all.some((y) => y.id === x.id))];
        next = r.data.nextCursor;
      } while (next && all.length < minCount);
      setItems(all);
      setCursor(next);
      setStatus("ready");
      setError(null);
      return { items: all, cursor: next };
    },
    [fetchPage, router, t],
  );

  const scrollTo = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (!el) return false;
    el.scrollIntoView({ block: "center", behavior: getCalm() ? "auto" : "smooth" });
    setHighlight(id);
    window.setTimeout(() => setHighlight((h) => (h === id ? null : h)), 3200);
    el.focus({ preventScroll: true });
    return true;
  }, []);

  /** Deep link: find #<id>, paging forward a few times if it isn't on the first page. */
  const followHash = useCallback(
    async (start: { items: PolaroidDto[]; cursor: string | null }) => {
      const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
      if (!id) return;
      let { items: list, cursor: next } = start;
      for (let i = 0; i < MAX_DEEP_LINK_PAGES && !list.some((x) => x.id === id) && next; i++) {
        const r = await fetchPage(next);
        if (!r.ok) break;
        list = [...list, ...r.data.items.filter((x) => !list.some((y) => y.id === x.id))];
        next = r.data.nextCursor;
        setItems(list);
        setCursor(next);
      }
      if (list.some((x) => x.id === id))
        requestAnimationFrame(() => requestAnimationFrame(() => scrollTo(id)));
    },
    [fetchPage, scrollTo],
  );

  useEffect(() => {
    let live = true;
    const start = window.setTimeout(() => {
      void load().then((res) => {
        if (live && res) void followHash(res);
      });
    }, 0);
    const onHash = () => void followHash({ items: itemsRef.current, cursor: null });
    window.addEventListener("hashchange", onHash);
    return () => {
      live = false;
      window.clearTimeout(start);
      window.removeEventListener("hashchange", onHash);
    };
  }, [load, followHash]);

  async function loadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    const r = await fetchPage(cursor);
    setLoadingMore(false);
    if (!r.ok) return setMoreError(r.code === "network" ? t("CP-ERR-03") : t("CP-ERR-04"));
    setItems((cur) => [...cur, ...r.data.items.filter((x) => !cur.some((y) => y.id === x.id))]);
    setCursor(r.data.nextCursor);
  }

  const onChanged = useCallback(() => {
    // Let the card's own feedback show first, then re-read the same depth (a block removes all their Polaroids).
    window.setTimeout(() => void load(itemsRef.current.length), 1200);
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-40 pt-4 lg:px-8 lg:pb-16 lg:pt-8">
      <header className="mb-10 flex items-end justify-between gap-4">
        <div className="flex items-end gap-4">
          {/* The one candle that lights the wall (top-left): it is what the prints are seen by. */}
          <LightPool intensity={0.9} spread={56} className="shrink-0">
            <Candle flame={82} band="lit" size="sm" decorative />
          </LightPool>
          <div>
            <h1 className="text-2xl text-bone">{ft("title")}</h1>
            <p className="measure mt-1 text-sm text-bone-dim">{ft("subtitle")}</p>
          </div>
        </div>
        <div className="hidden lg:block">
          <PrimaryButton
            onClick={() => router.push("/wall/new")}
            icon={<Plus className="size-5" />}
          >
            {t("CP-WALL-02")}
          </PrimaryButton>
        </div>
      </header>

      {status === "offline" ? (
        <p
          role="status"
          className="paper on-paper mb-8 flex max-w-xl items-start gap-2 px-4 py-3 text-sm text-ink"
        >
          <WifiOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{t("CP-OFFLINE-wall")}</span>
        </p>
      ) : null}

      {status === "loading" ? (
        <div role="status" aria-live="polite" className="flex flex-col items-start gap-6">
          <span className="sr-only">{ft("loading")}</span>
          <p aria-hidden="true" className="font-osd text-sm uppercase text-bone-dim">
            {ft("tracking")}
          </p>
          <EmptyString pegs={per} />
        </div>
      ) : status === "error" ? (
        <ErrorState
          live
          title={error ?? t("CP-ERR-04")}
          {...(!error || error === t("CP-ERR-04") ? { body: t("CP-ERR-04_why") } : {})}
          action={
            <PrimaryButton
              onClick={() => {
                setStatus("loading");
                void load();
              }}
            >
              {t("CP-ERR-retry")}
            </PrimaryButton>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<EmptyString pegs={3} />}
          title={t("CP-WALL-01")}
          action={
            <PrimaryButton
              onClick={() => router.push("/wall/new")}
              icon={<Plus className="size-5" />}
            >
              {t("CP-WALL-02")}
            </PrimaryButton>
          }
        />
      ) : (
        <>
          <Strings per={per} label={ft("title")}>
            {items.map((p) => (
              <li
                key={p.id}
                id={p.id}
                tabIndex={-1}
                className={`relative min-w-0 scroll-mt-24 pt-3 outline-none ${highlight === p.id ? "light-pool" : ""}`}
                style={
                  highlight === p.id
                    ? { ["--pool-i" as string]: 1, ["--pool-spread" as string]: "24px" }
                    : undefined
                }
              >
                <StringSegment />
                <PolaroidCard polaroid={p} onChanged={onChanged} />
              </li>
            ))}
          </Strings>
          <div className="mt-12 flex flex-col items-center gap-2">
            {cursor ? (
              <GhostButton busy={loadingMore} onClick={() => void loadMore()}>
                {loadingMore ? ft("loading") : ft("load_more")}
              </GhostButton>
            ) : status === "ready" ? (
              <p className="text-sm text-bone-dim">{ft("end")}</p>
            ) : null}
            <p role="status" className="text-sm text-lantern empty:hidden">
              {moreError ?? ""}
            </p>
          </div>
        </>
      )}

      <Link
        href="/wall/new"
        aria-label={ft("post_new")}
        className="key key-lantern fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-20 size-14 p-0 no-underline lg:hidden"
      >
        <Plus aria-hidden="true" className="size-7" strokeWidth={2.5} />
      </Link>
    </div>
  );
}
