"use client";
// Active bonds for tagging and summoning (GET /api/bonds). Reads with the existing session only; a missing session or
// handle surfaces as `needsHandle` so the page can send the player to /haunt/claim.
import { useEffect, useState } from "react";
import type { BondListItem, BondListResponse } from "@sd/contracts";
import { api } from "@/lib/api";

export type ActiveBonds = {
  bonds: BondListItem[] | null;
  needsHandle: boolean;
  error: string | null;
};

export function useActiveBonds(): ActiveBonds {
  const [state, setState] = useState<ActiveBonds>({ bonds: null, needsHandle: false, error: null });
  useEffect(() => {
    let live = true;
    void api.get<BondListResponse>("/api/bonds", { auth: "token" }).then((r) => {
      if (!live) return;
      if (r.ok)
        setState({
          bonds: r.data.bonds.filter((b) => b.status === "active"),
          needsHandle: false,
          error: null,
        });
      else if (r.code === "unauthenticated" || r.code === "handle_required")
        setState({ bonds: [], needsHandle: true, error: null });
      else setState({ bonds: [], needsHandle: false, error: r.message });
    });
    return () => {
      live = false;
    };
  }, []);
  return state;
}
