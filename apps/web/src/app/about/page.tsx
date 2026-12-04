// /about — what leaves your phone, safety, helplines, Behind the tape, credits (§17.2.20, FR-PRIV-007, FR-SAFE-006).
import type { Metadata } from "next";
import { AboutPage } from "@/features/about/AboutPage";

export const metadata: Metadata = {
  title: "About, privacy and safety",
  description: "What stays on your phone, what reaches our server, how to stay safe, and who to call if things are hard.",
};

export default function About() {
  return <AboutPage />;
}
