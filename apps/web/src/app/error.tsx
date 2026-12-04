"use client";
// Route error boundary (ui-brief §6 States): "PLEASE STAND BY" with "Rukawat ke liye khed hai" underneath, a sentence
// that says what went wrong (our side, not yours) and a retry. No error details are shown; the report carries only
// the error class, bundle position, folded route and digest (FR-OPS-006).
import { useEffect } from "react";
import { StandByScreen } from "@/components/shared/StateScreens";
import { reportClientError } from "@/lib/error-report";

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportClientError("boundary", error, error.digest ?? null);
  }, [error]);
  return <StandByScreen onRetry={reset} />;
}
