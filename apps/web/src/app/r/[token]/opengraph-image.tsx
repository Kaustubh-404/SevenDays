// /r/[token]/opengraph-image — a lit candle in a warm pool, "Someone remembered you" (ui-brief §6 "OG images").
// Reads nothing: the token is never looked up.
import { ghostCard, OG_CONTENT_TYPE, OG_SIZE, staticCard } from "@/lib/server/og";

export const alt = "Someone remembered you";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
  if (process.env.OG_STATIC === "1") return staticCard("og-default.jpg");
  return ghostCard();
}
