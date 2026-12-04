// /summons — plans with your bonds that rise until they happen (§17.2.18, FR-SUMMON-001…009).
import type { Metadata } from "next";
import { Suspense } from "react";
import { SummonsPage } from "@/features/summons/SummonsPage";

export const metadata: Metadata = {
  title: "Summons",
  robots: { index: false, follow: false },
};

export default function Page() {
  // useSearchParams (?new=1, ?with=<handle>) needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <SummonsPage />
    </Suspense>
  );
}
