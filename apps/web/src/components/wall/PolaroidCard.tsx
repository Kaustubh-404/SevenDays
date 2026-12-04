"use client";
// PolaroidCard (§17.2.16, ui-brief §3 Polaroid, §6 /wall): the `Polaroid` object (scanned frame, handwritten caption,
// "▶ 03 DEC 2026" date-back imprint) holding the photo through its 1-hour signed URL with the author's alt text. On the
// wall (`hung`) the print hangs from the string by its top edge at its seeded ±3° (flat in Calm), with the author's
// costume + @handle, tagged bonds and a relative date under it, then a ReactionBar and a self-contained ⋯ menu. A print
// under 24 h old wears a NEW RELEASE sticker and develops in (H5's 3 s develop from the blue-grey field); older prints
// fade in. Calm: no motion. Used by /wall and the profile page (`compact`).
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ImageOff } from "@/components/shared/icons";
import { seedRotation } from "@/lib/fx/seed";
import type { PolaroidDto } from "@sd/contracts";
import { AvatarCostume } from "@/components/costumes";
import { serverNow } from "@/lib/clock";
import { useFeatureT, useT } from "@/lib/i18n";
import { fullDate, isNewRelease, relativeDate, stampDate } from "@/features/wall/format";
import { wallStrings } from "@/features/wall/strings";
import { useViewerHandle } from "@/features/wall/viewer";
import { Polaroid } from "../objects/Polaroid";
import { Sticker } from "../objects/Sticker";
import { ReactionBar } from "./ReactionBar";
import { PolaroidMenu, type PolaroidGone } from "./PolaroidMenu";

export interface PolaroidCardProps {
  polaroid: PolaroidDto;
  /** Called after a structural change: deleted, reported, author blocked, or the viewer's tag removed. */
  onChanged?: () => void;
  /** Profile grid: no author row, smaller chrome, the ⋯ menu floats on the photo. */
  compact?: boolean;
}

type PhotoState = "loading" | "loaded" | "failed";

