// /arcade/kavya/[kind] — practise with Kavya (DEMO GHOST · bot), entirely on this device (FR-ENGINE-010).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ROOM_KINDS, GAME_NAMES, type RoomKind } from "@sd/contracts";
import { KavyaRoom } from "@/features/arcade/KavyaRoom";
import { flag } from "@/lib/flags";

type Props = { params: Promise<{ kind: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { kind } = await params;
  const name = (ROOM_KINDS as readonly string[]).includes(kind)
    ? GAME_NAMES[kind as RoomKind]
    : "Arcade";
  return {
    title: `${name} with Kavya (DEMO GHOST · bot)`,
    robots: { index: false, follow: false },
  };
}

export default async function KavyaPage({ params }: Props) {
  const { kind } = await params;
  if (!(ROOM_KINDS as readonly string[]).includes(kind)) notFound();
  if (kind === "tracking" && !flag("tracking")) notFound();
  return <KavyaRoom kind={kind as RoomKind} />;
}
