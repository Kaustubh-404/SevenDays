"use client";
// Step 1 — warm-up: pass one tape (§17.2.4, FR-CURSE-009, §10.5.3 step 5). "I passed it" sends `warm`
// (T4 received → warmed, or T5 on a rewound tape). Brief §6 /curse 1: a blank tape; write a current friend's name on
// its label (PassComposer), with the three copies as blank tapes above.
import { useRef, useState } from "react";
import type { NodeResponse } from "@sd/contracts";
import { GhostButton, PrimaryButton } from "@/components/shared";
import { api, newId } from "@/lib/api";
import { useFeatureT, useT } from "@/lib/i18n";
import { PassCandleRow } from "./PassCandleRow";
import { PassComposer } from "./PassComposer";
import { StepHeader, type FlowCtx } from "./flow";
import { CURSE_STRINGS } from "./strings";
import { StatusLine, useErrorText } from "./ui";

export function PassStep({ ctx }: { ctx: FlowCtx }) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const errorText = useErrorText();
  const { node, me } = ctx;
  // A successful pass request counts at once; the node refresh can land after the person taps "I passed it".
  const [createdHere, setCreatedHere] = useState(false);
  const made = node.passesUsed >= 1 || createdHere;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intent = useRef<string | null>(null);
  const needsWarm = node.state === "received" || (node.state === "rewound" && !node.warmedAt);

  async function passed() {
    if (!made) {
      setError(ft("pass_need_first"));
      return;
    }
    if (!needsWarm) {
      ctx.go("ghost");
      return;
    }
    setBusy(true);
    setError(null);
    intent.current ??= newId();
    const r = await api.post<NodeResponse>("/api/curse/advance", {
      nodeId: node.id,
      event: "warm",
      clientEventId: intent.current,
    });
    if (!r.ok) {
      setBusy(false);
      if (r.code !== "network") intent.current = null;
      if (r.code === "illegal_transition") await ctx.refresh();
      setError(errorText(r));
      return;
    }
    intent.current = null;
    await ctx.refresh();
    setBusy(false);
    ctx.go("ghost");
  }

  const PassedBtn = made ? PrimaryButton : GhostButton;
  return (
    <div className="flex flex-col gap-6">
      <StepHeader step={1} title={ft("pass_title")} osd={t("CP-CURSE-02", { n: 1 })}>
        <p className="measure text-base text-bone-dim">{t("CP-CURSE-01")}</p>
      </StepHeader>
      <PassCandleRow passes={me.passes} labels={ctx.labels} next={made ? null : 1} />
      <PassComposer
        nodeId={node.id}
        passNumber={1}
        alreadyMade={made}
        onCreated={(p) => {
          if (p) setCreatedHere(true);
          void ctx.refresh();
        }}
        onLabel={() => void ctx.reloadLocal()}
      />
      <div className="flex flex-col gap-2">
        <PassedBtn
          block
          busy={busy}
          onClick={() => void passed()}
          aria-describedby="passed-status"
          data-testid="i-passed-it"
        >
          {t("CP-CURSE-03")}
        </PassedBtn>
        <span id="passed-status">
          <StatusLine tone="warn">{error}</StatusLine>
        </span>
      </div>
    </div>
  );
}
