// /t/[token] — tape landing (§17.2.2). The GET only reads (crawler-safe, FR-LINK-002): no claim, no counters.
import type { Metadata } from "next";
import { tapeLinkInfo } from "@/lib/server/links";
import { TapeLanding } from "@/features/curse/TapeLanding";

type Props = { params: Promise<{ token: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  return {
    title: "YOU'VE BEEN CURSED",
    description: "7 days. Only kindness lifts it.",
    openGraph: { type: "website", title: "YOU'VE BEEN CURSED", description: "7 days. Only kindness lifts it.", url: `/t/${token}` },
    twitter: { card: "summary_large_image", title: "YOU'VE BEEN CURSED", description: "7 days. Only kindness lifts it." },
    robots: { index: false, follow: false },
  };
}

export default async function TapePage({ params }: Props) {
  const { token } = await params;
  const info = await tapeLinkInfo(token);
  return <TapeLanding token={token} live={info.live} depth={info.depth} parentCity={info.city} />;
}
