"use client";
// Offline banner: appears when the browser reports no connection. Polite status, not an alert.
import { WifiOff } from "@/components/shared/icons";
import { useSyncExternalStore } from "react";

export interface OfflineBannerProps {
  message?: string;
  className?: string;
}

function subscribe(cb: () => void): () => void {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

export function OfflineBanner({
  message = "You're offline. The tape still plays; anything that needs the internet waits until you're back.",
  className,
}: OfflineBannerProps) {
  const online = useOnline();
  return (
    <div role="status" aria-live="polite" className={className}>
      {online ? null : (
        <p className="flex items-start gap-2 bg-cold-surface px-4 py-2 text-sm text-bone">
          <WifiOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{message}</span>
        </p>
      )}
    </div>
  );
}
