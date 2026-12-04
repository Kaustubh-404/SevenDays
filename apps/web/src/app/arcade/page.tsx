// /arcade — the game hub (§17.2.14, §9.8). `?room=<id>` opens one of your rooms in place; `?with=<handle>`
// preselects a bond. Rendering is client-side (bonds and rooms need the player's session).
import type { Metadata } from "next";
import { ArcadePage } from "@/features/arcade/ArcadePage";

export const metadata: Metadata = {
  title: "The Arcade",
  description: "Short two-player games for you and one friend.",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined): string | null =>
  typeof v === "string" && v.length <= 64 ? v : null;

export default async function Arcade({ searchParams }: Props) {
  const sp = await searchParams;
  const room = one(sp.room);
  return (
    <ArcadePage
      room={room && /^[0-9a-f-]{36}$/i.test(room) ? room : null}
      withHandle={one(sp.with)}
    />
  );
}
