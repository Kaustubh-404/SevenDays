"use client";
// ShareCard (§17.4): a 1080×1350 (or 1080×1920) PNG drawn on a canvas in the browser, in the warm world: candlelight
// on the void, a kraft sign, answers on index cards in handwriting (brief §2, §3). Nothing is uploaded: the
// image goes straight to the Web Share sheet (files) when supported, otherwise it downloads.
import { canvasFont, loadFace } from "@/lib/fx/canvas-font";
import { useState } from "react";
import { Share2 } from "@/components/shared/icons";
import { GhostButton, toast } from "@/components/shared";
import { canWebShare } from "@/lib/share";
import { useT } from "@/lib/i18n";

export type ShareCardBlock = { label: string; text: string; tone: "lantern" | "phosphor" | "bone" };
export type ShareCardSpec = {
  width?: 1080;
  height?: 1350 | 1920;
  /** The sign at the top, e.g. "MEMORY FIGHT" (Yatra One on kraft). */
  kicker: string;
  /** The heading (the prompt). */
  title: string;
  blocks: ShareCardBlock[];
  /** Closing line. */
  footer?: string;
};

/** Tones keep their names for callers; on the card they are the two sides of the tape (A = theirs, B = yours). */
const TONE: Record<ShareCardBlock["tone"], { ink: string; side: string }> = {
  lantern: { ink: "#1A1410", side: "B" },
  phosphor: { ink: "#1A1410", side: "A" },
  bone: { ink: "#4A3F35", side: "·" },
};
/** Palette (styles/tokens.css): the warm void, candlelight, paper, kraft and ink. */
const C = {
  void: "#110C09",
  flame: "#FFE7B0",
  lantern: "#FFB347",
  bone: "#EDE6D6",
  boneDim: "#B8AF9E",
  paper: "#EDE3CF",
  paperShade: "#D9CCB0",
  kraft: "#B98F5E",
  ink: "#1A1410",
  inkSoft: "#4A3F35",
  stampRed: "#B4282C",
};

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** A sheet of paper with the contact shadow and a slight tilt (the DOM objects' look, on canvas). */
function paperSheet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tilt: number,
  fill: string,
) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.shadowColor = "rgba(0,0,0,0.75)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = fill;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

/** Draw the card and return a PNG blob. */
export async function renderShareCard(spec: ShareCardSpec): Promise<Blob> {
  const W = spec.width ?? 1080;
  const H = spec.height ?? 1350;
  try {
    await Promise.all([
      loadFace("--font-yatra", 72),
      loadFace("--font-anek", 62, 700),
      loadFace("--font-anek", 40, 600),
      loadFace("--font-shantell", 52, 500),
    ]);
  } catch {
    /* system fallbacks are fine */
  }
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");

  // the warm void with one pool of candlelight, top left (no scanlines: this is the warm world)
  ctx.fillStyle = C.void;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.3, H * 0.22, 0, W * 0.3, H * 0.22, W * 0.95);
  g.addColorStop(0, "rgba(255,231,176,0.20)");
  g.addColorStop(0.45, "rgba(255,179,71,0.08)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const pad = 88;
  const inner = W - pad * 2;
  let y = pad;
  ctx.textBaseline = "top";

  // the kicker as a kraft sign in Yatra One (the one signage element)
  ctx.font = canvasFont("--font-yatra", 72);
  const kw = Math.min(inner, ctx.measureText(spec.kicker).width + 72);
  paperSheet(ctx, pad, y, kw, 120, -1.5, C.kraft);
  ctx.fillStyle = C.ink;
  ctx.fillText(spec.kicker, pad + 36, y + 26, inner - 72);
  y += 180;

  ctx.fillStyle = C.bone;
  ctx.font = canvasFont("--font-anek", 62, 700);
  for (const l of wrap(ctx, spec.title, inner)) {
    ctx.fillText(l, pad, y);
    y += 76;
  }
  y += 40;

  // each answer on an index card, in handwriting
  spec.blocks.forEach((b, i) => {
    ctx.font = canvasFont("--font-shantell", 52, 500);
    const lines = wrap(ctx, b.text, inner - 96);
    const h = 40 + 44 + lines.length * 66 + 36;
    paperSheet(ctx, pad, y, inner, h, i % 2 ? 0.8 : -0.8, C.paper);
    ctx.font = canvasFont("--font-anek", 32, 600);
    ctx.fillStyle = C.inkSoft;
    ctx.fillText(`${TONE[b.tone].side}  ${b.label}`, pad + 48, y + 36);
    ctx.font = canvasFont("--font-shantell", 52, 500);
    ctx.fillStyle = TONE[b.tone].ink;
    let ly = y + 36 + 52;
    for (const l of lines) {
      ctx.fillText(l, pad + 48, ly);
      ly += 66;
    }
    y += h + 40;
  });

  if (spec.footer) {
    ctx.font = canvasFont("--font-anek", 46, 700);
    ctx.fillStyle = C.lantern;
    for (const l of wrap(ctx, spec.footer, inner)) {
      ctx.fillText(l, pad, y);
      y += 60;
    }
  }

  ctx.font = canvasFont("--font-anek", 32, 600);
  ctx.fillStyle = C.boneDim;
  ctx.fillText("SEVEN DAYS · BE KIND. REWIND.", pad, H - pad - 32);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png"),
  );
}

/** Web Share with files when the browser supports it, else a download. */
export async function shareOrDownload(
  blob: Blob,
  filename: string,
): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], filename, { type: "image/png" });
  if (
    canWebShare() &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch {
      return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}

export function ShareCardButton({
  spec,
  filename,
  label,
  savedLabel,
}: {
  spec: ShareCardSpec;
  filename: string;
  label: string;
  savedLabel: string;
}) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const share = async () => {
    setBusy(true);
    try {
      const blob = await renderShareCard(spec);
      const r = await shareOrDownload(blob, filename);
      if (r === "downloaded") toast(savedLabel);
    } catch {
      toast.error(t("CP-ERR-04"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <GhostButton busy={busy} onClick={() => void share()} icon={<Share2 className="size-4" />}>
      {label}
    </GhostButton>
  );
}
