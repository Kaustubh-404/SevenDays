// Web Audio recipes for every cue in §17.7. Each recipe builds a tiny node graph into `out`
// (the engine's master bus) and returns a Voice. One-shots clean themselves up; loops run until
// stop(). Levels follow the spec table (dBFS relative to the master bus).
import type { CueOptions, SoundCue } from "./cues";
import { deviceMainsHz } from "./mains";

export interface Voice {
  /** Fade out (default 120 ms) and release the nodes. Safe to call more than once. */
  stop(fadeMs?: number): void;
}

export const SILENT_VOICE: Voice = { stop() {} };

type Recipe = (ctx: AudioContext, out: AudioNode, opts: CueOptions) => Voice;

const db = (d: number): number => Math.pow(10, d / 20);
const EPS = 0.0001;

// ── Noise buffers (cached per context) ────────────────────────────────────────────────────────────
const noiseCache = new WeakMap<BaseAudioContext, { white: AudioBuffer; pink: AudioBuffer }>();

function noise(ctx: BaseAudioContext, kind: "white" | "pink"): AudioBuffer {
  let entry = noiseCache.get(ctx);
  if (!entry) {
    const len = Math.floor(ctx.sampleRate * 2);
    const white = ctx.createBuffer(1, len, ctx.sampleRate);
    const pink = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = white.getChannelData(0);
    const p = pink.getChannelData(0);
    // Paul Kellet's economy pink filter.
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const x = Math.random() * 2 - 1;
      w[i] = x;
      b0 = 0.99886 * b0 + x * 0.0555179;
      b1 = 0.99332 * b1 + x * 0.0750759;
      b2 = 0.969 * b2 + x * 0.153852;
      b3 = 0.8665 * b3 + x * 0.3104856;
      b4 = 0.55 * b4 + x * 0.5329522;
      b5 = -0.7616 * b5 - x * 0.016898;
      p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11;
      b6 = x * 0.115926;
    }
    entry = { white, pink };
    noiseCache.set(ctx, entry);
  }
  return entry[kind];
}

function noiseSource(ctx: AudioContext, kind: "white" | "pink", loop = false): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx, kind);
  src.loop = loop;
  return src;
}

