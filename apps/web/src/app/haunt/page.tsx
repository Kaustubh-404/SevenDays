// /haunt — The Haunt home (§17.2.9). Everything personal loads client-side through lib/api.ts.
import type { Metadata } from "next";
import { HauntHome } from "@/features/haunt/HauntHome";

export const metadata: Metadata = { title: "The Haunt", robots: { index: false, follow: false } };

export default function HauntPage() {
  return <HauntHome />;
}
