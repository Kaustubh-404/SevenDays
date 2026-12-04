"use client";
import { useEffect, type ReactNode } from "react";
import { installErrorReporter } from "@/lib/error-report";
import { hydrateRegistry } from "@/lib/ghosts";
import { startQueueFlusher } from "@/lib/offline-queue";
import { LangProvider } from "@/lib/i18n";
import { Toaster } from "@/components/shared";
import { useCalm } from "@/lib/use-prefs";
import { initTier } from "@/lib/tier";

/** App-wide client setup: privacy registry first (before any API call), error reporting, offline queue, service worker. */
export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    void hydrateRegistry();
    installErrorReporter();
    const stop = startQueueFlusher();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
    return stop;
  }, []);
  // Device tier (brief §4): measured after first paint, re-resolved when Calm changes.
  const [calm] = useCalm();
  useEffect(() => {
    const id = window.setTimeout(() => void initTier(calm), calm ? 0 : 1200);
    return () => window.clearTimeout(id);
  }, [calm]);
  return (
    <LangProvider>
      {children}
      <Toaster />
    </LangProvider>
  );
}
