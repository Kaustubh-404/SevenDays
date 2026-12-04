"use client";
// The viewer's own handle, shared by every PolaroidCard on a page with a single /api/me read (the cards are
// self-contained, so they can't rely on a parent passing it down). Never creates a session.
import { useEffect, useState } from "react";
import { refreshMe } from "@/lib/hooks/useMe";

let pending: Promise<string | null> | null = null;
let known: string | null = null;

function loadHandle(): Promise<string | null> {
  pending ??= refreshMe()
    .then((m) => {
      known = m?.profile?.handle ?? null;
      return known;
    })
    .catch(() => null)
    .finally(() => {
      // allow a fresh read on the next page that needs it (handle claims and sign-outs happen)
      setTimeout(() => {
        pending = null;
      }, 30_000);
    });
  return pending;
}

export function useViewerHandle(): string | null {
  const [handle, setHandle] = useState<string | null>(known);
  useEffect(() => {
    let live = true;
    void loadHandle().then((h) => {
      if (live) setHandle(h);
    });
    return () => {
      live = false;
    };
  }, []);
  return handle;
}
