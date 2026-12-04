"use client";
// /settings (§8.1, §8.10, §15.9; FR-PROF-010, FR-PRIV-009, FR-SAFE-004): device preferences, Blocked, Save your Haunt
// (identity linking to the same user id) and Delete my Haunt.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useState } from "react";
import { Ban, KeyRound, Mail, ShieldCheck, Trash2 } from "@/components/shared/icons";
import { api } from "@/lib/api";
import { currentToken, getSupa, signOutLocal } from "@/lib/supabase/client";
import { clearAllLocal } from "@/lib/ghosts";
import { refreshMe, useMe } from "@/lib/hooks/useMe";
import { useT, useFeatureT } from "@/lib/i18n";
import {
  CalmToggle,
  Chip,
  GhostButton,
  PrimaryButton,
  SoundToggle,
  toast,
  useOnline,
} from "@/components/shared";
import { hauntStrings, type HauntKey } from "./strings";
import { linkBtn, primaryLinkBtn } from "./ui";
import { formatDate } from "./util";

type Blocked = { handle: string; blockedAt: string };

/** Honest messages for identity-linking failures (Supabase auth error codes and messages). */
function linkErrorKey(
  err: { code?: string | undefined; message?: string | undefined } | null | undefined,
): HauntKey {
  const code = err?.code ?? "";
  const msg = (err?.message ?? "").toLowerCase();
  if (code === "manual_linking_disabled" || msg.includes("manual linking")) return "link_disabled";
  if (
    code === "provider_disabled" ||
    msg.includes("provider is not enabled") ||
    msg.includes("unsupported provider")
  )
    return "provider_disabled";
  if (
    code === "email_exists" ||
    code === "identity_already_exists" ||
    msg.includes("already been registered") ||
    msg.includes("already linked")
  )
    return "email_taken";
  if (
    code === "email_address_invalid" ||
    msg.includes("invalid format") ||
    (msg.includes("email address") && msg.includes("invalid"))
  )
    return "email_invalid";
  if (
    code === "email_provider_disabled" ||
    code === "signup_disabled" ||
    msg.includes("signups not allowed")
  )
    return "link_disabled";
  return "link_failed";
}

