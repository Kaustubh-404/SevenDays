// /demo — the 60-second demo path (§17.3, FR-DEMO-001…006). No login; the shell renders it without chrome.
import type { Metadata } from "next";
import { DemoView } from "@/features/demo/DemoView";

export const metadata: Metadata = {
  title: "Try it in 60 seconds",
  description:
    "A cursed tape, an AI opener that never sees your friend's name, a game with a labelled demo bot and the live Spread. No login.",
};

export default function DemoPage() {
  return <DemoView />;
}
