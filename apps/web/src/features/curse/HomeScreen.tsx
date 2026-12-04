"use client";
// `/` (§17.2.1, FR-CURSE-022): a VCR waiting for a tape. Active curse → /curse. A Haunt holder without an active
// curse gets "Open The Haunt" plus a new tape. First visit: one screen, "Start a tape for a friend" and
// "I have a link". Loading shows the OSD "TRACKING…"; offline shows CP-ERR-03.
import { Link2, WifiOff } from "@/components/shared/icons";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { GhostButton, PrimaryButton, useOnline } from "@/components/shared";
import { NoiseCanvas } from "@/components/tape/NoiseCanvas";
import { OsdBar } from "@/components/tape/OsdBar";
import { VCRPanel } from "@/components/objects";
import { useMe } from "@/lib/hooks/useMe";
import { useFeatureT, useT } from "@/lib/i18n";
import { sound } from "@/lib/sound";
import { StartTapeButton } from "./StartTapeButton";
import { parseTapeLink } from "./local";
import { CURSE_STRINGS } from "./strings";

export function HomeScreen() {
  const router = useRouter();
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const { me, loading } = useMe();
  const online = useOnline();
  const active = me?.activeNode ?? null;

  useEffect(() => {
    if (active) router.replace("/curse");
  }, [active, router]);

  const tracking = loading || Boolean(active);

  return (
    <div className="relative isolate flex min-h-[calc(100dvh-57px)] flex-col overflow-hidden">
      {/* The VCR: slow static (the room's scanlines come from the cold World). Calm tape → one still grain frame. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <NoiseCanvas fps={12} opacity={0.1} />
      </div>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-gutter pb-6 pt-6 md:max-w-xl">
        <VCRPanel>
          <OsdBar state={tracking ? "play" : "stop"} stopLabel="" counter={0} hideCounter />
          <span className="sr-only">{ft("home_vcr_label")}</span>
        </VCRPanel>

        {tracking ? (
          <div
            className="flex flex-1 flex-col items-center justify-center gap-3"
            role="status"
            aria-live="polite"
          >
            <p className="font-osd text-osd uppercase text-osd chroma">{t("CP-HOME-loading")}</p>
            {active ? <p className="text-sm text-bone-dim">{ft("home_resuming")}</p> : null}
          </div>
        ) : (
          <>
            <div className="flex flex-1 flex-col justify-center gap-4 py-10">
              <h1 className="text-3xl text-bone md:text-display md:leading-[52px]">
                {t("CP-HOME-01")}
              </h1>
              <p className="measure text-lg text-bone-dim">{ft("home_sub")}</p>
            </div>

            {/* Thumb zone */}
            <div className="flex flex-col gap-3">
              {!online ? (
                <p role="status" className="flex items-center gap-2 py-2 text-sm text-bone">
                  <WifiOff aria-hidden="true" className="size-4 shrink-0 text-bone-dim" />
                  {t("CP-ERR-03")}
                </p>
              ) : null}
              {me?.profile ? (
                <>
                  <p className="text-sm text-bone-dim">{ft("home_haunt_hint")}</p>
                  <Link href="/haunt" className="key key-lantern w-full no-underline">
                    {ft("home_open_haunt")}
                  </Link>
                  <StartTapeButton
                    label={t("CP-HOME-02")}
                    variant="ghost"
                    rootAvailableAt={me.rootAvailableAt}
                    disabled={!online}
                  />
                </>
              ) : (
                <StartTapeButton
                  label={t("CP-HOME-02")}
                  rootAvailableAt={me?.rootAvailableAt ?? null}
                  disabled={!online}
                />
              )}
              <LinkPasteField />
            </div>
          </>
        )}

        <nav
          aria-label="Footer"
          className="mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm"
        >
          <Link href="/about" className="tap inline-flex items-center">
            {ft("home_about")}
          </Link>
          <span aria-hidden="true" className="text-bone-dim">
            ·
          </span>
          <Link href="/about#privacy" className="tap inline-flex items-center">
            {ft("home_privacy")}
          </Link>
          <span aria-hidden="true" className="text-bone-dim">
            ·
          </span>
          <Link href="/demo" className="tap inline-flex items-center">
            {t("CP-HOME-try_demo")}
          </Link>
        </nav>
      </div>
    </div>
  );
}

function LinkPasteField() {
  const router = useRouter();
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseTapeLink(value);
    if (!parsed) {
      setError(ft("home_paste_invalid"));
      return;
    }
    void sound.unlock();
    sound.play("cassetteClunk");
    router.push(`/t/${parsed.token}${parsed.hash}`);
  }

  if (!open) {
    return (
      <GhostButton
        block
        icon={<Link2 className="size-5" />}
        onClick={() => setOpen(true)}
        aria-expanded={false}
      >
        {t("CP-HOME-03")}
      </GhostButton>
    );
  }
  return (
    <form
      onSubmit={submit}
      className="paper-card on-paper flex flex-col gap-2 px-4 py-4"
      noValidate
    >
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {ft("home_paste_label")}
      </label>
      <input
        id={id}
        autoFocus
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        inputMode="url"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder="https://…/t/…"
        aria-describedby={`${id}-hint ${id}-err`}
        aria-invalid={error ? true : undefined}
        className="px-3 text-base"
      />
      <p id={`${id}-hint`} className="text-sm text-ink-soft">
        {ft("home_paste_hint")}
      </p>
      <p
        id={`${id}-err`}
        role="status"
        aria-live="polite"
        className={error ? "text-sm font-semibold text-stamp-red" : "sr-only"}
      >
        {error ?? ""}
      </p>
      <PrimaryButton type="submit" block>
        {ft("home_paste_go")}
      </PrimaryButton>
    </form>
  );
}
