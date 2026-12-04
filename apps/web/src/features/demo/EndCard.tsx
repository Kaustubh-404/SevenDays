"use client";
// The end of the screener (ui-brief §6 /demo, FR-DEMO-005): a RentalSlip with two stamp boxes.
// - **Curse a real friend** starts a real tape exactly as `features/curse/StartTapeButton` does (same request, same
//   18+ once-per-device ask, same rate-limit and already-cursed handling): POST /api/curse/root → /curse. The server
//   retires this run's demo node if it is still running; a visitor whose real tape is already running is taken to it.
//   It is re-composed here only because the commit has to be a StampBox on the slip.
// - **Behind the tape** opens the existing privacy drawer.
import { useRouter } from "next/navigation";
import { useRef, useState, type Ref } from "react";
import type { NodeResponse } from "@sd/contracts";
import { RentalSlip, StampBox } from "@/components/objects";
import { PrimaryButton } from "@/components/shared";
import { BehindTheTape } from "@/components/about/BehindTheTape";
import { api, newId } from "@/lib/api";
import { addLocalNodeId } from "@/lib/ghosts";
import { refreshMe } from "@/lib/hooks/useMe";
import { useFeatureT, useT } from "@/lib/i18n";
import { sound } from "@/lib/sound";
import { formatWhen, markFlow, rememberAgeOk, useDeviceAgeOk } from "@/features/curse/local";
import { CURSE_STRINGS } from "@/features/curse/strings";
import { AgeCheckbox, StatusLine, useErrorText } from "@/features/curse/ui";
import { demoStrings } from "./strings";

export function EndCard({
  ctaRef,
  className,
}: {
  ctaRef?: Ref<HTMLButtonElement> | undefined;
  className?: string;
}) {
  const router = useRouter();
  const { t, lang } = useT();
  const ft = useFeatureT(demoStrings);
  const ct = useFeatureT(CURSE_STRINGS);
  const errorText = useErrorText();
  const deviceAge = useDeviceAgeOk();
  const [age, setAge] = useState<boolean | null>(null);
  const ageChecked = age ?? deviceAge;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ageError, setAgeError] = useState<string | null>(null);
  const [nextAt, setNextAt] = useState<string | null>(null);
  const [stampKey, setStampKey] = useState(0);
  const intent = useRef<string | null>(null);
  const ageRef = useRef<HTMLInputElement>(null);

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
      fromUsedInvite: false,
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
    setStampKey((k) => k + 1);
    if (r.code !== "network") intent.current = null;
    if (r.code === "rate_limited") {
      const me = await refreshMe();
      setNextAt(me?.rootAvailableAt ?? null);
      if (!me?.rootAvailableAt) setError(t("CP-ERR-05"));
      return;
    }
    if (r.code === "already_cursed") {
      // A real tape is already running: open it.
      setBusy(true);
      await refreshMe();
      router.push("/curse");
      return;
    }
    if (r.code === "age_required") {
      setAsking(true);
      setAgeError(t("CP-SAFE-age_required"));
      return;
    }
    setError(errorText(r));
  }

  function onMain() {
    void sound.unlock();
    sound.play("cassetteClunk");
    if (!ageChecked) {
      setAsking(true);
      return;
    }
    void start();
  }

  return (
    <div data-testid="demo-final" className={`relative ${className ?? ""}`}>
      <RentalSlip
        enter
        seed="demo-end"
        titleId="demo-final-title"
        title={ft("final_title")}
        className="mx-auto"
        stamps={
          asking && !nextAt ? (
            <div className="flex w-full flex-col gap-3">
              <AgeCheckbox
                checked={ageChecked}
                onChange={(v) => {
                  setAge(v);
                  if (v) setAgeError(null);
                }}
                error={ageError}
                hint={ct("age_hint")}
                inputRef={ageRef}
                tone="paper"
              />
              <PrimaryButton block busy={busy} onClick={() => void start()}>
                {ct("home_start_confirm")}
              </PrimaryButton>
            </div>
          ) : (
            <div className="grid w-full gap-1">
              <StampBox
                key={stampKey}
                ref={ctaRef}
                stamp={ft("final_stamp")}
                disabled={busy || Boolean(nextAt)}
                aria-busy={busy || undefined}
                onClick={onMain}
                data-testid="demo-real-tape"
              >
                {ft("final_cta")}
              </StampBox>
              <BehindTheTape
                trigger={
                  <StampBox stamp={ft("behind_stamp")} ink="blue">
                    {t("CP-PRIV-behind_tape")}
                  </StampBox>
                }
              />
            </div>
          )
        }
      >
        <p className="text-xl font-bold text-ink">{ft("final_q")}</p>
        <StatusLine tone="paper">
          {nextAt ? ct("root_rate_limited", { time: formatWhen(nextAt, lang) }) : error}
        </StatusLine>
      </RentalSlip>
    </div>
  );
}
