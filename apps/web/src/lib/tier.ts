// Device effect tiers (docs/design/ui-brief.md §4, playbook §2). Client only, never during SSR.
// Order: Calm → Save-Data and static hints → WebGL2 probe → frame-time probe → battery. Cached in localStorage
// (sd.fxTier) and copied onto <html data-tier> before first paint by public/calm-init.js. A runtime governor demotes
// (never promotes) within a session when frames run slow. The decision logic is pure (decideTier) and property-tested.

export type Tier = "high" | "mid" | "low" | "calm";
export { TIER_STORAGE_KEY as TIER_KEY } from "./prefs";
import { TIER_STORAGE_KEY as TIER_KEY } from "./prefs";
const ORDER: Tier[] = ["high", "mid", "low", "calm"];

export interface TierHints {
  calm: boolean;
  saveData?: boolean | undefined;
  effectiveType?: string | undefined;
  deviceMemory?: number | undefined;
  cores?: number | undefined;
  ios: boolean;
  coarse: boolean;
  webgl2: boolean;
  /** frame-time percentiles in ms */
  p50: number;
  p90: number;
  battery?: { charging: boolean; level: number } | undefined;
}

/** Pure tier decision from hints (UIP-03). */
export function decideTier(h: TierHints): Tier {
  if (h.calm) return "calm";
  if (h.saveData || /(^|-)2g$/.test(h.effectiveType ?? "")) return "low";
  const mem = h.deviceMemory;
  const cores = h.ios ? undefined : h.cores;
  let t: Exclude<Tier, "calm">;
  if (mem !== undefined && mem <= 2) t = "low";
  else if (h.coarse && !h.ios) {
    if (mem !== undefined && mem >= 8 && (cores ?? 0) >= 8) t = "high";
    else t = mem !== undefined && mem <= 3 ? "low" : "mid";
  } else t = "high";
  if (t === "high" && !h.webgl2) t = "mid";
  if (h.p50 > 30) t = "low";
  else if (h.p90 > 22 && t === "high") t = "mid";
  else if (h.p90 > 34) t = "low";
  if (h.battery && !h.battery.charging && h.battery.level < 0.2) t = "low";
  return t;
}

/** One step down (never up). calm stays calm. */
export function demote(t: Tier): Tier {
  if (t === "calm") return "calm";
  return ORDER[Math.min(ORDER.indexOf(t) + 1, 2)]!;
}

/** The lower (more conservative) of two tiers. */
export function lower(a: Tier, b: Tier): Tier {
  return ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b;
}

type Nav = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
  getBattery?: () => Promise<{ charging: boolean; level: number }>;
};

const isIOS = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function webgl2Ok(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true, powerPreference: "low-power" });
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

function probeFrames(ms = 1000): Promise<{ p50: number; p90: number }> {
  return new Promise((resolve) => {
    const d: number[] = [];
    let last = performance.now();
    const end = last + ms;
    const tick = (t: number) => {
      d.push(t - last);
      last = t;
      if (t < end) requestAnimationFrame(tick);
      else {
        d.sort((a, b) => a - b);
        resolve({ p50: d[d.length >> 1] ?? 16, p90: d[Math.floor(d.length * 0.9)] ?? 16 });
      }
    };
    requestAnimationFrame(tick);
  });
}

export function readCachedTier(): Tier | null {
  try {
    const v = window.localStorage.getItem(TIER_KEY);
    return v === "high" || v === "mid" || v === "low" ? v : null;
  } catch {
    return null;
  }
}

export function applyTier(t: Tier): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-tier", t);
}

export async function resolveTier(calm: boolean): Promise<Tier> {
  const n = navigator as Nav;
  const { p50, p90 } = document.visibilityState === "visible" ? await probeFrames() : { p50: 16, p90: 16 };
  const battery = await n.getBattery?.().catch(() => undefined);
  return decideTier({
    calm,
    saveData: n.connection?.saveData,
    effectiveType: n.connection?.effectiveType,
    deviceMemory: n.deviceMemory,
    cores: navigator.hardwareConcurrency,
    ios: isIOS(),
    coarse: matchMedia("(pointer: coarse)").matches,
    webgl2: webgl2Ok(),
    p50,
    p90,
    battery,
  });
}

let sessionTier: Tier | null = null;

/** Run once on the client after first paint. Calm always wins; a cached tier is only ever lowered. */
export async function initTier(calm: boolean): Promise<Tier> {
  const cached = readCachedTier();
  if (calm) {
    applyTier("calm");
    return "calm";
  }
  const measured = await resolveTier(false);
  const t = cached ? lower(cached, measured) : measured;
  sessionTier = sessionTier ? lower(sessionTier, t) : t;
  try {
    if (sessionTier !== "calm") window.localStorage.setItem(TIER_KEY, measured);
  } catch {
    // storage unavailable
  }
  applyTier(sessionTier);
  return sessionTier;
}

/**
 * The runtime governor: feed it frame deltas while a JS-driven effect runs. When the EMA stays above 1.5× the target
 * for 2 s, it demotes one tier for the session.
 */
export function createGovernor(targetMs = 1000 / 30, onDemote?: (t: Tier) => void) {
  let ema = targetMs;
  let slowSince = -1;
  return (deltaMs: number, now: number) => {
    ema = ema * 0.9 + deltaMs * 0.1;
    if (ema > targetMs * 1.5) {
      if (slowSince < 0) slowSince = now;
      else if (now - slowSince > 2000) {
        slowSince = -1;
        const cur = sessionTier ?? (document.documentElement.getAttribute("data-tier") as Tier | null) ?? "mid";
        const next = demote(cur);
        if (next !== cur) {
          sessionTier = next;
          applyTier(next);
          onDemote?.(next);
        }
      }
    } else slowSince = -1;
  };
}

/** The current tier as set on <html> (SSR: "mid"). */
export function currentTier(): Tier {
  if (typeof document === "undefined") return "mid";
  const v = document.documentElement.getAttribute("data-tier");
  return v === "high" || v === "mid" || v === "low" || v === "calm" ? v : "mid";
}
