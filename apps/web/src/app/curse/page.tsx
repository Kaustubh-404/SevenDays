// /curse — the active curse flow (§17.2.4). Client-rendered from GET /api/me + local state; no chrome (AppChrome).
import type { Metadata } from "next";
import { CurseFlow } from "@/features/curse/CurseFlow";

export const metadata: Metadata = {
  title: "Your tape",
  robots: { index: false, follow: false },
};

export default function CursePage() {
  return <CurseFlow />;
}
