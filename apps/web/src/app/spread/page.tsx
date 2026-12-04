// /spread — The Spread (§7, §17.2.7). The client view loads the anonymised projection, subscribes to the public
// `spread` channel and falls back to polling; this server component only sets metadata (no data, no side effects).
import type { Metadata } from "next";
import { Suspense } from "react";
import { SpreadView } from "@/features/spread/SpreadView";

export const metadata: Metadata = {
  title: "The Spread",
  description: "Every cursed tape, live and anonymous: a ritual circle of candles that grows outward as people text a friend they miss.",
};

export default function SpreadPage() {
  return (
    <Suspense fallback={<p className="p-8 font-osd text-display uppercase text-bone">REWINDING TAPE…</p>}>
      <SpreadView />
    </Suspense>
  );
}
