"use client";
// GameBox (docs/design/ui-brief.md §3, §6 /arcade): a kraft board-game box (`.paper-kraft`; the S3 kraft scan is the
// texture). The lid carries the game's title in the spine face until the hand-lettered S1 SVG lands, and "2 players ·
// 2 min". When a room is open the lid sits ajar (translateY -8 px, rotate -3°) and a `peek` slot shows under it, e.g.
// the friend's ShadowPuppet. With `href` or `onClick` the whole box is one link or button whose accessible name is the
// title; `meta` and `children` become its description. Hover lift only on fine pointers; Calm moves the lid instantly.
import Link from "next/link";
import { useId, type ReactNode } from "react";

export interface GameBoxProps {
  /** The game's name: printed on the lid and the control's accessible name. */
  title: string;
  /** "2 players · 2 min". */
  meta?: ReactNode | undefined;
  /** A room is open: the lid sits ajar. */
  ajar?: boolean | undefined;
  /** Shown in the gap under an ajar lid (a friend's ShadowPuppet). Decorative. */
  peek?: ReactNode | undefined;
  href?: string | undefined;
  onClick?: (() => void) | undefined;
  /** Extra info under the box (e.g. "Meera is waiting"). Part of the description. */
  children?: ReactNode;
  className?: string | undefined;
  testId?: string | undefined;
}

export function GameBox({
  title,
  meta,
  ajar = false,
  peek,
  href,
  onClick,
  children,
  className,
  testId,
}: GameBoxProps) {
  const descId = useId();
  const hasDesc = meta !== undefined || children !== undefined;
  const content = (
    <>
      <span className="relative block">
        {/* the box body; the peek sits in the gap the lifted lid leaves */}
        <span
          aria-hidden="true"
          className="paper-kraft absolute inset-x-1 -bottom-1 top-2"
          style={{ boxShadow: "var(--shadow-object)" }}
        />
        {peek && ajar ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 -top-3 z-[1] flex h-10 items-end justify-center overflow-hidden"
          >
            {peek}
          </span>
        ) : null}
        {/* the lid */}
        <span
          className="paper-kraft relative z-[2] flex min-h-28 flex-col justify-center gap-1 px-4 py-4 transition-transform duration-200 ease-out calm:transition-none"
          style={{
            transform: ajar ? "translateY(-8px) rotate(-3deg)" : "none",
            transformOrigin: "100% 100%",
          }}
        >
          <span className="font-spine text-2xl leading-tight text-ink">{title}</span>
          {meta ? <span className="text-sm text-ink">{meta}</span> : null}
        </span>
      </span>
      {children ? (
        <span className="relative z-[2] mt-3 block px-1 text-sm text-bone">{children}</span>
      ) : null}
    </>
  );
  const wrap = `group relative flex w-full max-w-xs flex-col pt-3 text-left transition-transform duration-150 ease-out hover-fine:-translate-y-0.5 calm:transition-none ${className ?? ""}`;
  const a11y = { "aria-describedby": hasDesc ? descId : undefined } as const;
  const described = hasDesc ? (
    <span id={descId} className="sr-only">
      {meta}
      {meta !== undefined && children !== undefined ? ". " : null}
      {children}
    </span>
  ) : null;

  if (href) {
    return (
      <Link
        href={href}
        data-testid={testId}
        data-ajar={ajar || undefined}
        aria-label={title}
        {...a11y}
        className={`${wrap} no-underline`}
      >
        {content}
        {described}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        data-testid={testId}
        data-ajar={ajar || undefined}
        aria-label={title}
        {...a11y}
        className={wrap}
      >
        {content}
        {described}
      </button>
    );
  }
  return (
    <div data-testid={testId} data-ajar={ajar || undefined} className={wrap}>
      {content}
    </div>
  );
}
