"use client";
// Sheet: Radix Dialog as a bottom sheet on phones (< 768 px) and a centred dialog on laptops.
// Radix handles the focus trap (released on close), Escape, scroll lock and aria-modal.
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "@/components/shared/icons";
import type { ReactNode } from "react";

export interface SheetProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Optional trigger element (rendered with Radix `asChild`). */
  trigger?: ReactNode;
  /** Required: every sheet has a visible title (it becomes the accessible name). */
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** Sticky footer actions (thumb zone on phones). */
  footer?: ReactNode;
  /** Hide the close (×) button, e.g. when the footer has an explicit "Not now". */
  hideClose?: boolean;
  className?: string;
}

export function Sheet({ open, onOpenChange, trigger, title, description, children, footer, hideClose = false, className }: SheetProps) {
  return (
    <Dialog.Root {...(open === undefined ? {} : { open })} {...(onOpenChange ? { onOpenChange } : {})}>
      {trigger ? <Dialog.Trigger asChild>{trigger}</Dialog.Trigger> : null}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-scrim animate-fade-in data-[state=closed]:animate-fade-out" />
        <Dialog.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          className={`fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-sheet bg-surface text-bone shadow-[0_-18px_40px_-12px_rgb(0_0_0/0.85),inset_0_1px_0_rgb(237_230_214/0.08)] outline-none animate-sheet-in data-[state=closed]:animate-sheet-out md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:max-h-[80dvh] md:w-[min(560px,calc(100vw-64px))] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-sheet md:animate-dialog-in md:data-[state=closed]:animate-dialog-out ${className ?? ""}`}
        >
          <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 rounded-paper bg-bone-dim/40 md:hidden" />
          <header className="flex items-start gap-3 px-4 pb-2 pt-3 md:px-6 md:pt-5">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-xl font-bold text-bone [font-stretch:87.5%]">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-1 text-sm text-bone-dim">{description}</Dialog.Description> : null}
            </div>
            {hideClose ? null : (
              <Dialog.Close className="-mr-2 -mt-1 key key-ghost size-11 min-h-11 px-0 text-bone">
                <X aria-hidden="true" className="size-5" />
                <span className="sr-only">Close</span>
              </Dialog.Close>
            )}
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 md:px-6">{children}</div>
          {footer ? (
            <footer className="flex flex-col gap-2 bg-[color-mix(in_oklab,var(--surface)_80%,black)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:flex-row-reverse md:px-6 md:pb-5">
              {footer}
            </footer>
          ) : (
            <div className="pb-[env(safe-area-inset-bottom)]" />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const SheetClose = Dialog.Close;
