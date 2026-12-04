"use client";
// Full-page states (ui-brief §6 States): each is a real object on the void, with the words in DOM text.
//   NoSignalScreen  /offline: the VCR's blue screen, "NO SIGNAL", then "No signal. Your tape is safe on this phone."
//   StandByScreen   the route error boundary: "PLEASE STAND BY" with "Rukawat ke liye khed hai" underneath (Hinglish
//                   and Hindi), and a sentence that says what went wrong (our side, not yours) plus a retry.
//   EatenTapeScreen 404: the chewed-tape photo slot (X-chewed-tape, a grey placeholder until the capture lands) and
//                   "This tape got eaten by the VCR."
// No static, no flashes: these are calm screens. Copy comes from packages/copy (CP-STATE-*, CP-ERR-*).
import Link from "next/link";
import type { ReactNode } from "react";
import { RotateCcw } from "@/components/shared/icons";
import { PrimaryButton } from "@/components/shared/Button";
import { Placeholder } from "@/components/objects/Placeholder";
import { TV } from "@/components/objects/TV";
import { useFeatureT, useT } from "@/lib/i18n";
import { CURSE_STRINGS } from "@/features/curse/strings";

function Frame({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex min-h-[70dvh] w-full max-w-md flex-col justify-center gap-6 px-gutter py-10">{children}</div>;
}

/** The VCR card inside the TV: OSD words on a flat screen. Decorative; the heading below says the same in full. */
function Card({ osd, sub, blue }: { osd: string; sub?: ReactNode; blue?: boolean }) {
  return (
    <TV ratio={4 / 3}>
      <div
        aria-hidden="true"
        className={`flex size-full flex-col items-center justify-center gap-3 px-4 text-center ${blue ? "bg-vcr-blue" : "bg-cold-surface"}`}
      >
        <p className="font-osd text-lg uppercase leading-tight text-bone">{osd}</p>
        {sub ? <div className="text-base text-bone">{sub}</div> : null}
      </div>
    </TV>
  );
}

export function NoSignalScreen() {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  return (
    <Frame>
      <Card blue osd={t("CP-STATE-no_signal")} />
      <h1 className="text-2xl text-bone">{t("CP-ERR-03")}</h1>
      <p className="measure text-base text-bone-dim">{ft("offline_body")}</p>
      <PrimaryButton block icon={<RotateCcw className="size-5" />} onClick={() => window.location.reload()}>
        {ft("retry")}
      </PrimaryButton>
    </Frame>
  );
}

export function StandByScreen({ onRetry }: { onRetry: () => void }) {
  const { t, lang } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  return (
    <Frame>
      <Card
        osd={t("CP-STATE-standby")}
        sub={<span lang={lang === "hi" ? "hi" : undefined}>{t("CP-STATE-standby_sub")}</span>}
      />
      <h1 role="alert" className="text-2xl text-bone">
        {t("CP-STATE-crashed")}
      </h1>
      <PrimaryButton block icon={<RotateCcw className="size-5" />} onClick={onRetry}>
        {t("CP-ERR-retry")}
      </PrimaryButton>
      <Link href="/" className="ink-link self-start text-base text-bone">
        {ft("go_home")}
      </Link>
    </Frame>
  );
}

export function EatenTapeScreen() {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  return (
    <Frame>
      {/* The chewed-tape photo (capture X-chewed-tape): a grey slot cut to its 4:3 frame until it lands. */}
      <Placeholder id="X-chewed-tape" ratio={4 / 3} className="w-full shadow-object" />
      <h1 className="text-2xl text-bone">{t("CP-STATE-eaten")}</h1>
      <p className="measure text-base text-bone-dim">{t("CP-STATE-eaten_body")}</p>
      <Link href="/" className="key key-lantern no-underline">
        {ft("go_home")}
      </Link>
    </Frame>
  );
}
