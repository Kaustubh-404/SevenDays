// Root not-found (ui-brief §6 States): the chewed tape, "This tape got eaten by the VCR." + home. Never reveals whether
// a token or handle existed.
import type { Metadata } from "next";
import { EatenTapeScreen } from "@/components/shared/StateScreens";

export const metadata: Metadata = { title: "This tape got eaten by the VCR", robots: { index: false, follow: false } };

export default function NotFound() {
  return <EatenTapeScreen />;
}
