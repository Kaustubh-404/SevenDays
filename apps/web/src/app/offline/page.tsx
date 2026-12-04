// /offline: the offline shell the service worker serves when a page can't load (public/sw.js). The VCR's blue
// "NO SIGNAL" screen (ui-brief §6 States).
import type { Metadata } from "next";
import { NoSignalScreen } from "@/components/shared/StateScreens";

export const metadata: Metadata = { title: "No signal", robots: { index: false, follow: false } };

export default function OfflinePage() {
  return <NoSignalScreen />;
}
