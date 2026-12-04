// The `sound` singleton (spec §17.7).
//
// - Sound is OFF until the first tap: nothing plays until `sound.unlock()` runs inside a user
//   gesture handler (it creates/resumes the AudioContext synchronously in that handler).
// - Mute is persisted in localStorage (try/catch) and applies instantly through the master bus.
// - The summon-rise bell is muted by default (`setSummonEnabled(true)` opts in).
// - Caption mode: subscribe with `onCue()`; every play() emits `{cue, caption}` even when muted,
//   so captions keep working for people who can't (or won't) hear the cue.
import { SAMPLE_CUES } from "./cues";
import { PREF_KEYS, readBoolPref, writeBoolPref } from "../prefs";
import { type CueOptions, LOOPING_CUES, SOUND_CAPTIONS, type SoundCue } from "./cues";
import { RECIPES, SILENT_VOICE, type Voice } from "./synth";

export type { CueOptions, SoundCue } from "./cues";
export type { Voice } from "./synth";
export { LOOPING_CUES, SAMPLE_CUES, SOUND_CAPTIONS, SOUND_CUES, SOUND_USES } from "./cues";
export { deviceMainsHz, mainsHzForTimeZone } from "./mains";

export interface CueEvent {
  cue: SoundCue;
  caption: string;
  /** False when the cue was silent (muted, locked, or summon bell disabled). */
  audible: boolean;
}

