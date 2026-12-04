"use client";
// Offline shell (/offline, served by the service worker), not-found and the route error boundary screens.
// Calm, plain, never blaming (CP-ERR-03, CP-ERR-04).
import { RotateCcw, WifiOff } from "@/components/shared/icons";
import Link from "next/link";
import { PrimaryButton } from "@/components/shared";
import { TV } from "@/components/objects";
import { NoiseCanvas } from "@/components/tape/NoiseCanvas";
import { Scanlines } from "@/components/tape/Scanlines";
import { useFeatureT, useT } from "@/lib/i18n";
import { CURSE_STRINGS } from "./strings";

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-md flex-col justify-center gap-6 px-gutter py-10">
      <TV ratio={16 / 5} className="w-full">
        <NoiseCanvas opacity={0.14} fps={12} />
        <Scanlines />
      </TV>
      {children}
    </div>
  );
}

export function OfflineScreen() {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  return (
    <Frame>
      <h1 className="flex items-center gap-3 text-2xl text-bone">
        <WifiOff aria-hidden="true" className="size-6 shrink-0 text-bone-dim" />
        {t("CP-ERR-03")}
      </h1>
      <p className="measure text-base text-bone-dim">{ft("offline_body")}</p>
      <PrimaryButton
        block
        icon={<RotateCcw className="size-5" />}
        onClick={() => window.location.reload()}
      >
        {ft("retry")}
      </PrimaryButton>
    </Frame>
  );
}

export function NotFoundScreen() {
  const ft = useFeatureT(CURSE_STRINGS);
  return (
    <Frame>
      <h1 className="text-2xl text-bone">{ft("notfound_title")}</h1>
      <p className="measure text-base text-bone-dim">{ft("notfound_body")}</p>
      <Link href="/" className="key key-lantern w-full no-underline">
        {ft("go_home")}
      </Link>
    </Frame>
  );
}

export function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  return (
    <Frame>
      <h1 role="alert" className="text-2xl text-bone">
        {t("CP-ERR-04")}
      </h1>
      <PrimaryButton block icon={<RotateCcw className="size-5" />} onClick={onRetry}>
        {t("CP-ERR-retry")}
      </PrimaryButton>
      <Link href="/" className="ink-link text-sm text-bone">
        {ft("go_home")}
      </Link>
    </Frame>
  );
}
