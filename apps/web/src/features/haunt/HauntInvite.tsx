"use client";
// /h/[token] — "Haunt me" bond invite (§17.2.13, FR-BOND-008). The page GET has no side effects; Accept is a POST.
// No Haunt yet → claim one first and come straight back (/haunt/claim?next=/h/<token>).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Ghost, Link2 } from "@/components/shared/icons";
import { COSTUME_IDS, type CostumeId, type ProfileViewResponse } from "@sd/contracts";
import { api } from "@/lib/api";
import { currentToken } from "@/lib/supabase/client";
import { refreshMe, useMe } from "@/lib/hooks/useMe";
import { track } from "@/lib/analytics";
import { sound } from "@/lib/sound";
import { useT, useFeatureT } from "@/lib/i18n";
import { CostumeAvatar } from "@/components/objects/CostumeAvatar";
import { LightPool } from "@/components/objects/LightPool";
import { ShadowPuppet } from "@/components/objects/ShadowPuppet";
import { Spine } from "@/components/objects/Spine";
import { PrimaryButton, toast, useOnline } from "@/components/shared";
import { hauntStrings } from "./strings";
import { linkBtn, primaryLinkBtn } from "./ui";

type Inviter = { handle: string; displayName: string; costumeId: string };
type View = "checking" | "live" | "expired" | "bonded" | "own" | "cant";

const asCostume = (id: string): CostumeId =>
  (COSTUME_IDS as readonly string[]).includes(id) ? (id as CostumeId) : "bedsheet_ghost";

export function HauntInvite({
  token,
  live,
  inviter,
}: {
  token: string;
  live: boolean;
  inviter: Inviter | null;
}) {
  const router = useRouter();
  const { t } = useT();
  const ft = useFeatureT(hauntStrings);
  const online = useOnline();
  const { me, loading } = useMe();
  const initial: View = !inviter ? "cant" : "checking";
  const [view, setView] = useState<View>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Read-only checks for the visitor's relation to the inviter (own link / already bonded / blocked).
  useEffect(() => {
    if (!inviter || loading) return;
    let alive = true;
    void (async () => {
      const myHandle = me?.profile?.handle ?? null;
      let next: View = live ? "live" : "expired";
      if (myHandle && myHandle === inviter.handle) next = "own";
      else if (myHandle) {
        const r = await api.get<ProfileViewResponse>(
          `/api/profile/${encodeURIComponent(inviter.handle)}`,
          { auth: "token" },
        );
        if (r.ok && r.data.kind === "bonded") next = "bonded";
        else if (!r.ok && r.status === 404) next = "cant";
      }
      if (alive) setView(next);
    })();
    return () => {
      alive = false;
    };
  }, [inviter, live, loading, me]);

  const accept = async () => {
    if (!inviter) return;
    void sound.unlock();
    const hasSession = Boolean(await currentToken());
    if (!hasSession || !me?.profile) {
      router.push(`/haunt/claim?next=${encodeURIComponent(`/h/${token}`)}`);
      return;
    }
    setBusy(true);
    setError(null);
    const r = await api.post<{ bond: { id: string; status: string } }>("/api/bonds/invite/claim", {
      token,
    });
    setBusy(false);
    if (r.ok) {
      track("bond_formed");
      sound.play("candleRelight");
      toast.success(t("CP-HAUNT-04", { handle: inviter.displayName }));
      void refreshMe();
      router.push(`/u/${encodeURIComponent(inviter.handle)}`);
      return;
    }
    switch (r.code) {
      case "bond_exists":
        setView("bonded");
        break;
      case "self_claim":
        setView("own");
        break;
      case "already_claimed":
      case "invite_expired":
        setView("expired");
        break;
      case "handle_required":
      case "unauthenticated":
        router.push(`/haunt/claim?next=${encodeURIComponent(`/h/${token}`)}`);
        break;
      case "not_found":
        setView("cant");
        break;
      default:
        setError(
          r.code === "network"
            ? t("CP-ERR-03")
            : r.code === "rate_limited"
              ? ft("rate_limited")
              : t("CP-ERR-04"),
        );
    }
  };

  const costume = inviter ? asCostume(inviter.costumeId) : "bedsheet_ghost";

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center px-4 pb-16 pt-10 text-center">
      {view === "cant" ? (
        <>
          <Ghost aria-hidden="true" className="size-12 text-bone-dim" strokeWidth={1.5} />
          <h1 className="mt-4 text-2xl text-bone">{ft("inv_cant")}</h1>
          <Link href="/" className={`${linkBtn} mt-6`}>
            {ft("inv_start")}
          </Link>
        </>
      ) : (
        <>
          {/* their costume in a pool of candlelight, its paper-cut shadow on the wall behind */}
          <LightPool
            intensity={0.8}
            spread={40}
            className="relative flex items-end justify-center pt-8"
          >
            <span aria-hidden="true" className="pointer-events-none absolute -top-4 left-1/2 ml-6">
              <ShadowPuppet costumeId={costume} flame={80} size={56} />
            </span>
            <CostumeAvatar
              costumeId={costume}
              handle={inviter?.handle ?? ""}
              size={120}
              className="relative"
            />
          </LightPool>
          {inviter ? (
            <div className="mt-5 w-full max-w-xs">
              <Spine printed title={`@${inviter.handle}`} />
            </div>
          ) : null}
          <h1 className="mt-2 text-2xl text-bone">
            {view === "own"
              ? ft("inv_own")
              : view === "bonded"
                ? ft("inv_bonded")
                : view === "expired"
                  ? ft("inv_expired")
                  : t("CP-HAUNT-invite_title", { handle: `@${inviter?.handle ?? ""}` })}
          </h1>

          {view === "live" || view === "checking" ? (
            <>
              <p className="measure mt-3 text-base text-bone-dim">{ft("inv_body")}</p>
              {!loading && !me?.profile ? (
                <p className="mt-2 text-sm text-bone-dim">{ft("inv_needs_haunt")}</p>
              ) : null}
              <PrimaryButton
                block
                className="mt-6"
                onClick={() => void accept()}
                busy={busy || view === "checking"}
                disabled={!online}
              >
                {t("CP-HAUNT-accept")}
              </PrimaryButton>
            </>
          ) : null}
          {view === "own" ? (
            <p className="mt-3 flex items-center gap-2 text-sm text-bone-dim">
              <Link2 aria-hidden="true" className="size-4" />
              {t("CP-HAUNT-03")}
            </p>
          ) : null}
          {view === "bonded" && inviter ? (
            <Link
              href={`/u/${encodeURIComponent(inviter.handle)}`}
              className={`${primaryLinkBtn} mt-6 w-full`}
            >
              {ft("inv_open_profile")}
            </Link>
          ) : null}
          {view === "expired" || view === "own" ? (
            <Link href="/haunt" className={`${linkBtn} mt-6`}>
              {ft("inv_open_haunt")}
            </Link>
          ) : null}
          <p aria-live="polite" role="status" className="mt-3 min-h-6 text-sm text-ember">
            {error}
          </p>
        </>
      )}
    </div>
  );
}
