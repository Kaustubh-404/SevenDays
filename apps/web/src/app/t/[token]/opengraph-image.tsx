// /t/[token]/opengraph-image — 1200×630 JPEG ≤ 200 KB: the cassette slot, generic copy and the tape counter, never a
// name (FR-LINK-004/005, ui-brief §6 "OG images"). GET only reads (ADR-005).
import { tapeLinkInfo } from "@/lib/server/links";
import { OG_CONTENT_TYPE, OG_SIZE, staticCard, tapeCard } from "@/lib/server/og";

export const alt = "You've been cursed. 7 days.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (process.env.OG_STATIC === "1") return staticCard("og-default.jpg");
  const info = await tapeLinkInfo(token).catch(() => ({ depth: null, city: null }));
  return tapeCard({ depth: info.depth, city: info.city });
}
