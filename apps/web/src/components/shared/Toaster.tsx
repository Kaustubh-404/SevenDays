"use client";
// Toaster: sonner, styled with the tokens. Top-centre so it never covers the phone tab bar or
// the thumb-zone CTAs. Toasts are announced by sonner's own live region.
import { Toaster as Sonner, toast } from "sonner";

export interface ToasterProps {
  position?: "top-center" | "bottom-center" | "top-right" | "bottom-right";
}

export function Toaster({ position = "top-center" }: ToasterProps) {
  return (
    <Sonner
      theme="light"
      position={position}
      gap={8}
      offset={16}
      visibleToasts={3}
      containerAriaLabel="Notifications"
      toastOptions={{
        duration: 4000,
        style: {
          // A paper slip, not a card: square corners, paper texture, ink text, contact shadow.
          background: "var(--paper) url(/paper/paper-label.webp) 0 0 / var(--paper-tile) var(--paper-tile)",
          backgroundBlendMode: "multiply",
          color: "var(--ink)",
          border: "0",
          borderRadius: "var(--rounded-paper)",
          boxShadow: "var(--shadow-object)",
          fontFamily: "var(--font-body-stack)",
          fontSize: "var(--type-sm)",
        },
        classNames: {
          description: "text-ink-soft!",
          actionButton: "bg-lantern! text-ink! font-semibold! rounded-key!",
          cancelButton: "bg-paper-shade! text-ink! rounded-key!",
          success: "[&_[data-icon]]:text-ink!",
          error: "[&_[data-icon]]:text-stamp-red!",
          info: "[&_[data-icon]]:text-stamp-blue!",
        },
      }}
    />
  );
}

export { toast };
