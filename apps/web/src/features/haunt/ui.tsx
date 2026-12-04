"use client";
// Small presentational pieces shared by The Haunt screens (ui-brief §3: objects and light, never bordered cards).
import type { ReactNode } from "react";
import { GhostButton, PrimaryButton, Sheet } from "@/components/shared";

export function SectionTitle({
  id,
  children,
  aside,
}: {
  id?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-3 mt-2 flex items-end justify-between gap-3">
      <h2 id={id} className="text-xl text-bone">
        {children}
      </h2>
      {aside}
    </div>
  );
}

export function ConfirmSheet({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  busy = false,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  busy?: boolean;
  children?: ReactNode;
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      {...(body ? { description: body } : {})}
      footer={
        <>
          <PrimaryButton onClick={onConfirm} busy={busy} block className="md:w-auto">
            {confirmLabel}
          </PrimaryButton>
          <GhostButton onClick={() => onOpenChange(false)} block className="md:w-auto">
            {cancelLabel}
          </GhostButton>
        </>
      }
    >
      {children}
    </Sheet>
  );
}

/**
 * A calm inline notice (offline cache, unsaved Haunt…): a staff note on label paper, ink text. Children may use
 * `text-ink-soft` for the second line.
 */
export function Notice({
  children,
  icon,
  tone = "info",
}: {
  children: ReactNode;
  icon?: ReactNode;
  tone?: "info" | "warm";
}) {
  return (
    <div
      role="status"
      data-tone={tone}
      className="paper on-paper flex items-start gap-3 px-4 py-3 text-sm text-ink"
    >
      {icon ? (
        <span aria-hidden="true" className="mt-0.5 shrink-0 text-ink-soft">
          {icon}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** Secondary link styled as a dark VCR key (bone label). */
export const linkBtn =
  "key key-ghost min-h-11 px-4 text-sm normal-case tracking-normal no-underline";
/** Primary link styled as the lantern key. */
export const primaryLinkBtn = "key key-lantern no-underline";
/** A quiet text link on the void: bone with an ink-stroke underline. */
export const textLink = "ink-link text-bone hover-fine:text-flame-core";
