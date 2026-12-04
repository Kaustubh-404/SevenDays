// H1: insert the tape (docs/design/ui-brief.md §5 H1). /t/[token] and the /demo cold open; cold world (--temp 0).
// Times are ms from the INSERT TAPE tap. No timer runs before the tap. TapePlayer plays this with useTimeline().
// The Accept stamp (RENTED · DUE {date}) is a separate tap; its press physics live in objects/Stamp (1.08 → 1, 120 ms,
// thump, haptic 40), listed here as H1_ACCEPT for reference and checked by the property test.
import type { HeroTimeline, Step } from "../timeline";

/** The four OSD captions: 1.7 s each from 1900 ms. */
export const H1_CAPTION_AT = [1900, 3600, 5300, 7000] as const;
export const H1_CAPTION_MS = 1700;
/** The RentalSlip slides up when the captions end. */
export const H1_SLIP_AT = 8700;
/** The odometer rolls 0000 → depth over this window. */
export const H1_ODOMETER_AT = 1300;
export const H1_ODOMETER_MS = 600;
/** The Accept stamp (scale 1.08 → 1 over 120 ms, haptic 40). */
export const H1_ACCEPT = { from: 1.08, ms: 120, pattern: 40 } as const;

const full: Step[] = [
  { at: 0, ms: 180, target: "cassette", kind: "move", transform: "translate", does: "The cassette slides in (translateY 0 → 56 px)" },
  { at: 180, ms: 0, target: "seat", kind: "state", does: "Seats; the VCR LED glows" },
  { at: 180, ms: 0, target: "clunk", kind: "sound", cue: "cassetteClunk", does: "Insert clunk" },
  { at: 180, ms: 0, target: "seat-haptic", kind: "haptic", pattern: 25, does: "Haptic 25" },
  { at: 180, ms: 300, target: "static", kind: "flash", does: "Black → static (300 ms); OSD PLAY ▶ SP" },
  { at: 180, ms: 0, target: "osd", kind: "state", does: "OSD PLAY ▶ SP; motor and hiss" },
  { at: 700, ms: 600, target: "tracking", kind: "flash", does: "One tracking band sweeps down" },
  { at: 1300, ms: 600, target: "odometer", kind: "move", transform: "translate", does: "The odometer rolls 0000 → depth; ⟫⟫ PASSED n TIMES" },
  { at: 1300, ms: 0, target: "tick-haptic", kind: "haptic", pattern: [5, 40, 5, 40, 5], does: "A tick per digit" },
  ...H1_CAPTION_AT.map(
    (at, i): Step => ({ at, ms: H1_CAPTION_MS, target: `caption-${i + 1}`, kind: "flash", does: `OSD caption ${i + 1} (1-frame chroma offset)` }),
  ),
  { at: H1_SLIP_AT, ms: 0, target: "slip", kind: "state", does: "Static drops to 30%; the RentalSlip slides up" },
];

/** Calm: a still static frame, the final counter, the captions as a list, the slip visible at once. */
const calm: Step[] = [
  { at: 0, ms: 0, target: "seat", kind: "state", does: "Seated, no slide" },
  { at: 0, ms: 0, target: "clunk", kind: "sound", cue: "cassetteClunk", does: "Insert clunk" },
  { at: 0, ms: 0, target: "odometer", kind: "state", does: "The final counter, no roll" },
  { at: 0, ms: 0, target: "captions", kind: "state", does: "The captions as a list" },
  { at: 0, ms: 150, target: "slip", kind: "move", transform: "none", does: "The slip fades in" },
];

export const H1: HeroTimeline = {
  full: { id: "H1", total: H1_SLIP_AT, steps: full },
  calm: { id: "H1", total: 150, steps: calm },
};
