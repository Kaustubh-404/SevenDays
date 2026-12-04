"use client";
// "Start a tape" (FR-CURSE-008, §13.2 POST /api/curse/root): 18+ confirm (once per device), then a root node.
// Used on `/`, on a used/expired link (`fromUsedInvite`, counted as orphan_restart), and on the forgiven/broken
// screens, and as **Curse a real friend** at the end of /demo (FR-DEMO-005; `openIfCursed` sends a visitor whose real
// tape is already running straight to it). Rate limited to 1 root per 24 h: shows when the next one is available
// (`/api/me` rootAvailableAt).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type Ref } from "react";
import type { NodeResponse } from "@sd/contracts";
import { GhostButton, PrimaryButton } from "@/components/shared";
import { api, newId } from "@/lib/api";
import { addLocalNodeId } from "@/lib/ghosts";
import { refreshMe } from "@/lib/hooks/useMe";
import { useFeatureT, useT } from "@/lib/i18n";
import { sound } from "@/lib/sound";
import { formatWhen, markFlow, rememberAgeOk, useDeviceAgeOk } from "./local";
import { CURSE_STRINGS } from "./strings";
import { AgeCheckbox, StatusLine, useErrorText } from "./ui";

export function StartTapeButton({
  label,
  fromUsedInvite = false,
  rootAvailableAt = null,
  variant = "primary",
  disabled = false,
  openIfCursed = false,
  buttonRef,
  testId,
}: {
  label: string;
  fromUsedInvite?: boolean;
  rootAvailableAt?: string | null;
  variant?: "primary" | "ghost";
  disabled?: boolean;
  /** On `already_cursed`, go to /curse instead of offering a link to it. */
  openIfCursed?: boolean;
  buttonRef?: Ref<HTMLButtonElement> | undefined;
  testId?: string;
}) {
  const router = useRouter();
  const { t, lang } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const errorText = useErrorText();
  const deviceAge = useDeviceAgeOk();
  const [age, setAge] = useState<boolean | null>(null);
  const ageChecked = age ?? deviceAge;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cursedElsewhere, setCursedElsewhere] = useState(false);
  const [nextAt, setNextAt] = useState<string | null>(null);
  const [ageError, setAgeError] = useState<string | null>(null);
  const intent = useRef<string | null>(null);
  const ageRef = useRef<HTMLInputElement>(null);

  const waitUntil = nextAt ?? rootAvailableAt;

  async function start() {
    if (!ageChecked) {
      setAsking(true);
      setAgeError(t("CP-SAFE-age_required"));
      ageRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    setAgeError(null);
    intent.current ??= newId();
    const r = await api.post<NodeResponse>("/api/curse/root", {
      ageOk: true,
      cityOptIn: false,
      fromUsedInvite,
      clientEventId: intent.current,
    });
    if (r.ok) {
      intent.current = null;
      rememberAgeOk();
      await addLocalNodeId(r.data.node.id);
      markFlow(r.data.node.id);
      await refreshMe();
      router.push("/curse");
      return;
    }
    setBusy(false);
    if (r.code !== "network") intent.current = null;
    if (r.code === "rate_limited") {
      const me = await refreshMe();
      setNextAt(me?.rootAvailableAt ?? null);
      if (!me?.rootAvailableAt) setError(t("CP-ERR-05"));
      return;
    }
    if (r.code === "already_cursed") {
      if (openIfCursed) {
        setBusy(true);
        await refreshMe();
        router.push("/curse");
        return;
      }
      setCursedElsewhere(true);
    }
    if (r.code === "age_required") {
      setAsking(true);
      setAgeError(t("CP-SAFE-age_required"));
      return;
    }
    setError(errorText(r));
  }

  function onMain() {
    // Inserting a tape: the clunk (sound unlocks inside the tap, §17.7).
    void sound.unlock();
    sound.play("cassetteClunk");
    // (the age ask, when needed, appears on a paper slip in place of the key)
    if (!ageChecked) {
      setAsking(true);
      return;
    }
    void start();
  }

  const Btn = variant === "primary" ? PrimaryButton : GhostButton;
  const blocked = Boolean(waitUntil);

  return (
    <div className="flex flex-col gap-3">
      {asking && !blocked ? (
        <div className="paper-card on-paper flex flex-col gap-3 px-4 py-4">
          <AgeCheckbox
            checked={ageChecked}
            onChange={(v) => {
              setAge(v);
              if (v) setAgeError(null);
            }}
            error={ageError}
            hint={ft("age_hint")}
            inputRef={ageRef}
            tone="paper"
          />
          <PrimaryButton block busy={busy} onClick={() => void start()}>
            {ft("home_start_confirm")}
          </PrimaryButton>
        </div>
      ) : (
        <Btn
          ref={buttonRef}
          block
          busy={busy}
          disabled={disabled || blocked}
          onClick={onMain}
          data-testid={testId}
        >
          {label}
        </Btn>
      )}
      <StatusLine tone={error ? "warn" : "static"}>
        {blocked && waitUntil
          ? ft("root_rate_limited", { time: formatWhen(waitUntil, lang) })
          : error}
      </StatusLine>
      {cursedElsewhere ? (
        <Link href="/curse" className="ink-link text-sm text-bone">
          {ft("tape_go_mine")}
        </Link>
      ) : null}
    </div>
  );
}