export function SettingsView() {
  const router = useRouter();
  const { t, lang, setLang } = useT();
  const ft = useFeatureT(hauntStrings);
  const online = useOnline();
  const { me, loading } = useMe();
  const uid = useId();

  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [blocked, setBlocked] = useState<Blocked[] | null>(null);
  const [blockedErr, setBlockedErr] = useState(false);
  const [unblocking, setUnblocking] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [saveBusy, setSaveBusy] = useState<"email" | "google" | null>(null);
  const [saveMsg, setSaveMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);

  const profile = me?.profile ?? null;

  const loadBlocked = useCallback(async () => {
    const r = await api.get<{ items: Blocked[] }>("/api/blocks", { auth: "token" });
    if (r.ok) {
      setBlocked(r.data.items);
      setBlockedErr(false);
    } else setBlockedErr(true);
  }, []);

  useEffect(() => {
    if (loading) return;
    void (async () => {
      const token = await currentToken();
      setHasSession(Boolean(token));
      if (token) await loadBlocked();
    })();
  }, [loading, loadBlocked]);

  // Coming back from an identity-linking redirect: surface its error honestly, then scroll to #save.
  useEffect(() => {
    if (loading) return;
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, "").replace(/^save&?/, ""));
    const code = params.get("error_code") ?? hash.get("error_code");
    const desc = params.get("error_description") ?? hash.get("error_description");
    if (code || desc) {
      const key = linkErrorKey({ code: code ?? "", message: desc ?? "" });
      queueMicrotask(() => setSaveMsg({ tone: "err", text: ft(key) }));
    }
    if (window.location.hash.startsWith("#save")) {
      window.requestAnimationFrame(() =>
        document.getElementById("save")?.scrollIntoView({ block: "start" }),
      );
    }
  }, [loading, ft]);

  const unblock = async (handle: string) => {
    setUnblocking(handle);
    const r = await api.post<{ ok: true }>(
      "/api/blocks",
      { handle, action: "unblock" },
      { auth: "token" },
    );
    setUnblocking(null);
    if (!r.ok) {
      toast.error(r.code === "network" ? t("CP-ERR-03") : t("CP-ERR-04"));
      return;
    }
    toast(ft("unblocked_toast"));
    setBlocked((cur) => (cur ? cur.filter((b) => b.handle !== handle) : cur));
  };

  const linkEmail = async () => {
    const e = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
      setSaveMsg({ tone: "err", text: ft("email_invalid") });
      return;
    }
    setSaveBusy("email");
    setSaveMsg(null);
    // identity linking keeps the same user id: nothing moves, nothing is lost (FR-PROF-010)
    const { error } = await (await getSupa()).auth.updateUser(
      { email: e },
      { emailRedirectTo: `${window.location.origin}/settings#save` },
    );
    setSaveBusy(null);
    if (error) {
      setSaveMsg({ tone: "err", text: ft(linkErrorKey(error)) });
      return;
    }
    setSaveMsg({ tone: "ok", text: ft("email_sent", { email: e }) });
  };

  const linkGoogle = async () => {
    setSaveBusy("google");
    setSaveMsg(null);
    const { error } = await (await getSupa()).auth.linkIdentity({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/settings#save` },
    });
    setSaveBusy(null);
    if (error) setSaveMsg({ tone: "err", text: ft(linkErrorKey(error)) });
  };

  const deleteHaunt = async () => {
    if (confirmText !== "DELETE") return;
    setDeleting(true);
    setDeleteErr(null);
    const r = await api.del<{ ok: true }>("/api/profile", { confirm: "DELETE" }, { auth: "token" });
    if (!r.ok) {
      setDeleting(false);
      setDeleteErr(r.code === "network" ? t("CP-ERR-03") : ft("delete_failed"));
      return;
    }
    try {
      await clearAllLocal();
    } catch {
      /* nothing local to clear */
    }
    try {
      sessionStorage.clear();
    } catch {
      /* ignore */
    }
    await signOutLocal();
    await refreshMe();
    setDeleting(false);
    setDeleted(true);
    window.setTimeout(() => router.replace("/"), 4000);
  };

  if (deleted) {
    return (
      <section className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-16 text-center">
        <div role="status">
          <h1 className="text-2xl text-bone">{t("CP-PROF-deleted")}</h1>
        </div>
        <Link href="/" className={primaryLinkBtn}>
          {ft("go_home")}
        </Link>
      </section>
    );
  }

  // Each section sits in its own pool of light on the void (no bordered cards); deleting is a paper slip.
  const card = "light-pool flex flex-col py-2 [--pool-spread:12px]";

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pb-16 pt-6">
      <h1 className="text-2xl text-bone">{ft("settings_title")}</h1>

      <section aria-labelledby={`${uid}-device`} className={card}>
        <h2 id={`${uid}-device`} className="mb-2 text-xl font-bold [font-stretch:87.5%] text-bone">
          {ft("device_title")}
        </h2>
        <div className="flex flex-col gap-1">
          <CalmToggle />
          <SoundToggle />
        </div>
        <fieldset className="mt-3 flex flex-col gap-2">
          <legend className="mb-2 text-base text-bone">{ft("lang_label")}</legend>
          <div className="flex flex-wrap gap-2">
            {(["en", "hinglish", "hi"] as const).map((l) => (
              <Chip
                key={l}
                selected={lang === l}
                onClick={() => setLang(l)}
                {...(l === "hi" ? { lang: "hi" } : {})}
              >
                {l === "en" ? "English" : l === "hinglish" ? "Hinglish" : "हिन्दी"}
              </Chip>
            ))}
          </div>
        </fieldset>
      </section>

      {loading || hasSession === null ? (
        <p role="status" className="text-base text-bone-dim">
          {ft("loading")}
        </p>
      ) : !hasSession ? (
        <p className="light-pool py-4 text-base text-bone-dim [--pool-spread:12px]">
          {ft("no_session")}
        </p>
      ) : (
        <>
          {profile ? (
            <section id="save" aria-labelledby={`${uid}-save`} className={`${card} scroll-mt-20`}>
              <h2
                id={`${uid}-save`}
                className="flex items-center gap-2 text-xl font-bold [font-stretch:87.5%] text-bone"
              >
                <KeyRound aria-hidden="true" className="size-5 text-lantern" />
                {t("CP-PROF-save")}
              </h2>
              {profile.saved ? (
                <p className="mt-2 flex items-start gap-2 text-base text-bone">
                  <ShieldCheck aria-hidden="true" className="mt-1 size-4 shrink-0" />
                  {ft("save_done")}
                </p>
              ) : (
                <>
                  <p className="measure mt-1 text-sm text-bone-dim">{ft("save_body")}</p>
                  <p className="mt-1 text-sm text-bone">{t("CP-PROF-05")}</p>
                  <form
                    className="mt-4 flex flex-col gap-2"
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      void linkEmail();
                    }}
                  >
                    <label htmlFor={`${uid}-email`} className="text-base font-semibold text-bone">
                      {ft("email_label")}
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id={`${uid}-email`}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="min-h-12 min-w-0 flex-1 px-3 text-base"
                      />
                      <PrimaryButton
                        type="submit"
                        busy={saveBusy === "email"}
                        disabled={!online || saveBusy !== null}
                        icon={<Mail className="size-4" />}
                      >
                        {ft("email_send")}
                      </PrimaryButton>
                    </div>
                  </form>
                  <GhostButton
                    className="mt-3"
                    onClick={() => void linkGoogle()}
                    busy={saveBusy === "google"}
                    disabled={!online || saveBusy !== null}
                  >
                    {ft("google_btn")}
                  </GhostButton>
                </>
              )}
              <p
                role="status"
                aria-live="polite"
                className={`mt-3 text-sm ${saveMsg?.tone === "err" ? "text-ember" : "text-bone"}`}
              >
                {saveMsg?.text ?? ""}
              </p>
            </section>
          ) : (
            <section className={card}>
              <p className="text-base text-bone-dim">{ft("needs_claim")}</p>
              <Link href="/haunt/claim" className={`${primaryLinkBtn} mt-3`}>
                {ft("claim_cta")}
              </Link>
            </section>
          )}

          <section aria-labelledby={`${uid}-blocked`} className={card}>
            <h2
              id={`${uid}-blocked`}
              className="flex items-center gap-2 text-xl font-bold [font-stretch:87.5%] text-bone"
            >
              <Ban aria-hidden="true" className="size-5 text-bone-dim" />
              {ft("blocked_title")}
            </h2>
            <p className="mt-1 text-sm text-bone-dim">{ft("blocked_note")}</p>
            {blockedErr ? (
              <div className="mt-3 flex items-center gap-3">
                <p className="text-sm text-bone">{t("CP-ERR-04")}</p>
                <GhostButton onClick={() => void loadBlocked()}>{ft("retry")}</GhostButton>
              </div>
            ) : blocked === null ? (
              <p className="mt-3 text-sm text-bone-dim">{ft("loading")}</p>
            ) : blocked.length === 0 ? (
              <p className="mt-3 text-sm text-bone-dim">{ft("blocked_empty")}</p>
            ) : (
              <ul className="mt-3 flex flex-col divide-y divide-bone-dim/25">
                {blocked.map((b) => (
                  <li key={b.handle} className="flex items-center gap-3 px-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base text-bone">@{b.handle}</span>
                      <span className="block text-xs text-bone-dim">
                        {formatDate(b.blockedAt, lang)}
                      </span>
                    </span>
                    <GhostButton
                      onClick={() => void unblock(b.handle)}
                      busy={unblocking === b.handle}
                      disabled={!online}
                      aria-label={ft("unblock_aria", { handle: b.handle })}
                    >
                      {ft("unblock")}
                    </GhostButton>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {profile ? (
            <section
              aria-labelledby={`${uid}-delete`}
              className="paper on-paper mt-6 p-4 text-ink md:p-6"
            >
              <h2
                id={`${uid}-delete`}
                className="flex items-center gap-2 text-xl font-bold [font-stretch:87.5%] text-ink"
              >
                <Trash2 aria-hidden="true" className="size-5 text-stamp-red" />
                {t("CP-PROF-delete")}
              </h2>
              <p className="measure mt-1 text-base text-ink">{t("CP-PRIV-03")}</p>
              <form
                className="mt-4 flex flex-col gap-2"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  void deleteHaunt();
                }}
              >
                <label htmlFor={`${uid}-confirm`} className="text-sm font-semibold text-ink">
                  {ft("delete_type")}
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id={`${uid}-confirm`}
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    className="min-h-12 min-w-0 flex-1 px-3 font-spine text-lg tracking-[0.2em]"
                  />
                  <GhostButton
                    type="submit"
                    busy={deleting}
                    disabled={confirmText !== "DELETE" || !online}
                    className="text-bone"
                  >
                    {ft("delete_btn")}
                  </GhostButton>
                </div>
                {deleteErr ? (
                  <p role="alert" className="text-sm font-semibold text-ink">
                    {deleteErr}
                  </p>
                ) : null}
              </form>
            </section>
          ) : null}
        </>
      )}

      <Link href="/about#privacy" className={`${linkBtn} self-start`}>
        {ft("privacy_link")}
      </Link>
    </div>
  );
}
