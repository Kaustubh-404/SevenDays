// Seeded variation (docs/design/ui-brief.md §2.3): every physical object gets a slight, stable rotation from a hash of
// its id, so a page looks hand-placed but never shuffles between renders. Pure.

/** FNV-1a 32-bit. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A number in [0, 1) from a string. */
export function unit(s: string): number {
  return hash32(s) / 0x1_0000_0000;
}

/** Rotation in degrees within ±max (default ±2°; Polaroids use 3). Rounded to 0.1°. */
export function seedRotation(id: string, max = 2): number {
  const m = Math.abs(Number.isFinite(max) ? max : 2);
  return Math.round((unit(id) * 2 - 1) * m * 10) / 10;
}

/** Shantell Sans bounce value 20–80 for a caption (used if the variable BNCE axis ships; see spec decisions). */
export function seedBounce(id: string): number {
  return 20 + Math.round(unit(`b:${id}`) * 60);
}
