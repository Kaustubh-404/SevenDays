"use client";
// Client-generated summon .ics (§13.8; there is no summon .ics endpoint) and a blob download helper.
import { buildSummonIcs } from "@sd/chain-core/ics";

export function downloadText(filename: string, text: string, type = "text/calendar") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadSummonIcs(s: { id: string; title: string; startsAt: string; durationMin: number; members?: string[] }) {
  const text = buildSummonIcs({
    summonId: s.id,
    title: s.title,
    startsAt: new Date(s.startsAt),
    durationMin: s.durationMin,
    host: window.location.host,
    now: new Date(),
    ...(s.members?.length ? { description: `With ${s.members.map((m) => "@" + m).join(", ")}` } : {}),
  });
  downloadText("seven-days-summon.ics", text);
}
