// /g/[token] — game room (§17.2.15). The join screen GET has no side effects; Join is a POST after a tap.
import type { Metadata } from "next";
import { roomLinkInfo } from "@/lib/server/links";
import { GameRoomPage } from "@/features/arcade/GameRoomPage";

type Props = { params: Promise<{ token: string }> };
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your move",
  description: "A two-player game on Seven Days.",
  openGraph: { type: "website", title: "Your move", description: "A two-player game on Seven Days.", images: [{ url: "/og/og-game.jpg", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", images: ["/og/og-game.jpg"] },
  robots: { index: false, follow: false },
};

export default async function GamePage({ params }: Props) {
  const { token } = await params;
  const room = await roomLinkInfo(token);
  return <GameRoomPage token={token} room={room} />;
}
