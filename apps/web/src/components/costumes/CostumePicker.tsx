"use client";
// CostumePicker (/haunt/claim, profile edit): a native radio group of the 12 presets.
// Native radios give arrow-key navigation, one tab stop and form submission for free.
// Every option is ≥ 88×88 px, shows the costume name (not just the picture) and a check mark
// when selected (never colour alone). Each option is a paper tag (ui-brief §3): ink on index-card paper, the chosen
// one ringed in ink with a check, not a bordered card.
import type { CostumeId } from "@sd/contracts";
import { COSTUME_IDS, COSTUME_NAMES } from "@sd/contracts/costumes";
import { Check } from "@/components/shared/icons";
import { useId } from "react";
import { CostumeAvatar } from "../objects/CostumeAvatar";

export interface CostumePickerProps {
  value: CostumeId;
  onChange: (id: CostumeId) => void;
  /** Form field name. Default "costumeId". */
  name?: string;
  /** Visible legend. Default "Pick a costume". */
  legend?: string;
  /** Optional hint under the legend. */
  hint?: string;
  disabled?: boolean;
  className?: string;
}

export function CostumePicker({
  value,
  onChange,
  name = "costumeId",
  legend = "Pick a costume",
  hint,
  disabled = false,
  className,
}: CostumePickerProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const hintId = `${uid}-hint`;
  return (
    <fieldset
      className={`min-w-0 ${className ?? ""}`}
      disabled={disabled}
      {...(hint ? { "aria-describedby": hintId } : {})}
    >
      <legend className="mb-1 text-xl font-bold text-bone [font-stretch:87.5%]">{legend}</legend>
      {hint ? (
        <p id={hintId} className="mb-3 text-sm text-bone-dim">
          {hint}
        </p>
      ) : null}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {COSTUME_IDS.map((id) => {
          const checked = id === value;
          return (
            <label
              key={id}
              className="paper-card on-paper group relative flex min-h-[88px] cursor-pointer flex-col items-center justify-center gap-1.5 p-2 text-center has-checked:outline-[3px] has-checked:-outline-offset-[5px] has-checked:outline-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-dark has-disabled:cursor-not-allowed has-disabled:opacity-60"
            >
              <input
                type="radio"
                name={name}
                value={id}
                checked={checked}
                onChange={() => onChange(id)}
                className="peer sr-only"
              />
              <CostumeAvatar costumeId={id} size={52} alt="" />
              <span className="text-xs leading-4 font-semibold text-ink">{COSTUME_NAMES[id]}</span>
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 hidden size-5 items-center justify-center rounded-paper bg-ink text-paper peer-checked:flex"
              >
                <Check className="size-3.5" strokeWidth={3} />
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
