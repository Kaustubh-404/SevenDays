"use client";
// /summons (§17.2.18; FR-SUMMON-001…009): tabs Rising (open) / Happening (confirmed, upcoming) / Past, a SummonCard per
// plan, "+ Summon" (also ?new=1, with ?with=<handle> preselected), deep link /summons#<id>. The rise groan is muted
// by default; a switch here opts in (prefs summonSound). No Haunt → /haunt/claim?next=/summons.
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { Bell, BellOff, Plus } from "@/components/shared/icons";
import type { SummonDto, SummonListResponse } from "@sd/contracts";
import { api } from "@/lib/api";
import { serverNow } from "@/lib/clock";
import { useMe } from "@/lib/hooks/useMe";
import { getCalm } from "@/lib/prefs";
import { sound } from "@/lib/sound";
import { useFeatureT, useT } from "@/lib/i18n";
import { EmptyState, ErrorState, PrimaryButton, Switch, toast } from "@/components/shared";
import { useActiveBonds } from "@/features/wall/useActiveBonds";
import { summonStrings } from "./strings";
import { SummonCard } from "./SummonCard";
import { SummonComposer } from "./SummonComposer";
import { viewerTzFrom } from "./time";

type Tab = "rising" | "happening" | "past";
const STATUS: Record<Tab, "open" | "confirmed" | "past"> = {
  rising: "open",
  happening: "confirmed",
  past: "past",
};

/** Which tab a summon belongs to (mirrors the server's status filter). */
function tabOf(s: SummonDto, now: Date): Tab {
  if (s.status === "open") return "rising";
  if (s.status === "confirmed") {
    const start = s.options.find((o) => o.id === s.confirmedOptionId)?.startsAt ?? "";
    return start > now.toISOString() ? "happening" : "past";
  }
  return "past";
}

type TabState = { items: SummonDto[] | null; error: string | null };
const EMPTY: Record<Tab, TabState> = {
  rising: { items: null, error: null },
  happening: { items: null, error: null },
  past: { items: null, error: null },
};

