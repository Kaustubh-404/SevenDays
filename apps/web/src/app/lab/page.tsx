// /lab — Curse Lab (§17.2.21, stretch). Behind the `lab` flag; without it the page doesn't exist.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { flag } from "@/lib/flags";
import { LabView } from "@/features/lab/LabView";

export const metadata: Metadata = {
  title: "Curse Lab",
  description: "Play with the chain: seeds, open rate, passes. 2,000 simulated runs with the real rules.",
};

export default function LabPage() {
  if (!flag("lab")) notFound();
  return <LabView />;
}
