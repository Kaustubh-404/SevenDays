"use client";
// Small shared board pieces for the warm world (docs/design/ui-brief.md §3, §6): the SWLS fib's tracking tear (the
// only glitch allowed in the warm world; 400 ms, through the FlashLimiter; Calm cross-fades), the WhatsApp anchor
// as a VCR key, a key-hint line that only shows with a fine pointer, a paper Panel and the sealed-waiting note.
// StaticDissolve stays exported for callers outside the warm boards; the boards no longer use it.
import { motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { MessageCircle } from "@/components/shared/icons";
import { Icon } from "@/components/shared/Icon";
import { LightPool } from "@/components/objects";
import { FlashLimiter, NoiseCanvas } from "@/components/tape";
import { isCalm } from "@/lib/fx/timeline";
import { useCalm } from "@/lib/use-prefs";
import { whatsappUrl } from "@/lib/share";
import { cx } from "../core";

/** Plays a 600 ms static burst over its children. Cold world only (kept for compatibility). */
export function StaticDissolve({
  active,
  children,
  className,
  settled = 0.4,
}: {
  active: boolean;
  children: ReactNode;
  className?: string;
  settled?: number;
}) {
  const [calm] = useCalm();
  if (!active) return <div className={className}>{children}</div>;
  return (
    <div className={cx("relative", className)}>
      <motion.div
        initial={{ opacity: 1 }}
        animate={calm ? { opacity: settled } : { opacity: [1, 0.75, 0.9, settled] }}
        transition={{ duration: calm ? 0.2 : 0.6, ease: "easeOut" }}
      >
        {children}
      </motion.div>
      {!calm ? (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
          initial={{ opacity: 0.55 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeIn" }}
        >
          <NoiseCanvas opacity={0.9} className="size-full" />
        </motion.div>
      ) : null}
    </div>
  );
}

/** One limiter for every warm-world tear on the page (≤ 3 in any 1 s, P-TAPE-a). */
const tearLimiter = new FlashLimiter();
export const TEAR_MS = 400;

/** The tear as WAAPI keyframes: the card shears sideways in bands (transform + clip-path only). Pure. */
export function tearKeyframes(): Keyframe[] {
  return [
    { offset: 0, transform: "translateX(0)", clipPath: "inset(0 0 0 0)" },
    { offset: 0.12, transform: "translateX(7px) skewX(-4deg)", clipPath: "inset(0 0 42% 0)" },
    { offset: 0.24, transform: "translateX(-5px)", clipPath: "inset(30% 0 0 0)" },
    { offset: 0.38, transform: "translateX(4px) skewX(3deg)", clipPath: "inset(0 0 18% 0)" },
    { offset: 0.52, transform: "translateX(-3px)", clipPath: "inset(55% 0 0 0)" },
    { offset: 0.7, transform: "translateX(2px)", clipPath: "inset(0 0 0 0)" },
    { offset: 1, transform: "translateX(0)", clipPath: "inset(0 0 0 0)" },
  ];
}

/**
 * The SWLS fib "glitches out": one 400 ms tracking tear when `active` first turns true, with a pale tracking band
 * sweeping down. Calm (or a refused flash budget): a 200 ms cross-fade instead. Text is never dimmed.
 */
export function TrackingTear({
  active,
  children,
  className,
}: {
  active: boolean;
  children: ReactNode;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLSpanElement>(null);
  const played = useRef(false);
  useEffect(() => {
    const el = box.current;
    if (!active || played.current || !el || typeof el.animate !== "function") return;
    played.current = true;
    const calm = isCalm();
    if (calm || !tearLimiter.tryAdmit(performance.now())) {
      el.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
      return;
    }
    el.animate(tearKeyframes(), { duration: TEAR_MS, easing: "steps(8, end)" });
    band.current?.animate(
      [
        { transform: "translateY(-120%)", opacity: 0.9 },
        { transform: "translateY(900%)", opacity: 0 },
      ],
      { duration: TEAR_MS, easing: "linear" },
    );
  }, [active]);
  return (
    <div className={cx("relative overflow-hidden", className)}>
      <div ref={box}>{children}</div>
      <span
        ref={band}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[12%] bg-bone/40 opacity-0"
      />
    </div>
  );
}

/** A real link to wa.me (opens inside the tap; no popup blockers), styled as a VCR key. */
export function WhatsAppLink({
  text,
  link,
  children,
  className,
  variant = "primary",
  onClick,
}: {
  text: string;
  link?: string;
  children: ReactNode;
  className?: string;
  variant?: "primary" | "ghost";
  onClick?: () => void;
}) {
  const { url } = whatsappUrl(text, link);
  return (
    <a
      href={url}
      onClick={onClick}
      target="_blank"
      rel="noopener noreferrer"
      className={cx(
        "key no-underline",
        variant === "primary" ? "key-lantern" : "key-ghost min-h-11 normal-case tracking-normal",
        className,
      )}
    >
      <MessageCircle aria-hidden="true" className="size-4" />
      {children}
    </a>
  );
}

/** Keyboard hints ("Keys 1–7…") only where there is a fine pointer, i.e. never on touch devices. */
export function KeyHint({ children }: { children: ReactNode }) {
  return (
    <p data-testid="key-hint" className="hidden text-sm text-bone-dim pointer-fine:block">
      {children}
    </p>
  );
}

/** A sheet of card stock holding one block of a board (replaces the bordered card). */
export function Panel({
  children,
  className,
  title,
  titleId,
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  titleId?: string;
}) {
  return (
    <section
      {...(titleId ? { "aria-labelledby": titleId } : {})}
      className={cx("paper-card on-paper p-4", className)}
    >
      {title ? (
        <h2 id={titleId} className="mb-3 text-xl text-ink">
          {title}
        </h2>
      ) : null}
      {children}
    </section>
  );
}

/** "Waiting for {handle} to seal theirs…": a sealed envelope glyph in a small pool of light. No pulse. */
export function WaitingCard({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <LightPool
      intensity={0.5}
      spread={24}
      className="flex flex-col items-center gap-3 px-4 py-6 text-center"
    >
      <div role="status" className="flex flex-col items-center gap-3">
        <Icon name="mail" className="size-8 text-lantern" />
        <p className="measure text-base text-bone">{text}</p>
      </div>
      {children}
    </LightPool>
  );
}
