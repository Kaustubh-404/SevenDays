// /r/[token] — ghost landing (§17.2.5). Warm, no sender text, no static. GET is side-effect free.
import type { Metadata } from "next";
import { ghostLinkInfo } from "@/lib/server/links";
import { GhostLanding } from "@/features/ghost/GhostLanding";

type Props = { params: Promise<{ token: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  return {
    title: "Someone remembered you",
    description: "A small light from someone who missed you.",
    openGraph: { type: "website", title: "Someone remembered you", description: "Tap to light it.", url: `/r/${token}` },
    twitter: { card: "summary_large_image", title: "Someone remembered you", description: "Tap to light it." },
    robots: { index: false, follow: false },
  };
}

export default async function GhostPage({ params }: Props) {
  const { token } = await params;
  const info = await ghostLinkInfo(token);
  return <GhostLanding token={token} state={info.state} priorResponse={info.response} />;
}
