// Receipt (docs/design/ui-brief.md §3, §6 /curse 3): thermal paper, "WHAT LEFT YOUR PHONE". Replaces the JSON payload
// viewer as the privacy proof (FR-PRIV-008): a short tabular list of exactly what the draft request carries, with the
// ghost's name printed as a hand-ruled blank `________` because it never leaves the phone. The raw request is one tap
// away in a native <details>. Torn top and bottom edges are a clip-path on the real receipt texture.
//
// `receiptLines` builds the lines from the outgoing, already-redacted DraftRequest and reads only `lang`, `vibe` and
// `memory` (its parameter type is narrowed to those keys). The name line is always the blank: nothing from the ghost
// store can reach it (UIP-08, receipt.prop.test.ts).
import type { ReactNode } from "react";
import type { DraftRequest, DraftTone, Lang } from "@sd/contracts";

export interface ReceiptLine {
  /** The printed key ("language"). */
  k: string;
  v: ReactNode;
  /** Print a hand-ruled blank instead of a value (the name slot). */
  blank?: boolean | undefined;
}

export interface ReceiptLabels {
  language: string;
  tone: string;
  memory: string;
  name: string;
  /** Printed when there is no memory hint ("none"). */
  noMemory: string;
  /** Display words for the values (e.g. LANG_LABEL and the tone chip words, in the viewer's language). */
  langValue: Readonly<Record<Lang, string>>;
  toneValue: Readonly<Record<DraftTone, string>>;
}

/** The only request fields a receipt may read. */
export type ReceiptFields = Pick<DraftRequest, "lang" | "vibe" | "memory">;

/** The printed blank for the name slot. */
export const BLANK = "________";

/**
 * Receipt lines for an outgoing draft request. Pure. Reads `lang`, `vibe` and `memory` only; the name is always the
 * blank slot, never a value.
 */
export function receiptLines(req: ReceiptFields, labels: ReceiptLabels): ReceiptLine[] {
  const memory = req.memory !== undefined && req.memory !== "" ? req.memory : labels.noMemory;
  return [
    { k: labels.language, v: labels.langValue[req.lang] },
    { k: labels.tone, v: labels.toneValue[req.vibe] },
    { k: labels.memory, v: memory },
    { k: labels.name, v: BLANK, blank: true },
  ];
}

/** A torn edge: a zigzag polygon along the top and bottom of the paper. Pure. */
export function tornEdge(teeth = 24, depth = 6): string {
  const pts: string[] = [];
  for (let i = 0; i <= teeth; i++) pts.push(`${(i / teeth) * 100}% ${i % 2 ? depth : 0}px`);
  for (let i = teeth; i >= 0; i--)
    pts.push(`${(i / teeth) * 100}% calc(100% - ${i % 2 ? depth : 0}px)`);
  return `polygon(${pts.join(", ")})`;
}

const TORN = tornEdge();

export interface ReceiptProps {
  /** Printed heading ("WHAT LEFT YOUR PHONE"). */
  title: ReactNode;
  /** A slot above the title, e.g. an OFFLINE DRAFTS Sticker (only when true). */
  header?: ReactNode | undefined;
  lines: readonly ReceiptLine[];
  /** Accessible word for the blank name slot ("stays on this phone"). Default: the blank is read as "blank". */
  blankLabel?: string | undefined;
  /** The raw request (e.g. a <pre> of draftPayloadPreview), one tap away. */
  raw?: ReactNode | undefined;
  rawOpen?: boolean | undefined;
  /** Summary of the raw-request disclosure. */
  rawLabel?: string | undefined;
  /** Small print under the lines. */
  footer?: ReactNode | undefined;
  testId?: string | undefined;
  className?: string | undefined;
}

export function Receipt({
  title,
  header,
  lines,
  blankLabel = "blank",
  raw,
  rawOpen = false,
  rawLabel = "See the raw request",
  footer,
  testId,
  className,
}: ReceiptProps) {
  return (
    <section
      data-testid={testId}
      className={`receipt on-paper w-full max-w-sm px-4 py-6 font-body text-ink ${className ?? ""}`}
      style={{ clipPath: TORN }}
    >
      {header ? <div className="mb-2 flex justify-center">{header}</div> : null}
      <h2 className="text-center font-spine text-sm text-ink">{title}</h2>
      <div aria-hidden="true" className="my-3 border-t-2 border-dashed border-ink-soft/60" />
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-base tabular-nums">
        {lines.map((l, i) => (
          <div key={`${l.k}-${i}`} className="contents">
            <dt className="text-ink-soft">{l.k}</dt>
            <dd className="min-w-0 break-words text-right font-semibold">
              {l.blank ? (
                <span className="inline-block min-w-[8ch] border-b-2 border-ink align-baseline">
                  <span aria-hidden="true" className="invisible">
                    {BLANK}
                  </span>
                  <span className="sr-only">{blankLabel}</span>
                </span>
              ) : (
                l.v
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div aria-hidden="true" className="my-3 border-t-2 border-dashed border-ink-soft/60" />
      {footer ? <div className="text-sm text-ink-soft">{footer}</div> : null}
      {raw ? (
        <details open={rawOpen} className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-ink underline decoration-ink-soft underline-offset-[3px]">
            {rawLabel}
          </summary>
          <div className="mt-2 text-xs">{raw}</div>
        </details>
      ) : null}
    </section>
  );
}
