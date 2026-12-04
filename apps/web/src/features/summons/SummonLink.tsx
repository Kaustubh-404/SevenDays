"use client";
// /s/[token] (§17.2.19, FR-SUMMON-010; spec-decisions #15): the vote screen from a WhatsApp link. Needs a session and a
// Haunt (else → /haunt/claim?next=/s/<token>). GET /api/summons/resolve maps the token to a summon for MEMBERS only;
// anyone else (or an unknown token) sees "This summon is for its members only." It never grants membership, and
// nothing here writes on load.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { SummonDto, SummonListResponse } from "@sd/contracts";
import { api } from "@/lib/api";
import { currentToken } from "@/lib/supabase/client";
import { useMe } from "@/lib/hooks/useMe";
import { useFeatureT, useT } from "@/lib/i18n";
import { EmptyState, ErrorState, PrimaryButton } from "@/components/shared";
import { summonStrings } from "./strings";
import { SummonCard } from "./SummonCard";
import { viewerTzFrom } from "./time";

type State =
  | { kind: "loading" }
  | { kind: "members_only" }
  | { kind: "error"; message: string }
  | { kind: "ready"; summon: SummonDto };

export function SummonLink({ token }: { token: string }) {
  const ft = useFeatureT(summonStrings);
  const { t } = useT();
  const router = useRouter();
  const { me } = useMe();
  const viewerTz = viewerTzFrom(me?.profile?.tz);
  const [state, setState] = useState<State>({ kind: "loading" });

  const toClaim = useCallback(
    () => router.replace(`/haunt/claim?next=${encodeURIComponent(`/s/${token}`)}`),
    [router, token],
  );

  const load = useCallback(async () => {
    if (!(await currentToken())) return toClaim();
    if (!/^[A-Za-z0-9_-]{22}$/.test(token)) return setState({ kind: "members_only" });
    const res = await api.get<{ summonId: string }>(
      `/api/summons/resolve?token=${encodeURIComponent(token)}`,
      { auth: "token" },
    );
    if (!res.ok) {
      if (res.code === "unauthenticated" || res.code === "handle_required") return toClaim();
      if (res.code === "not_found" || res.code === "invalid_request")
        return setState({ kind: "members_only" });
      return setState({
        kind: "error",
        message:
          res.code === "network"
            ? t("CP-ERR-03")
            : res.code === "rate_limited"
              ? t("CP-ERR-05")
              : t("CP-ERR-04"),
      });
    }
    const list = await api.get<SummonListResponse>("/api/summons?status=all", { auth: "token" });
    if (!list.ok)
      return setState({
        kind: "error",
        message: list.code === "network" ? t("CP-ERR-03") : t("CP-ERR-04"),
      });
    const summon = list.data.items.find((s) => s.id === res.data.summonId);
    setState(summon ? { kind: "ready", summon } : { kind: "members_only" });
  }, [t, toClaim, token]);

  useEffect(() => {
    // Read-only on load (GET has no side effects); deferred so the effect body never sets state synchronously.
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-6 lg:pt-10">
      {state.kind === "loading" ? (
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-4 py-10">
          <span className="sr-only">{ft("loading")}</span>
          <p aria-hidden="true" className="font-osd text-sm uppercase text-bone-dim">
            {ft("tracking")}
          </p>
        </div>
      ) : state.kind === "members_only" ? (
        <EmptyState
          headingLevel={2}
          title={ft("members_only")}
          body={ft("members_only_sub")}
          action={
            <PrimaryButton onClick={() => router.push("/summons")}>
              {ft("go_summons")}
            </PrimaryButton>
          }
        />
      ) : state.kind === "error" ? (
        <ErrorState
          live
          title={state.message}
          {...(state.message === t("CP-ERR-04") ? { body: t("CP-ERR-04_why") } : {})}
          action={
            <PrimaryButton
              onClick={() => {
                setState({ kind: "loading" });
                void load();
              }}
            >
              {t("CP-ERR-retry")}
            </PrimaryButton>
          }
        />
      ) : (
        <>
          <h1 className="mb-6 text-2xl text-bone">{ft("summoned_heading")}</h1>
          <SummonCard
            summon={state.summon}
            viewerTz={viewerTz}
            onChange={(s) => setState({ kind: "ready", summon: s })}
            onStale={() => void load()}
            headingLevel={2}
          />
          <div className="mt-8 flex justify-center">
            <Link
              href={`/summons#${state.summon.id}`}
              className="key key-ghost no-underline normal-case tracking-normal"
            >
              {ft("go_summons")}
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
