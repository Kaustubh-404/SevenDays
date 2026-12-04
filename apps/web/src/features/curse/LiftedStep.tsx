"use client";
// Step 5 — lifted (§17.2.4, FR-CURSE-013; brief §5 H2). The lights go out: the TV dies, a match, the candle catches and
// the warm world opens (LiftSequence plays H2; `onWarm` retints --temp → 1 at 900 ms). Then passes 2–3 on three blank
// tapes, the candle link (if not added yet), "Make it last" (The Haunt) and The Spread.
import Link from "next/link";
import { useState } from "react";
import { GhostButton, PrimaryButton } from "@/components/shared";
import { LiftSequence } from "@/components/tape/LiftSequence";
import { useFeatureT, useT } from "@/lib/i18n";
import { withNameFragment } from "@/lib/share";
import { PassCandleRow } from "./PassCandleRow";
import { PassComposer } from "./PassComposer";
import { ShareButtons } from "./ShareButtons";
import { useCandleLink } from "./SendStep";
import { useDisplayName } from "./local";
import type { FlowCtx } from "./flow";
import { CURSE_STRINGS } from "./strings";
import { StatusLine } from "./ui";

export function LiftedStep({
  ctx,
  onDone,
  onWarm,
}: {
  ctx: FlowCtx;
  onDone: () => void;
  onWarm?: () => void;
}) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const { node, me } = ctx;
  const [played, setPlayed] = useState(false);

  return (
    <div className="flex flex-col gap-8">
      <LiftSequence
        play
        counter={node.depth + 1}
        tapeLabel={ft("tape_label")}
        onWarm={onWarm}
        onDone={() => setPlayed(true)}
        labels={{
          cursed: ft("tape_sublabel"),
          rewound: ft("lift_rewound"),
          sent: ft("send_stamp_sent"),
          stamp: ft("lift_stamp"),
          announce: ft("lift_announce"),
        }}
        title={
          <h1
            id="step-title"
            tabIndex={-1}
            className="font-osd text-display uppercase text-lantern outline-none sm:text-display-lg"
          >
            {t("CP-CURSE-11")}
          </h1>
        }
      />
      <p className="measure text-lg text-bone">{t("CP-CURSE-12")}</p>

      <div
        className={`flex flex-col gap-8 transition-opacity duration-500 calm:transition-none ${played ? "opacity-100" : "opacity-0"}`}
      >
        <MorePasses ctx={ctx} />
        <CandleOffer ctx={ctx} />

        <section className="light-pool flex flex-col gap-3 py-2" aria-labelledby="haunt-offer">
          <h2 id="haunt-offer" className="text-xl text-bone">
            {t("CP-CURSE-14")}
          </h2>
          <p className="text-base text-bone-dim">{ft("lifted_haunt_body")}</p>
          <Link
            href={me.profile ? "/haunt" : "/haunt/claim"}
            className="key key-lantern w-full no-underline"
          >
            {ft("home_open_haunt")}
          </Link>
        </section>

        <div className="flex flex-col gap-2">
          <Link href="/spread" className="key key-ghost w-full no-underline">
            {t("CP-CURSE-see_spread")}
          </Link>
          <GhostButton block onClick={onDone}>
            {ft("lifted_to_vcr")}
          </GhostButton>
        </div>
      </div>
    </div>
  );
}

/** Passes 2–3 (only in `lifted`). One composer at a time; "Pass another copy" moves to the next slot. */
export function MorePasses({ ctx }: { ctx: FlowCtx }) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const { node, me } = ctx;
  const [slot, setSlot] = useState(() => Math.min(3, Math.max(2, node.passesUsed + 1)));
  const done = node.passesUsed >= 3;
  const canAdvance = !done && node.passesUsed >= slot && slot < 3;
  return (
    <section aria-labelledby="more-passes" className="flex flex-col gap-3">
      <h2 id="more-passes" className="text-xl text-bone">
        {t("CP-CURSE-13")}
      </h2>
      <PassCandleRow passes={me.passes} labels={ctx.labels} next={done ? null : slot} />
      {done ? <p className="text-base text-bone">{ft("pass_all_done")}</p> : null}
      <PassComposer
        key={slot}
        nodeId={node.id}
        passNumber={slot}
        alreadyMade={node.passesUsed >= slot}
        onCreated={() => void ctx.refresh()}
        onLabel={() => void ctx.reloadLocal()}
      />
      {canAdvance ? (
        <PrimaryButton block onClick={() => setSlot(slot + 1)}>
          {ft("pass_more")}
        </PrimaryButton>
      ) : null}
    </section>
  );
}

/** FR-CURSE-013: the remembered link, if not added yet. It opens WhatsApp to the saved number with CP-WA-03. */
function CandleOffer({ ctx }: { ctx: FlowCtx }) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const displayName = useDisplayName();
  const candle = useCandleLink(ctx);
  const [madeHere, setMadeHere] = useState(false);
  if (ctx.me.ghostLinksDisabled) return null;
  // Already added to the reach-out (or made on an earlier visit): don't offer it again.
  if (ctx.me.ghostLinks.length > 0 && !madeHere) return null;
  const tail = candle.url ? t("CP-WA-03", { link: withNameFragment(candle.url, displayName) }) : "";
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl text-bone">{ft("lifted_candle_title")}</h2>
      <p className="text-base text-bone-dim">{ft("lifted_candle_body")}</p>
      {candle.url ? (
        <ShareButtons
          text=""
          tail={tail}
          phone={ctx.ghost?.phone ?? null}
          label={ft("lifted_candle_title")}
        />
      ) : (
        <GhostButton
          block
          busy={candle.busy}
          onClick={() => void candle.create().then((u) => setMadeHere(Boolean(u)))}
        >
          {ft("lifted_candle_make")}
        </GhostButton>
      )}
      <StatusLine tone="warn">{candle.error}</StatusLine>
    </section>
  );
}