type AudioContextCtor = typeof AudioContext;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private mutedState: boolean | null = null;
  private summonState: boolean | null = null;
  private unlocked = false;
  private lastTickAt = 0;
  private readonly voices = new Set<Voice>();
  private readonly listeners = new Set<() => void>();
  private readonly cueListeners = new Set<(e: CueEvent) => void>();
  private visibilityBound = false;
  private readonly samples = new Map<string, HTMLAudioElement>();
  private samplesRequested = false;

  /**
   * Preload the recorded cues (≤ 120 KB in total), once, after the first gesture. They are static media files loaded
   * like images (an <audio> element each), routed through the master bus so mute applies.
   */
  private loadSamples(): void {
    if (this.samplesRequested || !this.ctx || !this.master || typeof Audio === "undefined") return;
    this.samplesRequested = true;
    const probe = new Audio();
    const ext = probe.canPlayType('audio/webm; codecs="opus"') ? "webm" : "m4a";
    for (const stem of new Set(Object.values(SAMPLE_CUES))) {
      try {
        const el = new Audio(`/sound/${stem}.${ext}`);
        el.preload = "auto";
        this.ctx.createMediaElementSource(el).connect(this.master);
        this.samples.set(stem, el);
      } catch {
        // the synth fallback keeps playing
      }
    }
  }

  private playSample(cue: SoundCue, opts: CueOptions): Voice | null {
    const stem = SAMPLE_CUES[cue];
    const el = stem ? this.samples.get(stem) : undefined;
    // HAVE_ENOUGH_DATA = 4; until then the synth plays.
    if (!el || el.readyState < 4) return null;
    el.volume = Math.min(1, Math.max(0, (opts.volume ?? 1) * 0.8));
    el.currentTime = 0;
    void el.play().catch(() => {});
    return {
      stop: () => {
        el.pause();
      },
    };
  }

  /**
   * Call synchronously inside a click/tap/keydown handler. Creates or resumes the AudioContext
   * (the autoplay policy only allows this during a user gesture). Resolves true once running.
   */
  unlock(): Promise<boolean> {
    if (typeof window === "undefined") return Promise.resolve(false);
    try {
      if (!this.ctx) {
        const Ctor: AudioContextCtor | undefined =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
        if (!Ctor) return Promise.resolve(false);
        const ctx = new Ctor({ latencyHint: "interactive" });
        const master = ctx.createGain();
        master.gain.value = this.isMuted() ? 0 : 1;
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.knee.value = 6;
        limiter.ratio.value = 8;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.2;
        master.connect(limiter).connect(ctx.destination);
        this.ctx = ctx;
        this.master = master;
      }
      const ctx = this.ctx;
      // iOS Safari: start a 1-sample silent buffer inside the gesture to fully unlock output.
      const blip = ctx.createBufferSource();
      blip.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      blip.connect(ctx.destination);
      blip.start(0);
      const resumed = ctx.state === "running" ? Promise.resolve() : ctx.resume();
      this.unlocked = true;
      this.bindVisibility();
      this.loadSamples();
      this.emit();
      return resumed.then(
        () => true,
        () => false,
      );
    } catch {
      return Promise.resolve(false);
    }
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  /** Play a cue. Returns a Voice; looping cues (hiss, hum, whir) keep going until stop(). */
  play(cue: SoundCue, opts: CueOptions = {}): Voice {
    const summonBlocked = cue === "summonRise" && !this.isSummonEnabled();
    const ctx = this.ctx;
    const audible = Boolean(ctx && this.master && this.unlocked && !this.isMuted() && !summonBlocked);
    this.emitCue({ cue, caption: SOUND_CAPTIONS[cue], audible });
    if (!ctx || !this.master || !this.unlocked || summonBlocked) return SILENT_VOICE;
    // One-shots are skipped while muted; loops still start (silently) so unmuting brings them back.
    if (this.isMuted() && !LOOPING_CUES.has(cue)) return SILENT_VOICE;
    if (cue === "spreadTick") {
      // Burn-in can fire dozens of ticks; merge ticks closer than 25 ms so they never buzz.
      const now = ctx.currentTime;
      if (now - this.lastTickAt < 0.025) return SILENT_VOICE;
      this.lastTickAt = now;
    }
    try {
      const sampled = this.playSample(cue, opts);
      if (sampled) return sampled;
      const voice = RECIPES[cue](ctx, this.master, opts);
      if (!LOOPING_CUES.has(cue)) return voice;
      const tracked: Voice = {
        stop: (fadeMs?: number) => {
          this.voices.delete(tracked);
          voice.stop(fadeMs);
        },
      };
      this.voices.add(tracked);
      return tracked;
    } catch {
      return SILENT_VOICE;
    }
  }

  /** Stop every looping bed (e.g. when the tape ends or the page hides). */
  stopAll(fadeMs = 200): void {
    for (const v of [...this.voices]) v.stop(fadeMs);
    this.voices.clear();
  }

  isMuted(): boolean {
    if (this.mutedState === null) this.mutedState = readBoolPref(PREF_KEYS.soundMuted, false);
    return this.mutedState;
  }

  setMuted(muted: boolean): void {
    this.mutedState = muted;
    writeBoolPref(PREF_KEYS.soundMuted, muted);
    if (this.ctx && this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(muted ? 0 : 1, t, 0.04);
    }
    this.emit();
  }

  toggleMuted(): boolean {
    this.setMuted(!this.isMuted());
    return this.isMuted();
  }

  isSummonEnabled(): boolean {
    if (this.summonState === null) this.summonState = readBoolPref(PREF_KEYS.summonSound, false);
    return this.summonState;
  }

  setSummonEnabled(on: boolean): void {
    this.summonState = on;
    writeBoolPref(PREF_KEYS.summonSound, on);
    this.emit();
  }

  captionFor(cue: SoundCue): string {
    return SOUND_CAPTIONS[cue];
  }

  /** useSyncExternalStore-compatible subscription to mute/unlock/summon changes. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Caption mode: called for every play() with the cue's caption. */
  onCue(listener: (e: CueEvent) => void): () => void {
    this.cueListeners.add(listener);
    return () => {
      this.cueListeners.delete(listener);
    };
  }

  private emit(): void {
    for (const l of [...this.listeners]) l();
  }

  private emitCue(e: CueEvent): void {
    for (const l of [...this.cueListeners]) {
      try {
        l(e);
      } catch {
        // a broken listener must never break sound
      }
    }
  }

  /** Suspend audio while the tab is hidden; resume when it returns (if it was unlocked). */
  private bindVisibility(): void {
    if (this.visibilityBound || typeof document === "undefined") return;
    this.visibilityBound = true;
    document.addEventListener("visibilitychange", () => {
      const ctx = this.ctx;
      if (!ctx) return;
      if (document.visibilityState === "hidden") void ctx.suspend().catch(() => {});
      else if (this.unlocked) void ctx.resume().catch(() => {});
    });
  }
}

export const sound = new SoundEngine();
export type { SoundEngine };
