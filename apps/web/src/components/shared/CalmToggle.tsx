"use client";
// Calm tape toggle (brief §7: reachable on every route). A VCR slide switch over a real checkbox; persisted in
// localStorage; defaults ON when the OS asks for reduced motion; reflects onto <html class="calm" data-calm>.
import { useCalm } from "../../lib/use-prefs";
import { ToggleSwitch } from "../objects/SlideSwitch";

export interface CalmToggleProps {
  /** Visible label. Default "Calm tape". */
  label?: string;
  /** Visible sub-line. */
  description?: string;
  className?: string;
}

export function CalmToggle({ label = "Calm tape", description = "No static, no glitches, soft fades.", className }: CalmToggleProps) {
  const [calm, setCalm] = useCalm();
  return <ToggleSwitch label={label} description={description} on={calm} onChange={setCalm} className={className} />;
}

/** The printed state of a switch, spelled out so it never relies on colour. Kept for older call sites. */
export function Switch({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className="font-spine text-xs text-bone-dim">
      {on ? "ON" : "OFF"}
    </span>
  );
}
