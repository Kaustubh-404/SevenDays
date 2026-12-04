"use client";
// Small shared pieces of the curse area: the 18+ checkbox (CP-SAFE-01), the privacy line (CP-PRIV-01), a polite
// status line, the server clock hook (FR-CURSE-021) and the API error → copy mapping.
import { Lock } from "@/components/shared/icons";
import { useCallback, useId, useSyncExternalStore, type ReactNode } from "react";
import type { CopyId } from "@sd/copy";
import type { ApiErr } from "@/lib/api";
import { serverNow } from "@/lib/clock";
import { useT } from "@/lib/i18n";

export function AgeCheckbox({
  checked,
  onChange,
  error,
  hint,
  inputRef,
  tone = "dark",
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string | null;
  hint?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  /** "paper" when it sits on a slip (ink text), "dark" on the void (default). */
  tone?: "dark" | "paper";
}) {
  const { t } = useT();
  const id = useId();
  const main = tone === "paper" ? "text-ink" : "text-bone";
  const soft = tone === "paper" ? "text-ink-soft" : "text-bone-dim";
  const warn = tone === "paper" ? "text-stamp-red" : "text-lantern";
  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={id}
        className={`flex min-h-11 cursor-pointer items-center gap-3 px-1 text-base ${main}`}
      >
        <input
          id={id}
          ref={inputRef}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-hint${error ? ` ${id}-err` : ""}`}
          className="size-5 shrink-0"
        />
        <span>{t("CP-SAFE-01")}</span>
      </label>
      {hint ? (
        <p id={`${id}-hint`} className={`pl-9 text-sm ${soft}`}>
          {hint}
        </p>
      ) : (
        <span id={`${id}-hint`} hidden />
      )}
      {error ? (
        <p id={`${id}-err`} role="alert" className={`pl-9 text-sm font-semibold ${warn}`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function PrivacyLine({
  className,
  tone = "dark",
}: {
  className?: string;
  tone?: "dark" | "paper";
}) {
  const { t } = useT();
  return (
    <p
      className={`flex items-center gap-2 text-sm ${tone === "paper" ? "text-ink-soft" : "text-bone-dim"} ${className ?? ""}`}
    >
      <Lock
        aria-hidden="true"
        className={`size-4 shrink-0 ${tone === "paper" ? "text-stamp-blue" : "text-bone"}`}
      />
      <span>{t("CP-PRIV-01")}</span>
    </p>
  );
}

/** A polite live region that is always mounted (announcements need an existing region). */
export function StatusLine({
  children,
  tone = "static",
  className,
}: {
  children?: ReactNode;
  tone?: "static" | "warn" | "ok" | "paper";
  className?: string;
}) {
  const color =
    tone === "warn"
      ? "text-lantern"
      : tone === "ok"
        ? "text-bone"
        : tone === "paper"
          ? "text-ink-soft"
          : "text-bone-dim";
  return (
    <p
      role="status"
      aria-live="polite"
      className={`text-sm ${color} ${children ? "" : "sr-only"} ${className ?? ""}`}
    >
      {children ?? ""}
    </p>
  );
}

/** Server-corrected "now" in ms, re-read every `stepMs` (FR-CURSE-021). 0 during SSR. */
export function useServerNow(stepMs = 30_000): number {
  const sub = useCallback(
    (cb: () => void) => {
      const id = window.setInterval(cb, Math.min(stepMs, 5_000));
      return () => window.clearInterval(id);
    },
    [stepMs],
  );
  return useSyncExternalStore(
    sub,
    () => Math.floor(serverNow().getTime() / stepMs) * stepMs,
    () => 0,
  );
}

const ERROR_COPY: Partial<Record<ApiErr["code"], CopyId>> = {
  privacy_block: "CP-ERR-privacy_block",
  network: "CP-ERR-03",
  rate_limited: "CP-ERR-05",
  already_claimed: "CP-ERR-01",
  already_cursed: "CP-ERR-07",
  self_claim: "CP-ERR-08",
  invite_expired: "CP-ERR-02",
  not_found: "CP-ERR-02",
  pass_limit: "CP-ERR-pass_limit",
  ghost_links_disabled: "CP-ERR-candle_links_paused",
  pii_detected: "CP-ERR-pii_detected",
  age_required: "CP-SAFE-age_required",
  internal: "CP-ERR-04",
};

/** The human line for a failed curse call. `privacy_block` always shows its own message. */
export function useErrorText() {
  const { t } = useT();
  return useCallback(
    (r: Pick<ApiErr, "code" | "message">): string => {
      if (r.code === "privacy_block") return r.message || t("CP-ERR-privacy_block");
      const id = ERROR_COPY[r.code];
      return id ? t(id) : r.message || t("CP-ERR-04");
    },
    [t],
  );
}

/** A section of the flow: content in a pool of light on the void (brief §0.3: no bordered cards). */
export function Card({
  children,
  className,
  as: As = "section",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div";
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <As className={`light-pool py-2 ${className ?? ""}`} {...rest}>
      {children}
    </As>
  );
}
