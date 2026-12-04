"use client";
// Resume state from GET /api/me. Never creates an anonymous user by itself: without a session it returns null.
import { useCallback, useEffect, useState } from "react";
import type { MeResponse } from "@sd/contracts";
import { api } from "@/lib/api";
import { currentToken } from "@/lib/supabase/client";

let cache: MeResponse | null = null;
const listeners = new Set<(m: MeResponse | null) => void>();

export async function refreshMe(): Promise<MeResponse | null> {
  if (!(await currentToken())) {
    cache = null;
  } else {
    const r = await api.get<MeResponse>("/api/me", { auth: "token" });
    cache = r.ok ? r.data : cache;
  }
  listeners.forEach((l) => l(cache));
  return cache;
}

export function useMe() {
  const [me, setMe] = useState<MeResponse | null>(cache);
  const [loading, setLoading] = useState(cache === null);
  useEffect(() => {
    listeners.add(setMe);
    void refreshMe().finally(() => setLoading(false));
    return () => {
      listeners.delete(setMe);
    };
  }, []);
  const reload = useCallback(() => refreshMe(), []);
  return { me, loading, reload };
}
