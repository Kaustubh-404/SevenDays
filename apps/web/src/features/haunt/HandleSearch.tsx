"use client";
// /haunt/search (§17.2.12; FR-BOND-011…013, P-BOND-f): one exact @handle → 0 or 1 minimal card. No prefix
// suggestions, no autocomplete, no listing, no names. "Not found" and "blocked" look identical.
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { Icon } from "@/components/shared/Icon";
import { isHandleShapeValid, normaliseHandleInput, type SearchResponse } from "@sd/contracts";
import { api } from "@/lib/api";
import { useMe } from "@/lib/hooks/useMe";
import { track } from "@/lib/analytics";
import { useT, useFeatureT } from "@/lib/i18n";
import { EmptyState, PrimaryButton, toast, useOnline } from "@/components/shared";
import { hauntStrings } from "./strings";
import { MinimalCard } from "./MinimalCard";
import { linkBtn, primaryLinkBtn } from "./ui";

type Result = SearchResponse["result"];
type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "found"; result: Result }
  | { kind: "none" }
  | { kind: "rate" }
  | { kind: "invalid" }
  | { kind: "error"; message: string };

export function HandleSearch() {
  const { t } = useT();
  const ft = useFeatureT(hauntStrings);
  const { me, loading } = useMe();
  const online = useOnline();
  const id = useId();
  const [q, setQ] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const [requesting, setRequesting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const search = async () => {
    const h = normaliseHandleInput(q);
    if (h.length > 40 || !isHandleShapeValid(h)) {
      setState({ kind: "invalid" });
      inputRef.current?.focus();
      return;
    }
    setState({ kind: "loading" });
    const r = await api.get<SearchResponse>(`/api/search?handle=${encodeURIComponent(h)}`, {
      auth: "token",
    });
    if (r.ok) setState({ kind: "found", result: r.data.result });
    else if (r.status === 404) setState({ kind: "none" });
    else if (r.status === 429) setState({ kind: "rate" });
    else if (r.code === "invalid_handle_input" || r.code === "invalid_request")
      setState({ kind: "invalid" });
    else
      setState({ kind: "error", message: r.code === "network" ? t("CP-ERR-03") : t("CP-ERR-04") });
  };

  const request = async (result: Result) => {
    setRequesting(true);
    const r = await api.post<{ bond: { status: "pending" | "active" | "ended" } }>(
      "/api/bonds/request",
      { handle: result.handle },
    );
    setRequesting(false);
    if (!r.ok) {
      toast.error(
        r.code === "bond_exists"
          ? ft("request_failed_exists")
          : r.code === "bond_limit"
            ? ft("request_limit")
            : r.code === "rate_limited"
              ? ft("rate_limited")
              : r.code === "not_found"
                ? ft("search_none")
                : r.code === "network"
                  ? t("CP-ERR-03")
                  : t("CP-ERR-04"),
      );
      return;
    }
    const status = r.data.bond.status === "active" ? "active" : "pending";
    if (status === "active") {
      track("bond_formed");
      toast.success(t("CP-HAUNT-04", { handle: result.displayName }));
    } else toast.success(ft("request_sent_toast"));
    setState({ kind: "found", result: { ...result, bondStatus: status } });
  };

  if (loading) {
    return (
      <p role="status" className="px-4 py-10 text-center text-base text-bone-dim">
        {ft("loading")}
      </p>
    );
  }
  if (!me?.profile) {
    return (
      <div className="px-4 py-10">
        <EmptyState
          title={ft("needs_claim")}
          action={
            <Link href="/haunt/claim?next=%2Fhaunt%2Fsearch" className={primaryLinkBtn}>
              {ft("claim_cta")}
            </Link>
          }
        />
      </div>
    );
  }
  const myHandle = me.profile.handle;

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-12 pt-6">
      <h1 className="text-2xl text-bone">{ft("search_title")}</h1>
      <p id={`${id}-help`} className="measure mt-1 text-base text-bone-dim">
        {t("CP-HAUNT-05")}
      </p>

      <form
        role="search"
        className="mt-5 flex flex-col gap-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <label htmlFor={id} className="text-base font-semibold text-bone">
          {ft("search_label")}
        </label>
        <div className="flex gap-2">
          {/* the handle is written on a label (paper, ink), like the spine labels on the shelf */}
          <div className="paper on-paper flex min-h-12 min-w-0 flex-1 items-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus-dark">
            <span
              aria-hidden="true"
              className="pl-3 font-hand text-hand leading-none text-ink-soft"
            >
              @
            </span>
            <input
              ref={inputRef}
              id={id}
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              maxLength={41}
              aria-describedby={`${id}-help`}
              aria-invalid={state.kind === "invalid" || undefined}
              className="min-h-12 min-w-0 flex-1 border-0 bg-transparent px-1.5 font-hand text-hand text-ink caret-ink outline-none focus-visible:outline-none"
            />
          </div>
          <PrimaryButton
            type="submit"
            busy={state.kind === "loading"}
            disabled={!online || q.trim() === ""}
            icon={<Icon name="search" className="size-4" />}
          >
            {ft("search_btn")}
          </PrimaryButton>
        </div>
      </form>

      <div className="mt-6" aria-live="polite">
        {state.kind === "none" ? (
          <p className="light-pool flex items-center gap-3 py-4 text-base text-bone [--pool-spread:12px]">
            <Icon name="ghost" className="size-6 shrink-0 text-bone-dim" />
            {ft("search_none")}
          </p>
        ) : null}
        {state.kind === "rate" ? (
          <p className="flex items-center gap-3 py-4 text-base text-bone">
            <Icon name="alert" className="size-5 shrink-0 text-ember" />
            {ft("search_rate")}
          </p>
        ) : null}
        {state.kind === "invalid" ? (
          <p className="flex items-center gap-3 py-4 text-base text-bone">
            <Icon name="alert" className="size-5 shrink-0 text-ember" />
            {ft("search_invalid")}
          </p>
        ) : null}
        {state.kind === "error" ? (
          <p className="py-4 text-base text-bone">{state.message}</p>
        ) : null}
        {state.kind === "found" ? (
          <MinimalCard
            handle={state.result.handle}
            displayName={state.result.displayName}
            costumeId={state.result.avatar.costumeId}
          >
            {state.result.handle === myHandle ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-sm text-ink-soft">{ft("search_self")}</p>
                <Link href={`/u/${encodeURIComponent(myHandle)}`} className={linkBtn}>
                  {ft("open_profile")}
                </Link>
              </div>
            ) : state.result.bondStatus === "active" ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <Icon name="check" className="size-4" />
                  {ft("search_bonded")}
                </p>
                <Link href={`/u/${encodeURIComponent(state.result.handle)}`} className={linkBtn}>
                  {ft("open_profile")}
                </Link>
              </div>
            ) : state.result.bondStatus === "pending" ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-sm text-ink-soft">{ft("search_pending")}</p>
                <Link href={`/u/${encodeURIComponent(state.result.handle)}`} className={linkBtn}>
                  {ft("open_profile")}
                </Link>
              </div>
            ) : (
              <PrimaryButton
                onClick={() => void request(state.result)}
                busy={requesting}
                disabled={!online}
                icon={<Icon name="user-plus" className="size-4" />}
              >
                {t("CP-HAUNT-request_bond")}
              </PrimaryButton>
            )}
          </MinimalCard>
        ) : null}
      </div>
    </div>
  );
}
