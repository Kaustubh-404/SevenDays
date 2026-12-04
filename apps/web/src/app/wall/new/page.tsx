// /wall/new — post a Polaroid (§17.2.17, FR-WALL-001…004/012).
import type { Metadata } from "next";
import { NewPolaroidPage } from "@/features/wall/NewPolaroidPage";

export const metadata: Metadata = {
  title: "Post a Polaroid",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <NewPolaroidPage />;
}
