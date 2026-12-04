"use client";
// VoteButtons (§17.2.19, CP-SUMMON-04, FR-SUMMON-003): Yes · Maybe · No for one option. The viewer's current vote is
// aria-pressed plus a filled lantern key with a heavier label (never colour alone). Past options are disabled
// (FR-SUMMON-008). The keys sit on the summon's newsprint poster.
import { Check, HelpCircle, X } from "@/components/shared/icons";
import type { SummonVoteValue } from "@sd/contracts";
import { useT } from "@/lib/i18n";

const VALUES: readonly SummonVoteValue[] = ["yes", "maybe", "no"];
const ICON = { yes: Check, maybe: HelpCircle, no: X } as const;

export interface VoteButtonsProps {
  value: SummonVoteValue | null;
  onVote: (value: SummonVoteValue) => void;
  /** e.g. "Your vote for Sat 6 Dec, 7:30 pm" */
  label: string;
  disabled?: boolean;
  busy?: boolean;
}

/** The three labels from CP-SUMMON-04 ("Yes · Maybe · No"), localised. */
export function useVoteLabels(): Record<SummonVoteValue, string> {
  const { t } = useT();
  const [yes = "Yes", maybe = "Maybe", no = "No"] = t("CP-SUMMON-04")
    .split("·")
    .map((s) => s.trim());
  return { yes, maybe, no };
}

export function VoteButtons({
  value,
  onVote,
  label,
  disabled = false,
  busy = false,
}: VoteButtonsProps) {
  const labels = useVoteLabels();
  return (
    <div
      role="group"
      aria-label={label}
      aria-busy={busy || undefined}
      className="grid grid-cols-3 gap-2"
    >
      {VALUES.map((v) => {
        const on = value === v;
        const Icon = ICON[v];
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            disabled={disabled || busy}
            onClick={() => onVote(v)}
            className={`key ${on ? "key-lantern font-bold underline decoration-2 underline-offset-4" : "key-ghost"} min-h-12 gap-1.5 px-2 text-sm normal-case tracking-normal`}
          >
            <Icon aria-hidden="true" className="size-4" strokeWidth={2.5} />
            {labels[v]}
          </button>
        );
      })}
    </div>
  );
}
