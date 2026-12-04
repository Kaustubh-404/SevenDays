// /h/[token] — "Haunt me" bond invite (§17.2.13). GET has no side effects; Accept is a POST.
import type { Metadata } from "next";
import { bondInviteInfo } from "@/lib/server/links";
import { HauntInvite } from "@/features/haunt/HauntInvite";

type Props = { params: Promise<{ token: string }> };
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "You're invited to a Haunt",
  description: "Someone wants to keep in touch on Seven Days.",
  openGraph: { type: "website", title: "You're invited to a Haunt", description: "Someone wants to keep in touch.", images: [{ url: "/og/og-haunt.jpg", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", images: ["/og/og-haunt.jpg"] },
  robots: { index: false, follow: false },
};

export default async function HauntInvitePage({ params }: Props) {
  const { token } = await params;
  const info = await bondInviteInfo(token);
  return <HauntInvite token={token} live={info?.live ?? false} inviter={info?.inviter ?? null} />;
}
