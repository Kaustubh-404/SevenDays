// Canvas text uses the same self-hosted faces as the DOM. next/font/local gives each face a hashed family name, so
// read it from its CSS variable (styles/fonts.ts) instead of hard-coding a family.
export type FaceVar = "--font-anek" | "--font-sixtyfour" | "--font-dseg7" | "--font-yatra" | "--font-shantell";

const FALLBACK: Record<FaceVar, string> = {
  "--font-anek": "system-ui, sans-serif",
  "--font-sixtyfour": "ui-monospace, monospace",
  "--font-dseg7": "ui-monospace, monospace",
  "--font-yatra": "serif",
  "--font-shantell": "cursive",
};

/** The family list for a face, e.g. `"'__anek_1a2b', 'anek Fallback'"`, with a generic fallback appended. */
export function faceFamily(face: FaceVar): string {
  if (typeof document === "undefined") return FALLBACK[face];
  const v = getComputedStyle(document.documentElement).getPropertyValue(face).trim();
  return v ? `${v}, ${FALLBACK[face]}` : FALLBACK[face];
}

/** A canvas `font` shorthand, e.g. canvasFont("--font-sixtyfour", 20) → `400 20px '__sixtyfour…', ui-monospace…`. */
export function canvasFont(face: FaceVar, px: number, weight = 400): string {
  return `${weight} ${px}px ${faceFamily(face)}`;
}

/** Wait for a face to be ready before drawing (resolves even if loading fails). */
export async function loadFace(face: FaceVar, px = 32, weight = 400): Promise<void> {
  try {
    await document.fonts.load(canvasFont(face, px, weight));
  } catch {
    // draw with the fallback
  }
}
