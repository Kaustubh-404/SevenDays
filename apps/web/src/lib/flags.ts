// Feature flags from NEXT_PUBLIC_FLAGS (comma list; empty = all stretch features off).
const raw = (process.env.NEXT_PUBLIC_FLAGS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export type Flag = "pixi" | "tracking" | "citymap" | "lab";
export const flag = (f: Flag): boolean => raw.includes(f);
