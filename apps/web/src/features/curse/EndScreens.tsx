"use client";
// Forgiven (lapsed, FR-TAPE-011, FR-CURSE-016/017, FR-SAFE-006), broken (FR-CURSE-018) and "no tape" screens.
// The tape forgives; nothing bad happens; nobody is told (FR-CURSE-019).
import Link from "next/link";
import { useRef, useState } from "react";
import type { NodeResponse } from "@sd/contracts";
import { PrimaryButton } from "@/components/shared";
import { Candle, VCRPanel } from "@/components/objects";
import { Icon } from "@/components/shared/Icon";
import { api, newId } from "@/lib/api";
import { useFeatureT, useT } from "@/lib/i18n";
import { sound } from "@/lib/sound";
import { StartTapeButton } from "./StartTapeButton";
import { markFlow } from "./local";
import type { FlowCtx } from "./flow";
import { CURSE_STRINGS } from "./strings";
import { StatusLine, useErrorText } from "./ui";

export function ForgivenScreen({ ctx, onRewound }: { ctx: FlowCtx; onRewound: () => void }) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const errorText = useErrorText();
  const { node, me } = ctx;
  const canRewind = node.rewindsUsed === 0;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intent = useRef<string | null>(null);

  async function rewind() {
    void sound.unlock();
    setBusy(true);
    setError(null);
    intent.current ??= newId();
    const r = await api.post<NodeResponse>("/api/curse/rewind", {
      nodeId: node.id,
      clientEventId: intent.current,
    });
    if (!r.ok) {
      setBusy(false);
      if (r.code !== "network") intent.current = null;
      setError(r.code === "illegal_transition" ? ft("forgiven_rewind_blocked") : errorText(r));
      return;
    }
    intent.current = null;
    sound.play("rewind");
    markFlow(node.id);
    await ctx.refresh();
    setBusy(false);
    onRewound();
  }

  return (
    <div className="flex flex-col items-center gap-6 py-4 text-center">
      <VCRPanel
        className="w-full"
        clock={{ d: 0, h: 0, m: 0 }}
        clockLabel={ft("vcr_clock_sr", { d: 0, h: 0, m: 0 })}
        copies={Math.max(0, Math.min(3, node.passesUsed)) as 0 | 1 | 2 | 3}
        copiesTitle={ft("vcr_copies")}
        copiesLabel={ft("vcr_copies_sr", { n: Math.max(0, Math.min(3, node.passesUsed)) })}
      />
      <Candle flame={0} band="ghosting" size="md" />
      <h1
        id="step-title"
        tabIndex={-1}
        className="font-osd text-osd uppercase text-bone text-balance outline-none sm:text-xl"
      >
        {t("CP-LAPSE-01")}
      </h1>
      {canRewind ? (
        <p className="measure text-lg text-bone">{t("CP-LAPSE-02")}</p>
      ) : (
        <p className="measure text-xl font-bold text-bone">{t("CP-LAPSE-04")}</p>
      )}
      <p className="text-base text-bone">{ft("forgiven_promise")}</p>
      <div className="flex w-full flex-col gap-3">
        {canRewind ? (
          <PrimaryButton
            block
            busy={busy}
            onClick={() => void rewind()}
            data-testid="rewind"
            icon={<Icon name="tr-rew" className="size-5" />}
          >
            {t("CP-LAPSE-03")}
          </PrimaryButton>
        ) : null}
        <StatusLine tone="warn">{busy ? ft("forgiven_rewinding") : error}</StatusLine>
        <StartTapeButton
          label={ft("start_fresh")}
          variant={canRewind ? "ghost" : "primary"}
          rootAvailableAt={me.rootAvailableAt}
        />
      </div>
      <p className="text-sm text-bone-dim">
        {ft("forgiven_help")}{" "}
        <Link href="/about#safety" className="ink-link text-bone">
          {ft("forgiven_help_link")}
        </Link>
      </p>
    </div>
  );
}

export function BrokenScreen({ ctx }: { ctx: FlowCtx }) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  return (
    <div className="flex flex-col items-center gap-6 py-4 text-center">
      <Candle flame={0} band="ghosting" size="md" />
      <h1 id="step-title" tabIndex={-1} className="text-2xl text-bone outline-none">
        {ft("broken_title")}
      </h1>
      <p className="measure text-base text-bone-dim">{ft("broken_body")}</p>
      <div className="flex w-full flex-col gap-3">
        <StartTapeButton label={t("CP-HOME-start_tape")} rootAvailableAt={ctx.me.rootAvailableAt} />
        <Link href="/spread" className="ink-link justify-center text-sm text-bone">
          {t("CP-CURSE-see_spread")}
        </Link>
      </div>
    </div>
  );
}

export function NoTapeScreen({ rootAvailableAt }: { rootAvailableAt: string | null }) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  return (
    <div className="flex flex-col gap-6 py-4">
      <h1 id="step-title" tabIndex={-1} className="text-2xl text-bone outline-none">
        {ft("no_tape_title")}
      </h1>
      <p className="measure text-base text-bone-dim">{ft("no_tape_body")}</p>
      <StartTapeButton label={t("CP-HOME-02")} rootAvailableAt={rootAvailableAt} />
      <Link href="/" className="key key-ghost w-full no-underline">
        {t("CP-HOME-03")}
      </Link>
    </div>
  );
}
