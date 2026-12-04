"use client";
// The Memory Wall's strings (ui-brief §6 /wall): jute strings across the void with a clothespin per print. Each print
// is one <li> in a single list (so deep links keep `li[id]`); its top edge carries a segment of string that runs into
// the gap on both sides, so a row of prints reads as one continuous string. The string (W5) and the peg are captures:
// grey placeholders until they land. No electric string lights: it's a power cut.
import { useSyncExternalStore, type ReactNode } from "react";
import { Placeholder } from "@/components/objects/Placeholder";

const LAPTOP = "(min-width: 1024px)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(LAPTOP);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** Prints per string: 2 on phones, 4 on laptops (2 during SSR and the first paint). */
export function usePrintsPerString(): number {
  return useSyncExternalStore(
    subscribe,
    () => (window.matchMedia(LAPTOP).matches ? 4 : 2),
    () => 2,
  );
}

/** The string segment over one print, plus its clothespin. Decorative. */
export function StringSegment() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 block h-8">
      {/* the jute string, bleeding half a gap into each neighbour (gap-x-6 → 12 px) */}
      <span className="absolute -inset-x-3 top-2 block">
        <Placeholder
          id="W5-string"
          ratio={1}
          className="h-[3px] w-full"
          style={{ aspectRatio: "auto" }}
        />
      </span>
      {/* the clothespin, centred on the print's top edge */}
      <span className="absolute left-1/2 top-0 z-10 block w-4 -translate-x-1/2">
        <Placeholder id="W5-peg" ratio={0.35} />
      </span>
    </span>
  );
}

/** An empty string with pegs and nothing on it (the empty Wall). */
export function EmptyString({ pegs = 3, label }: { pegs?: number; label?: string | undefined }) {
  return (
    <div
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="relative block h-14 w-72 max-w-full"
    >
      <span className="absolute inset-x-0 top-3 block">
        <Placeholder
          id="W5-string"
          ratio={1}
          className="h-[3px] w-full"
          style={{ aspectRatio: "auto" }}
        />
      </span>
      <span className="absolute inset-x-6 top-1 flex justify-between">
        {Array.from({ length: pegs }, (_, i) => (
          <span key={i} className="block w-4">
            <Placeholder id="W5-peg" ratio={0.35} />
          </span>
        ))}
      </span>
    </div>
  );
}

/** One wall of strings: a grid with `per` prints per row; children are the <li>s. */
export function Strings({
  per,
  label,
  children,
}: {
  per: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <ol
      aria-label={label}
      className="grid list-none gap-x-6 gap-y-12 overflow-x-clip px-2 pb-0 pt-1"
      style={{ gridTemplateColumns: `repeat(${per}, minmax(0, 1fr))` }}
    >
      {children}
    </ol>
  );
}
