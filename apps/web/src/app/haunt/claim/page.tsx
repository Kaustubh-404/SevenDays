// /haunt/claim — claim a handle and set up a profile (§17.2.10, FR-PROF-001…005).
import type { Metadata } from "next";
import { ClaimFlow } from "@/features/haunt/ClaimFlow";

export const metadata: Metadata = { title: "Claim your Haunt", robots: { index: false, follow: false } };

export default function ClaimPage() {
  return <ClaimFlow />;
}
