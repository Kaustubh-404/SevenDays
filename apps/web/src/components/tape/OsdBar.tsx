// VCR on-screen display (§17.4): Sixtyfour `PLAY ▶  SP  0014`. The counter is the chain-depth odometer.
// Sixtyfour has no ▶ ◀ ■ glyphs, so the transport symbols are the Pixelarticons sprite (Icon tr-*) (and hidden from screen
// readers, which get a plain sentence instead).

import { Icon } from "../shared/Icon";

export type OsdState = "play" | "stop" | "rew" | "pause";

export interface OsdBarProps {
  state?: OsdState;
  /** Tape counter (chain depth). Shown zero-padded to 4 digits (a VCR counter). */
  counter: number;
  /** Tape speed label. Default "SP". */
  speed?: string;
  /** Word after STOP ■ (default "LIFTED", per the lift sequence). Ignored for other states. */
  stopLabel?: string;
  /** Show the REC dot (never flashing). */
  rec?: boolean;
  /** Hide the printed counter (the tape shows it on an Odometer instead). Screen readers still get it. */
  hideCounter?: boolean;
  className?: string;
}

export function formatCounter(n: number): string {
  const v = Math.max(0, Math.floor(Number.isFinite(n) ? n : 0));
  return v > 9999 ? String(v) : String(v).padStart(4, "0");
}

const GLYPH: Record<OsdState, "tr-play" | "tr-stop" | "tr-rew" | "tr-pause"> = {
  play: "tr-play",
  stop: "tr-stop",
  rew: "tr-rew",
  pause: "tr-pause",
};

function Glyph({ state }: { state: OsdState }) {
  return <Icon name={GLYPH[state]} aria-hidden="true" className="inline-block size-[0.9em] align-[-0.08em]" />;
}

const WORD: Record<OsdState, string> = { play: "PLAY", stop: "STOP", rew: "REW", pause: "PAUSE" };
const SPOKEN: Record<OsdState, string> = { play: "Playing", stop: "Stopped", rew: "Rewinding", pause: "Paused" };

export function OsdBar({ state = "play", counter, speed = "SP", stopLabel = "LIFTED", rec = false, hideCounter = false, className }: OsdBarProps) {
  const count = formatCounter(counter);
  const spoken = `${SPOKEN[state]}${state === "stop" && stopLabel ? `, ${stopLabel.toLowerCase()}` : ""}. Tape counter ${Number(count)}.`;
  return (
    <div className={`font-osd text-sm uppercase text-osd chroma sm:text-osd select-none ${className ?? ""}`}>
      <span className="sr-only">{spoken}</span>
      <span aria-hidden="true" className="flex items-center gap-x-4 whitespace-nowrap tracking-wide">
        <span className="inline-flex items-center gap-2">
          {rec ? <span className="inline-block size-2.5 rounded-full bg-rec" /> : null}
          {WORD[state]} <Glyph state={state} />
          {state === "stop" && stopLabel ? <span className="text-bone">{stopLabel}</span> : null}
        </span>
        {state !== "stop" ? <span>{speed}</span> : null}
        {hideCounter ? null : <span className="tabular-nums">{count}</span>}
      </span>
    </div>
  );
}
