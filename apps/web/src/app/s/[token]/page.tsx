// /s/[token] — summon vote link (§17.2.19). Opens the vote screen for members only; never grants membership.
import type { Metadata } from "next";
import { SummonLink } from "@/features/summons/SummonLink";

type Props = { params: Promise<{ token: string }> };

export const metadata: Metadata = {
  title: "You've been summoned",
  description: "Pick a time.",
  openGraph: { type: "website", title: "You've been summoned", description: "Pick a time.", images: [{ url: "/og/og-summon.jpg", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", images: ["/og/og-summon.jpg"] },
  robots: { index: false, follow: false },
};

export default async function SummonPage({ params }: Props) {
  const { token } = await params;
  return <SummonLink token={token} />;
}
