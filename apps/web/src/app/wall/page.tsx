// /wall — the Memory Wall (§17.2.16): friends-only Polaroids, newest first, no counts.
import type { Metadata } from "next";
import { WallPage } from "@/features/wall/WallPage";

export const metadata: Metadata = {
  title: "Memory Wall",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <WallPage />;
}
