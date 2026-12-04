"use client";
// HandleField (§17.2.10 step 1, FR-PROF-002): the @handle input with a live, politely announced availability check
// (GET /api/haunt/available, debounced 400 ms; spec-decisions #6). Shape errors are caught on the device first.
import { useEffect, useId, useRef } from "react";
import { Check, CircleAlert, LoaderCircle } from "@/components/shared/icons";
import { isHandleShapeValid, normaliseHandleInput } from "@sd/contracts";
import { api } from "@/lib/api";
import { useFeatureT } from "@/lib/i18n";
import { hauntStrings } from "./strings";

export type HandleStatus =
  "idle" | "checking" | "free" | "taken" | "invalid" | "reserved" | "unknown";

type Availability = { available: boolean; reason: "taken" | "invalid" | "reserved" | null };

export function HandleField({
  label,
  value,
  onChange,
  status,
  onStatus,
  currentHandle,
  autoFocus = false,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  status: HandleStatus;
  onStatus: (s: HandleStatus) => void;
  /** The player's current handle (profile edit): unchanged input is "idle". */
  currentHandle?: string;
  autoFocus?: boolean;
  disabled?: boolean;
}) {
  const ft = useFeatureT(hauntStrings);
  const id = useId();
  const timer = useRef<number | null>(null);
  const seq = useRef(0);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  const change = (raw: string) => {
    const v = normaliseHandleInput(raw).replace(/\s+/g, "").slice(0, 20);
    onChange(v);
    if (timer.current) window.clearTimeout(timer.current);
    const mine = ++seq.current;
    if (v === "" || (currentHandle && v === currentHandle)) {
      onStatus("idle");
      return;
    }
    if (!isHandleShapeValid(v)) {
      // wait for a pause before scolding a half-typed handle
      onStatus("idle");
      timer.current = window.setTimeout(() => {
        if (mine === seq.current) onStatus("invalid");
      }, 400);
      return;
    }
    onStatus("checking");
    timer.current = window.setTimeout(async () => {
      const r = await api.get<Availability>(`/api/haunt/available?handle=${encodeURIComponent(v)}`);
      if (mine !== seq.current) return;
      if (!r.ok) {
        onStatus("unknown");
        return;
      }
      onStatus(
        r.data.available
          ? "free"
          : r.data.reason === "taken"
            ? "taken"
            : r.data.reason === "reserved"
              ? "reserved"
              : "invalid",
      );
    }, 400);
  };

  const msg: Record<HandleStatus, string> = {
    idle: "",
    checking: ft("handle_checking"),
    free: ft("handle_free", { handle: value }),
    taken: ft("handle_taken"),
    invalid: ft("handle_invalid"),
    reserved: ft("handle_reserved"),
    unknown: "",
  };
  const bad = status === "taken" || status === "invalid" || status === "reserved";

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xl font-bold text-bone [font-stretch:87.5%]">
        {label}
      </label>
      <p id={`${id}-hint`} className="text-sm text-bone-dim">
        {ft("handle_hint")}
      </p>
      {/* the handle is written on a spine label (paper, ink); a problem is spelled out below, never colour alone */}
      <div
        data-bad={bad || undefined}
        className="paper on-paper flex min-h-12 items-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus-dark"
      >
        <span aria-hidden="true" className="pl-3 font-hand text-hand leading-none text-ink-soft">
          @
        </span>
        <input
          id={id}
          value={value}
          onChange={(e) => change(e.target.value)}
          autoFocus={autoFocus}
          disabled={disabled}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="text"
          enterKeyHint="next"
          maxLength={21}
          aria-invalid={bad || undefined}
          aria-describedby={`${id}-hint ${id}-status`}
          className="min-h-12 min-w-0 flex-1 border-0 bg-transparent px-1.5 font-hand text-hand text-ink caret-ink outline-none focus-visible:outline-none"
        />
      </div>
      <p
        id={`${id}-status`}
        role="status"
        aria-live="polite"
        className={`flex min-h-6 items-center gap-1.5 text-sm ${bad ? "text-ember" : status === "free" ? "text-bone" : "text-bone-dim"}`}
      >
        {status === "checking" ? (
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        ) : null}
        {status === "free" ? <Check aria-hidden="true" className="size-4" /> : null}
        {bad ? <CircleAlert aria-hidden="true" className="size-4" /> : null}
        {msg[status]}
      </p>
    </div>
  );
}
