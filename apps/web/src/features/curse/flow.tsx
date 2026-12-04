"use client";
// Shared types and helpers for the /curse steps (§17.2.4). The step is derived from the server node state
// (GET /api/me) plus local UI state; local-only data (ghost, labels) comes from lib/ghosts.
import { Icon } from "@/components/shared/Icon";
import type { ReactNode } from "react";
import type {
  DraftTone,
  GAPS,
  HOW_WE_KNEW,
  Lang,
  MeResponse,
  NodeDto,
  Opener,
} from "@sd/contracts";
import type { GhostRecord } from "@/lib/ghosts";
import { useFeatureT } from "@/lib/i18n";
import { CURSE_STRINGS } from "./strings";

export type View =
  "pass" | "ghost" | "draft" | "send" | "lifted" | "vcr" | "forgiven" | "broken" | "none";
export type HowWeKnew = (typeof HOW_WE_KNEW)[number];
export type Gap = (typeof GAPS)[number];

export type FlowCtx = {
  me: MeResponse;
  node: NodeDto;
  ghost: GhostRecord | null;
  labels: ReadonlyMap<string, string>;
  go: (v: View) => void;
  refresh: () => Promise<MeResponse | null>;
  reloadLocal: () => Promise<void>;
};

export type DraftState = {
  lang: Lang;
  vibe: DraftTone;
  how: HowWeKnew;
  gap: Gap;
  openers: Opener[] | null;
  mode: "live" | "template" | "mock" | "local" | null;
  note: string | null;
  remaining: number | null;
};

/** The next unfinished step of an active node (§6.3: pass 1 → warm → summon → reach out). */
export function nextStep(node: NodeDto, hasGhost: boolean): "pass" | "ghost" | "draft" {
  switch (node.state) {
    case "received":
      return "pass";
    case "warmed":
      return "ghost";
    case "summoned":
      return hasGhost ? "draft" : "ghost";
    case "rewound":
      if (node.passesUsed === 0 || !node.warmedAt) return "pass";
      if (!node.summonedAt) return "ghost";
      return hasGhost ? "draft" : "ghost";
    default:
      return "pass";
  }
}

/** Where /curse opens: mid-flow → the step; a returning visit → the VCR overview; lapsed / broken → their screens. */
export function defaultView(node: NodeDto | null, hasGhost: boolean, inFlow: boolean): View {
  if (!node) return "none";
  switch (node.state) {
    case "lifted":
      return "vcr";
    case "lapsed":
      return "forgiven";
    case "broken":
      return "broken";
    default:
      return inFlow ? nextStep(node, hasGhost) : "vcr";
  }
}

export const isActive = (n: NodeDto) =>
  n.state === "received" || n.state === "warmed" || n.state === "summoned" || n.state === "rewound";

export function StepHeader({
  step,
  title,
  osd,
  onBack,
  children,
}: {
  step?: number;
  title: string;
  osd?: string;
  onBack?: () => void;
  children?: ReactNode;
}) {
  const ft = useFeatureT(CURSE_STRINGS);
  return (
    <header className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-3">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="tap -ml-2 inline-flex items-center gap-2 rounded-key px-2 font-spine text-sm text-bone-dim hover-fine:text-bone"
          >
            <Icon name="tr-rew" className="size-4" />
            {ft("back")}
          </button>
        ) : (
          <span />
        )}
        {osd || step ? (
          <p className="font-osd text-sm uppercase text-osd chroma">
            {osd ?? ft("step_of", { n: step ?? 1 })}
          </p>
        ) : null}
      </div>
      <h1 id="step-title" tabIndex={-1} className="text-2xl text-bone outline-none">
        {title}
      </h1>
      {children}
    </header>
  );
}
