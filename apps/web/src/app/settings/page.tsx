// /settings — Blocked, Save your Haunt, device preferences, Delete my Haunt (FR-PROF-010, FR-PRIV-009, §8.10).
import type { Metadata } from "next";
import { SettingsView } from "@/features/haunt/SettingsView";

export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } };

export default function SettingsPage() {
  return <SettingsView />;
}
