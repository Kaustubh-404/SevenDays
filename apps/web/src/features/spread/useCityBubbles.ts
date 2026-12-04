"use client";
// City bubbles (FR-SPREAD-010, stretch, `citymap` flag): GET /api/cities, an aggregate kept apart from the tree. The
// bubbles never touch the node store, so nothing on the client can join a city to a candle either. Refreshed every
// 5 minutes (the endpoint's CDN cache); failures just keep the last list.
import { useEffect, useState } from "react";
import { CitiesResponse, type CityBubble } from "@sd/contracts";
import { api } from "@/lib/api";
import { flag } from "@/lib/flags";

const REFRESH_MS = 5 * 60_000;

export const cityMapOn = (): boolean => flag("citymap");

export function useCityBubbles(): CityBubble[] {
  const [cities, setCities] = useState<CityBubble[]>([]);
  useEffect(() => {
    if (!cityMapOn()) return;
    let alive = true;
    const load = async () => {
      const r = await api.get<unknown>("/api/cities", { auth: "none" });
      if (!alive || !r.ok) return;
      const parsed = CitiesResponse.safeParse(r.data);
      if (parsed.success) setCities(parsed.data.cities);
    };
    void load();
    const id = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);
  return cities;
}