export function SummonsPage() {
  const ft = useFeatureT(summonStrings);
  const { t } = useT();
  const router = useRouter();
  const params = useSearchParams();
  const { me } = useMe();
  const viewerTz = viewerTzFrom(me?.profile?.tz);
  const { bonds, needsHandle } = useActiveBonds();
  const [tab, setTab] = useState<Tab>("rising");
  const [data, setData] = useState<Record<Tab, TabState>>(EMPTY);
  const [composerOpen, setComposerOpen] = useState(
    params?.get("new") === "1" || Boolean(params?.get("with")),
  );
  const [highlight, setHighlight] = useState<string | null>(null);
  const groaned = useRef(false);
  const summonSound = useSyncExternalStore(
    sound.subscribe,
    () => sound.isSummonEnabled(),
    () => false,
  );

  const toClaim = useCallback(
    () => router.replace(`/haunt/claim?next=${encodeURIComponent("/summons")}`),
    [router],
  );

  const loadTab = useCallback(
    async (which: Tab) => {
      const r = await api.get<SummonListResponse>(`/api/summons?status=${STATUS[which]}`, {
        auth: "token",
      });
      if (!r.ok) {
        if (r.code === "unauthenticated" || r.code === "handle_required") return toClaim();
        const error =
          r.code === "network"
            ? t("CP-ERR-03")
            : r.code === "rate_limited"
              ? t("CP-ERR-05")
              : t("CP-ERR-04");
        return setData((d) => ({ ...d, [which]: { items: d[which].items, error } }));
      }
      setData((d) => ({ ...d, [which]: { items: r.data.items, error: null } }));
      // A risen zombie plan groans once per visit — only if the player opted in (muted by default, §17.7).
      if (which === "rising" && !groaned.current && r.data.items.some((s) => s.riseCount >= 1)) {
        groaned.current = true;
        sound.play("summonRise");
      }
    },
    [t, toClaim],
  );

  const scrollTo = useCallback((id: string) => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = document.getElementById(id);
        if (!el) return;
        el.scrollIntoView({ block: "center", behavior: getCalm() ? "auto" : "smooth" });
        el.focus({ preventScroll: true });
        setHighlight(id);
        window.setTimeout(() => setHighlight((h) => (h === id ? null : h)), 3200);
      }),
    );
  }, []);

  /** Honour #<id>: find which tab holds it, show that tab, scroll to and highlight the card. */
  const followHash = useCallback(async (): Promise<boolean> => {
    const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
    if (!id) return false;
    const r = await api.get<SummonListResponse>("/api/summons?status=all", { auth: "token" });
    if (!r.ok && (r.code === "unauthenticated" || r.code === "handle_required")) {
      toClaim();
      return true;
    }
    const found = r.ok ? r.data.items.find((s) => s.id === id) : undefined;
    if (!found) return false;
    const which = tabOf(found, serverNow());
    setTab(which);
    await loadTab(which);
    scrollTo(id);
    return true;
  }, [loadTab, scrollTo, toClaim]);

  // First load: the #<id> tab, else Rising. Later hash changes (a whisper link while here) follow too.
  useEffect(() => {
    const start = window.setTimeout(() => {
      void followHash().then((handled) => {
        if (!handled) void loadTab("rising");
      });
    }, 0);
    const onHash = () => void followHash();
    window.addEventListener("hashchange", onHash);
    return () => {
      window.clearTimeout(start);
      window.removeEventListener("hashchange", onHash);
    };
  }, [followHash, loadTab]);

  useEffect(() => {
    if (needsHandle) toClaim();
  }, [needsHandle, toClaim]);

  function onTab(next: string) {
    const which = next as Tab;
    setTab(which);
    if (data[which].items === null) void loadTab(which);
  }

  function replace(next: SummonDto) {
    setData((d) => {
      const out = { ...d };
      for (const k of Object.keys(out) as Tab[]) {
        const items = out[k].items;
        if (items?.some((s) => s.id === next.id))
          out[k] = { ...out[k], items: items.map((s) => (s.id === next.id ? next : s)) };
      }
      return out;
    });
  }

  function onCreated(s: SummonDto) {
    setComposerOpen(false);
    toast.success(ft("created"));
    setTab("rising");
    setData((d) => ({
      ...d,
      rising: { items: [s, ...(d.rising.items ?? []).filter((x) => x.id !== s.id)], error: null },
    }));
    if (params?.get("new") || params?.get("with")) router.replace("/summons");
    scrollTo(s.id);
  }

  function onComposerOpen(open: boolean) {
    setComposerOpen(open);
    if (!open && (params?.get("new") || params?.get("with"))) router.replace("/summons");
  }

  const tabs: { id: Tab; label: string; empty: string }[] = [
    { id: "rising", label: t("CP-SUMMON-tab_rising"), empty: t("CP-SUMMON-01") },
    { id: "happening", label: t("CP-SUMMON-tab_happening"), empty: ft("empty_happening") },
    { id: "past", label: t("CP-SUMMON-tab_past"), empty: ft("empty_past") },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-4 lg:px-8 lg:pt-8">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl text-bone">{ft("title")}</h1>
          <p className="measure mt-1 text-sm text-bone-dim">{ft("subtitle")}</p>
        </div>
        <PrimaryButton onClick={() => setComposerOpen(true)} icon={<Plus className="size-5" />}>
          {t("CP-SUMMON-new").replace(/^\+\s*/, "")}
        </PrimaryButton>
      </header>

      <button
        type="button"
        role="switch"
        aria-checked={summonSound}
        onClick={() => {
          void sound.unlock();
          sound.setSummonEnabled(!summonSound);
        }}
        className="mb-4 flex min-h-11 w-full items-center gap-3 rounded-paper px-3 py-2 text-left text-bone hover-fine:bg-surface-2"
      >
        {summonSound ? (
          <Bell aria-hidden="true" className="size-5 shrink-0 text-lantern" />
        ) : (
          <BellOff aria-hidden="true" className="size-5 shrink-0 text-bone-dim" />
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm">{ft("groan_label")}</span>
          <span className="text-xs text-bone-dim">{ft("groan_desc")}</span>
        </span>
        <Switch on={summonSound} />
      </button>

      <Tabs.Root value={tab} onValueChange={onTab}>
        <Tabs.List
          aria-label={ft("title")}
          className="mb-6 grid grid-cols-3 gap-1 rounded-key bg-surface p-1"
        >
          {tabs.map((x) => (
            <Tabs.Trigger
              key={x.id}
              value={x.id}
              className="key key-ghost min-h-11 px-2 text-sm normal-case tracking-normal data-[state=active]:bg-lantern data-[state=active]:font-bold data-[state=active]:text-ink"
            >
              {x.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {tabs.map((x) => {
          const st = data[x.id];
          return (
            <Tabs.Content key={x.id} value={x.id} className="outline-none">
              {st.error && !st.items ? (
                <ErrorState
                  live
                  title={st.error}
                  {...(st.error === t("CP-ERR-04") ? { body: t("CP-ERR-04_why") } : {})}
                  action={
                    <PrimaryButton onClick={() => void loadTab(x.id)}>
                      {t("CP-ERR-retry")}
                    </PrimaryButton>
                  }
                />
              ) : st.items === null ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex flex-col items-center gap-4 py-10"
                >
                  <span className="sr-only">{ft("loading")}</span>
                  <p aria-hidden="true" className="font-osd text-sm uppercase text-bone-dim">
                    {ft("tracking")}
                  </p>
                </div>
              ) : st.items.length === 0 ? (
                <EmptyState
                  title={x.empty}
                  {...(x.id === "rising"
                    ? {
                        action: (
                          <PrimaryButton
                            onClick={() => setComposerOpen(true)}
                            icon={<Plus className="size-5" />}
                          >
                            {t("CP-SUMMON-new").replace(/^\+\s*/, "")}
                          </PrimaryButton>
                        ),
                      }
                    : {})}
                />
              ) : (
                <ul className="flex list-none flex-col gap-12 p-0">
                  {st.items.map((s, i) => (
                    <li key={s.id}>
                      <SummonCard
                        summon={s}
                        viewerTz={viewerTz}
                        onChange={replace}
                        onStale={() => void loadTab(x.id)}
                        highlight={highlight === s.id}
                        headingLevel={2}
                        plain={i > 0}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {st.error && st.items ? (
                <p role="status" className="mt-3 text-sm text-lantern">
                  {st.error}
                </p>
              ) : null}
            </Tabs.Content>
          );
        })}
      </Tabs.Root>

      <SummonComposer
        open={composerOpen}
        onOpenChange={onComposerOpen}
        bonds={bonds}
        viewerTz={viewerTz}
        preselect={params?.get("with") ?? null}
        onCreated={onCreated}
      />
    </div>
  );
}