export function PolaroidCard({ polaroid, onChanged, compact = false }: PolaroidCardProps) {
  const ft = useFeatureT(wallStrings);
  const { t, lang } = useT();
  const viewerHandle = useViewerHandle();
  const [gone, setGone] = useState<PolaroidGone | null>(null);
  const [tags, setTags] = useState(polaroid.tags);
  const [photo, setPhoto] = useState<PhotoState>(polaroid.imageUrl ? "loading" : "failed");
  const imgRef = useRef<HTMLImageElement>(null);

  // An image served from cache can finish before React attaches onLoad.
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete) {
      const ok = img.naturalWidth > 0;
      queueMicrotask(() => setPhoto(ok ? "loaded" : "failed"));
    }
  }, []);

  if (gone === "deleted" || gone === "blocked") return null;
  if (gone === "reported") {
    return (
      <p role="status" className="paper on-paper px-4 py-3 text-sm text-ink">
        {t("CP-SAFE-04")}
      </p>
    );
  }

  const handleGone = (why: PolaroidGone) => {
    setGone(why);
    onChanged?.();
  };
  const handleUntagged = () => {
    setTags((cur) => cur.filter((x) => x.handle !== viewerHandle));
    onChanged?.();
  };

  const stamp = stampDate(polaroid.createdAt);
  const fresh = isNewRelease(polaroid.createdAt, serverNow());
  const rel = relativeDate(polaroid.createdAt, serverNow(), lang);
  const authorHandle = polaroid.author.handle;
  const avatar = polaroid.author.avatar;

  // The window contents: the caller-managed <img> (cache-complete check, develop-in) or the missing-image state.
  const photoContents =
    polaroid.imageUrl && photo !== "failed" ? (
      // Signed Storage URLs (1 h, FR-WALL-006) can't go through next/image without remote patterns; plain <img> is fine.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        ref={imgRef}
        src={polaroid.imageUrl}
        alt={polaroid.alt}
        width={polaroid.width}
        height={polaroid.height}
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={() => setPhoto("loaded")}
        onError={() => setPhoto("failed")}
        className={`size-full object-cover ${photo === "loaded" ? (fresh ? "animate-develop" : "animate-fade-in") : "opacity-0"}`}
      />
    ) : (
      <div
        role="img"
        aria-label={`${polaroid.alt}. ${t("CP-WALL-image_missing")}`}
        className="flex size-full flex-col items-center justify-center gap-2 bg-placeholder-warm p-4 text-center text-bone"
      >
        <ImageOff aria-hidden="true" className="size-8" strokeWidth={1.5} />
        <span aria-hidden="true" className="text-sm">{t("CP-WALL-image_missing")}</span>
      </div>
    );

  const author = compact ? null : (
    <header className="mt-4 flex items-center gap-2">
      <Link href={`/u/${authorHandle}`} className="shrink-0" tabIndex={-1} aria-hidden="true">
        <AvatarCostume costumeId={avatar.costumeId} photoUrl={avatar.kind === "photo" ? avatar.url : null} handle={authorHandle} alt="" size={36} />
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={`/u/${authorHandle}`} className="block truncate text-sm font-semibold text-bone no-underline hover-fine:underline">
          {polaroid.author.displayName}
          <span className="block truncate font-normal text-bone-dim">@{authorHandle}</span>
        </Link>
        <time dateTime={polaroid.createdAt} title={fullDate(polaroid.createdAt, lang)} className="text-xs text-bone-dim">
          {rel}
        </time>
      </div>
      <PolaroidMenu polaroid={polaroid} viewerHandle={viewerHandle} onGone={handleGone} onUntagged={handleUntagged} />
    </header>
  );

  const print = (
    <Polaroid
      seed={polaroid.id}
      flat={!compact}
      alt={polaroid.alt}
      caption={polaroid.caption || undefined}
      date={stamp ? t("CP-WALL-date_stamp", { date: stamp }) : undefined}
      sticker={fresh && !compact ? <Sticker kind="new" seed={`new:${polaroid.id}`}>{ft("new_release")}</Sticker> : undefined}
      overlay={
        compact ? (
          <PolaroidMenu polaroid={polaroid} viewerHandle={viewerHandle} onGone={handleGone} onUntagged={handleUntagged} overlay />
        ) : undefined
      }
    >
      <div className={`size-full ${fresh ? "bg-develop-field" : ""}`}>{photoContents}</div>
    </Polaroid>
  );

  return (
    <article aria-label={ft("posted_by", { handle: `@${authorHandle}` })} className="flex flex-col">
      {compact ? (
        print
      ) : (
        // Hung from the string by its top edge, at its own seeded tilt (flat in Calm).
        <div
          className="origin-top rotate-(--hang) calm:rotate-0"
          style={{ ["--hang" as string]: `${seedRotation(polaroid.id, 3)}deg` }}
        >
          {print}
        </div>
      )}

      {author}

      {!compact && tags.length > 0 ? (
        <p className="mt-2 text-sm text-bone-dim">
          {ft("with")}{" "}
          {tags.map((x, i) => (
            <span key={x.handle}>
              {i > 0 ? ", " : null}
              <Link href={`/u/${x.handle}`} className="inline-flex min-h-6 items-center text-bone">
                @{x.handle}
              </Link>
            </span>
          ))}
        </p>
      ) : null}

      {compact ? (
        <time dateTime={polaroid.createdAt} title={fullDate(polaroid.createdAt, lang)} className="mt-2 text-xs text-bone-dim">
          {rel}
        </time>
      ) : null}

      {polaroid.isMine && polaroid.hidden ? <p className="mt-2 text-sm text-lantern">{ft("hidden_note")}</p> : null}

      <ReactionBar polaroidId={polaroid.id} reactions={polaroid.reactions} isMine={polaroid.isMine} compact={compact} />
    </article>
  );
}
