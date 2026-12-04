// Sound cue catalogue (spec §17.7, UI brief §4). Beds, ticks and the chime layer are synthesised with Web Audio; the
// moments where a real sound is expected play a short recording from public/sound/ (CC0 placeholders from the asset
// pack until the team's foley lands; credits in docs/CREDITS.md). Every cue has a caption for caption mode.

export const SOUND_CUES = [
  "tapeHiss",
  "mainsHum",
  "cassetteClunk",
  "motorWhir",
  "rewind",
  "liftChime",
  "replyGlow",
  "candleRelight",
  "coffinDrop",
  "trickTreatReveal",
  "polaroidShutter",
  "summonRise",
  "spreadTick",
  "stamp",
  "powerOff",
  "matchStrike",
  "paperSlide",
  "tear",
  "seal",
  "candy",
  "creak",
  "blowout",
  "tapeEject",
  "clip",
] as const;
export type SoundCue = (typeof SOUND_CUES)[number];

/** Looping beds: play() returns a voice you must stop(). Everything else is a one-shot. */
export const LOOPING_CUES: ReadonlySet<SoundCue> = new Set<SoundCue>(["tapeHiss", "mainsHum", "motorWhir"]);

/** Caption-mode strings, shown instead of (or alongside) the sound. */
export const SOUND_CAPTIONS: Record<SoundCue, string> = {
  tapeHiss: "[tape hiss]",
  mainsHum: "[low electrical hum]",
  cassetteClunk: "[cassette clunk]",
  motorWhir: "[tape motor whirring]",
  rewind: "[tape rewinding]",
  liftChime: "[bright three-note chime]",
  replyGlow: "[rising shimmer]",
  candleRelight: "[match strike, warm tone]",
  coffinDrop: "[wooden thud]",
  trickTreatReveal: "[door creak, candy rattle]",
  polaroidShutter: "[camera shutter, film whir]",
  summonRise: "[low bell]",
  spreadTick: "[tick]",
  stamp: "[rubber stamp thump]",
  powerOff: "[TV switching off, hiss falling away]",
  matchStrike: "[match strike]",
  paperSlide: "[paper sliding]",
  tear: "[paper tearing]",
  seal: "[wax seal pressed]",
  candy: "[sweets rattling]",
  creak: "[cupboard door creaking]",
  blowout: "[candle blown out]",
  tapeEject: "[tape ejecting]",
  clip: "[clothespin clicks shut]",
};

/**
 * Recorded cues: cue → file stem in public/sound/ (`<stem>.webm` Opus, `<stem>.m4a` AAC). Loaded after the first
 * gesture; until a file has decoded, the synth recipe plays instead (or nothing, with the caption still shown).
 */
export const SAMPLE_CUES: Partial<Record<SoundCue, string>> = {
  cassetteClunk: "tape-insert",
  tapeEject: "tape-eject",
  powerOff: "power-off",
  matchStrike: "match",
  candleRelight: "match",
  liftChime: "chime",
  paperSlide: "paper",
  tear: "tear",
  polaroidShutter: "shutter",
  rewind: "rewind",
  coffinDrop: "knock",
  candy: "candy",
  seal: "seal",
  blowout: "blowout",
};

/** What each cue is for (also used by docs and the design-system page). */
export const SOUND_USES: Record<SoundCue, string> = {
  tapeHiss: "Under the tape",
  mainsHum: "Under the tape (50 Hz in India, 60 Hz in the US)",
  cassetteClunk: "Tape insert; eject on lift",
  motorWhir: "Tape playing",
  rewind: "Rewinds (motor pitch-up)",
  liftChime: "Curse lifted",
  replyGlow: "A candle turns green (they replied)",
  candleRelight: "Any relight",
  coffinDrop: "A Coffin Drop piece lands",
  trickTreatReveal: "Trick or Treat reveal",
  polaroidShutter: "Polaroid posted",
  summonRise: "A rising summon (muted by default)",
  spreadTick: "Spread node burn-in (pitch by depth)",
  stamp: "A stamp lands (Accept, Sent, Vote, Rewound)",
  powerOff: "The TV dies at the lift (H2)",
  matchStrike: "A match flares (the lift, /r, relights)",
  paperSlide: "A slip slides in",
  tear: "An envelope or ticket stub tears",
  seal: "Trick or Treat: a choice is sealed",
  candy: "Trick or Treat: candy",
  creak: "Trick or Treat: the doors open",
  blowout: "A candle goes to embers",
  tapeEject: "A tape ejects",
  clip: "A Polaroid is pegged to the string (H5)",
};

export interface CueOptions {
  /** spreadTick: chain depth; the pitch rises a semitone per level (wraps every two octaves). */
  depth?: number;
  /** mainsHum: override the mains frequency (defaults to the device time zone's grid). */
  hz?: 50 | 60;
  /** Linear gain multiplier on top of the cue's level (0–1). */
  volume?: number;
}