function filter(ctx: AudioContext, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function gain(ctx: AudioContext, value = 0): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

/** A percussive envelope: attack to `peak`, exponential decay to silence. */
function pluck(param: AudioParam, t: number, peak: number, attack: number, decay: number): void {
  param.cancelScheduledValues(t);
  param.setValueAtTime(EPS, t);
  param.linearRampToValueAtTime(peak, t + attack);
  param.exponentialRampToValueAtTime(EPS, t + attack + decay);
}

/** Collects sources so a one-shot can be stopped early and disconnected when finished. */
function oneShot(ctx: AudioContext, bus: GainNode, sources: AudioScheduledSourceNode[], endAt: number): Voice {
  let stopped = false;
  const release = () => {
    try {
      bus.disconnect();
    } catch {
      // already disconnected
    }
  };
  const last = sources[sources.length - 1];
  if (last) last.onended = release;
  for (const s of sources) {
    try {
      s.stop(endAt + 0.05);
    } catch {
      // not started
    }
  }
  return {
    stop(fadeMs = 80) {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setTargetAtTime(0, t, Math.max(fadeMs, 1) / 3000);
      for (const s of sources) {
        try {
          s.stop(t + fadeMs / 1000 + 0.05);
        } catch {
          // already stopped
        }
      }
    },
  };
}

/** A looping bed with a fade-in; stop() fades out and stops every source. */
function loopVoice(ctx: AudioContext, bus: GainNode, sources: AudioScheduledSourceNode[], level: number): Voice {
  const t = ctx.currentTime;
  bus.gain.setValueAtTime(0, t);
  bus.gain.linearRampToValueAtTime(level, t + 0.4);
  for (const s of sources) s.start(t);
  let stopped = false;
  return {
    stop(fadeMs = 300) {
      if (stopped) return;
      stopped = true;
      const now = ctx.currentTime;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.linearRampToValueAtTime(0, now + fadeMs / 1000);
      for (const s of sources) {
        try {
          s.stop(now + fadeMs / 1000 + 0.05);
        } catch {
          // already stopped
        }
      }
      const last = sources[sources.length - 1];
      if (last) {
        last.onended = () => {
          try {
            bus.disconnect();
          } catch {
            // ignore
          }
        };
      }
    },
  };
}

// ── Recipes ───────────────────────────────────────────────────────────────────────────────────────

/** Tape hiss: pink noise → low-pass 6 kHz, −30 dB. */
const tapeHiss: Recipe = (ctx, out, o) => {
  const bus = gain(ctx);
  const src = noiseSource(ctx, "pink", true);
  src.connect(filter(ctx, "lowpass", 6000)).connect(bus).connect(out);
  return loopVoice(ctx, bus, [src], db(-30) * (o.volume ?? 1));
};

/** Mains hum: 50 Hz (IST) or 60 Hz (US) sine, −36 dB, with a faint second harmonic. */
const mainsHum: Recipe = (ctx, out, o) => {
  const hz = o.hz ?? deviceMainsHz();
  const bus = gain(ctx);
  const f1 = ctx.createOscillator();
  f1.frequency.value = hz;
  const f2 = ctx.createOscillator();
  f2.frequency.value = hz * 2;
  const h2 = gain(ctx, 0.25);
  f1.connect(bus);
  f2.connect(h2).connect(bus);
  bus.connect(out);
  return loopVoice(ctx, bus, [f1, f2], db(-36) * (o.volume ?? 1));
};

/** Motor whir: sawtooth 110 Hz with a slow wow LFO, low-passed. */
const motorWhir: Recipe = (ctx, out, o) => {
  const bus = gain(ctx);
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.value = 110;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.35;
  const depth = gain(ctx, 1.6);
  lfo.connect(depth).connect(osc.frequency);
  osc.connect(filter(ctx, "lowpass", 420, 1.2)).connect(bus).connect(out);
  return loopVoice(ctx, bus, [osc, lfo], db(-34) * (o.volume ?? 1));
};

/** Rewind: the motor whir pitching up (110 → 440 Hz) with an opening filter, ~0.7 s. */
const rewind: Recipe = (ctx, out, o) => {
  const t = ctx.currentTime;
  const bus = gain(ctx, 1);
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(110, t);
  osc.frequency.exponentialRampToValueAtTime(440, t + 0.6);
  const lp = filter(ctx, "lowpass", 600, 1.4);
  lp.frequency.setValueAtTime(600, t);
  lp.frequency.exponentialRampToValueAtTime(2400, t + 0.6);
  const env = gain(ctx);
  env.gain.setValueAtTime(EPS, t);
  env.gain.linearRampToValueAtTime(db(-26) * (o.volume ?? 1), t + 0.06);
  env.gain.setValueAtTime(db(-26) * (o.volume ?? 1), t + 0.5);
  env.gain.exponentialRampToValueAtTime(EPS, t + 0.72);
  osc.connect(lp).connect(env).connect(bus).connect(out);
  osc.start(t);
  return oneShot(ctx, bus, [osc], t + 0.75);
};

/** Cassette clunk: a 30 ms noise burst + an 80 Hz thump. */
const cassetteClunk: Recipe = (ctx, out, o) => {
  const t = ctx.currentTime;
  const v = o.volume ?? 1;
  const bus = gain(ctx, 1);
  const n = noiseSource(ctx, "white");
  const ng = gain(ctx);
  pluck(ng.gain, t, db(-14) * v, 0.002, 0.028);
  n.connect(filter(ctx, "bandpass", 1400, 0.9)).connect(ng).connect(bus);
  const thump = ctx.createOscillator();
  thump.frequency.setValueAtTime(80, t);
  thump.frequency.exponentialRampToValueAtTime(48, t + 0.12);
  const tg = gain(ctx);
  pluck(tg.gain, t, db(-8) * v, 0.004, 0.16);
  thump.connect(tg).connect(bus);
  bus.connect(out);
  n.start(t, Math.random());
  thump.start(t);
  return oneShot(ctx, bus, [n, thump], t + 0.2);
};

/** Lift chime: sine triad C5–E5–G5, 1.2 s decay (slightly arpeggiated). */
const liftChime: Recipe = (ctx, out, o) => {
  const t = ctx.currentTime;
  const v = o.volume ?? 1;
  const bus = gain(ctx, 1);
  const notes = [523.25, 659.25, 783.99];
  const sources: OscillatorNode[] = [];
  notes.forEach((f, i) => {
    const start = t + i * 0.07;
    for (const [mult, level] of [
      [1, db(-16)],
      [2, db(-30)],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.frequency.value = f * mult;
      const g = gain(ctx);
      pluck(g.gain, start, level * v, 0.012, 1.2);
      osc.connect(g).connect(bus);
      osc.start(start);
      sources.push(osc);
    }
  });
  bus.connect(out);
  return oneShot(ctx, bus, sources, t + 0.14 + 1.25);
};

/** Reply glow: sine 880 → 1320 Hz glide + a soft shimmer. */
const replyGlow: Recipe = (ctx, out, o) => {
  const t = ctx.currentTime;
  const v = o.volume ?? 1;
  const bus = gain(ctx, 1);
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(880, t);
  osc.frequency.exponentialRampToValueAtTime(1320, t + 0.35);
  const g = gain(ctx);
  pluck(g.gain, t, db(-18) * v, 0.03, 0.9);
  osc.connect(g).connect(bus);
  const s1 = ctx.createOscillator();
  const s2 = ctx.createOscillator();
  s1.frequency.value = 2640;
  s2.frequency.value = 2647; // beating = shimmer
  const sg = gain(ctx);
  pluck(sg.gain, t + 0.15, db(-36) * v, 0.15, 0.8);
  s1.connect(sg);
  s2.connect(sg);
  sg.connect(bus);
  bus.connect(out);
  osc.start(t);
  s1.start(t);
  s2.start(t);
  return oneShot(ctx, bus, [osc, s1, s2], t + 1.15);
};

/** Candle relight: a 40 ms noise "strike" + a warm 660 Hz sine, 400 ms. */
const candleRelight: Recipe = (ctx, out, o) => {
  const t = ctx.currentTime;
  const v = o.volume ?? 1;
  const bus = gain(ctx, 1);
  const n = noiseSource(ctx, "white");
  const ng = gain(ctx);
  pluck(ng.gain, t, db(-18) * v, 0.003, 0.037);
  n.connect(filter(ctx, "highpass", 2500)).connect(ng).connect(bus);
  const tone = ctx.createOscillator();
  tone.frequency.value = 660;
  const warm = ctx.createOscillator();
  warm.type = "triangle";
  warm.frequency.value = 330;
  const tg = gain(ctx);
  tg.gain.setValueAtTime(EPS, t + 0.03);
  tg.gain.linearRampToValueAtTime(db(-20) * v, t + 0.09);
  tg.gain.exponentialRampToValueAtTime(EPS, t + 0.43);
  const wg = gain(ctx, 0.35);
  tone.connect(tg);
  warm.connect(wg).connect(tg);
  tg.connect(bus);
  bus.connect(out);
  n.start(t, Math.random());
  tone.start(t);
  warm.start(t);
  return oneShot(ctx, bus, [n, tone, warm], t + 0.45);
};

/** Coffin drop: a 60 Hz thump + a 2 kHz wood click, 120 ms. */
const coffinDrop: Recipe = (ctx, out, o) => {
  const t = ctx.currentTime;
  const v = o.volume ?? 1;
  const bus = gain(ctx, 1);
  const thump = ctx.createOscillator();
  thump.frequency.setValueAtTime(60, t);
  thump.frequency.exponentialRampToValueAtTime(40, t + 0.12);
  const tg = gain(ctx);
  pluck(tg.gain, t, db(-8) * v, 0.003, 0.117);
  thump.connect(tg).connect(bus);
  const n = noiseSource(ctx, "white");
  const ng = gain(ctx);
  pluck(ng.gain, t, db(-14) * v, 0.001, 0.025);
  n.connect(filter(ctx, "bandpass", 2000, 6)).connect(ng).connect(bus);
  bus.connect(out);
  thump.start(t);
  n.start(t, Math.random());
  return oneShot(ctx, bus, [n, thump], t + 0.13);
};

/** Trick/treat reveal: a creak (resonant noise sweep with crackle) then a candy rattle. */
const trickTreatReveal: Recipe = (ctx, out, o) => {
  const t = ctx.currentTime;
  const v = o.volume ?? 1;
  const bus = gain(ctx, 1);
  // Creak: 0–0.5 s.
  const n = noiseSource(ctx, "white", true);
  const bp = filter(ctx, "bandpass", 300, 14);
  bp.frequency.setValueAtTime(300, t);
  bp.frequency.exponentialRampToValueAtTime(900, t + 0.5);
  const crackle = gain(ctx, 0);
  const lfo = ctx.createOscillator();
  lfo.type = "square";
  lfo.frequency.setValueAtTime(22, t);
  lfo.frequency.linearRampToValueAtTime(34, t + 0.5);
  const lfoDepth = gain(ctx, 0.5);
  lfo.connect(lfoDepth).connect(crackle.gain);
  const cg = gain(ctx);
  cg.gain.setValueAtTime(EPS, t);
  cg.gain.linearRampToValueAtTime(db(-6) * v, t + 0.08);
  cg.gain.setValueAtTime(db(-6) * v, t + 0.42);
  cg.gain.exponentialRampToValueAtTime(EPS, t + 0.52);
  n.connect(bp).connect(crackle).connect(cg).connect(bus);
  const sources: AudioScheduledSourceNode[] = [n, lfo];
  n.start(t);
  lfo.start(t);
  // Rattle: 14 granular clicks between 0.55 and 0.95 s.
  for (let i = 0; i < 14; i++) {
    const at = t + 0.55 + Math.random() * 0.4;
    const click = noiseSource(ctx, "white");
    const g = gain(ctx);
    pluck(g.gain, at, db(-20 + Math.random() * 6) * v, 0.001, 0.006);
    click.connect(filter(ctx, "bandpass", 3500 + Math.random() * 2000, 4)).connect(g).connect(bus);
    click.start(at, Math.random());
    sources.push(click);
  }
  bus.connect(out);
  return oneShot(ctx, bus, sources, t + 1.0);
};

/** Polaroid shutter: a 15 ms click + a 300 ms film-motor whir. */
const polaroidShutter: Recipe = (ctx, out, o) => {
  const t = ctx.currentTime;
  const v = o.volume ?? 1;
  const bus = gain(ctx, 1);
  const n = noiseSource(ctx, "white");
  const ng = gain(ctx);
  pluck(ng.gain, t, db(-12) * v, 0.001, 0.014);
  n.connect(filter(ctx, "highpass", 3000)).connect(ng).connect(bus);
  const motor = ctx.createOscillator();
  motor.type = "sawtooth";
  motor.frequency.setValueAtTime(180, t + 0.03);
  motor.frequency.linearRampToValueAtTime(150, t + 0.33);
  const mg = gain(ctx);
  mg.gain.setValueAtTime(EPS, t + 0.03);
  mg.gain.linearRampToValueAtTime(db(-26) * v, t + 0.06);
  mg.gain.setValueAtTime(db(-26) * v, t + 0.28);
  mg.gain.exponentialRampToValueAtTime(EPS, t + 0.34);
  motor.connect(filter(ctx, "lowpass", 900, 1)).connect(mg).connect(bus);
  bus.connect(out);
  n.start(t, Math.random());
  motor.start(t + 0.03);
  return oneShot(ctx, bus, [n, motor], t + 0.36);
};

/** Summon rise: a low 110 Hz bell (inharmonic partials), 2 s decay, −24 dB. */
const summonRise: Recipe = (ctx, out, o) => {
  const t = ctx.currentTime;
  const v = o.volume ?? 1;
  const bus = gain(ctx, 1);
  const partials: ReadonlyArray<readonly [number, number, number]> = [
    [1, 1, 2.0],
    [2.0, 0.5, 1.4],
    [2.76, 0.35, 1.0],
    [5.4, 0.15, 0.6],
  ];
  const sources: OscillatorNode[] = [];
  for (const [ratio, level, decay] of partials) {
    const osc = ctx.createOscillator();
    osc.frequency.value = 110 * ratio;
    const g = gain(ctx);
    pluck(g.gain, t, db(-24) * level * v, 0.008, decay);
    osc.connect(g).connect(bus);
    osc.start(t);
    sources.push(osc);
  }
  bus.connect(out);
  return oneShot(ctx, bus, sources, t + 2.05);
};

/** Spread tick: a 20 ms tick; the pitch rises a semitone per depth level (wraps every 2 octaves). */
const spreadTick: Recipe = (ctx, out, o) => {
  const t = ctx.currentTime;
  const v = o.volume ?? 1;
  const depth = Math.max(0, Math.floor(o.depth ?? 0)) % 24;
  const bus = gain(ctx, 1);
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.value = 660 * Math.pow(2, depth / 12);
  const g = gain(ctx);
  pluck(g.gain, t, db(-22) * v, 0.002, 0.018);
  osc.connect(g).connect(bus).connect(out);
  osc.start(t);
  return oneShot(ctx, bus, [osc], t + 0.022);
};

export const RECIPES: Record<SoundCue, Recipe> = {
  tapeHiss,
  mainsHum,
  cassetteClunk,
  motorWhir,
  rewind,
  liftChime,
  replyGlow,
  candleRelight,
  coffinDrop,
  trickTreatReveal,
  polaroidShutter,
  summonRise,
  spreadTick,
  // Recorded cues with no recording decoded yet fall back to the nearest synth (see SAMPLE_CUES).
  stamp: coffinDrop,
  powerOff: cassetteClunk,
  matchStrike: candleRelight,
  paperSlide: (ctx, out, o) => spreadTick(ctx, out, { ...o, volume: (o.volume ?? 1) * 0.4 }),
  tear: (ctx, out, o) => spreadTick(ctx, out, { ...o, volume: (o.volume ?? 1) * 0.4 }),
  seal: coffinDrop,
  candy: trickTreatReveal,
  creak: trickTreatReveal,
  blowout: (ctx, out, o) => spreadTick(ctx, out, { ...o, volume: (o.volume ?? 1) * 0.3 }),
  tapeEject: cassetteClunk,
  // A clothespin snapping shut: a short, higher tick.
  clip: (ctx, out, o) => spreadTick(ctx, out, { ...o, depth: 7, volume: (o.volume ?? 1) * 0.6 }),
};
