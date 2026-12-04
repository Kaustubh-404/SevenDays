"use client";
// StringLine (docs/design/ui-brief.md §3, §6 /wall, §5 H5 "Hang"): jute strings across the void with a clothespin
// holding each print. The string (W5) and the clothespin cut-out are captures, so until they land the string is a 3 px
// grey Placeholder strip ("W5-string") and each peg a small Placeholder ("W5-peg"). Prints hang at ±3° from their own
// seed (flat in Calm). Phone: 2 prints per string; laptop: 4. Presentational: the caller passes the items in order.
import { Children, isValidElement, type ReactNode, useSyncExternalStore } from "react";
import { seedRotation } from "@/lib/fx/seed";
import { Placeholder } from "./Placeholder";

/** Pure: split items into strings of `perString` (≥ 1; non-finite or < 1 → 1), keeping order. */
export function chunkStrings<T>(items: readonly T[], perString: number): T[][] {
  const n = Number.isFinite(perString) ? Math.max(1, Math.floor(perString)) : 1;
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n));
  return out;
}

export interface StringLineProps {
  /**
   * The prints (usually Polaroids), in order. Key each by its id: the key is the hang seed, so the print tilts exactly
   * as `seedRotation(id, 3)`. Pass `<Polaroid flat …>` inside so it isn't tilted twice.
   */
  children: ReactNode;
  /** Prints per string. Default: 2 on phone, 4 on laptop (≥ 1024 px). */
  perString?: number | undefined;
  className?: string | undefined;
}

interface Hung {
  node: ReactNode;
  seed: string;
}

function Strings({ items, per, className }: { items: Hung[]; per: number; className: string }) {
  return (
    <div className={className}>
      {chunkStrings(items, per).map((row, r) => (
        <div key={row[0]?.seed ?? r} className="relative pt-2">
          {/* the jute string (W5 capture slot) */}
          <span aria-hidden="true" className="absolute inset-x-0 top-2 block">
            <Placeholder id="W5-string" ratio={1} className="h-[3px] w-full" style={{ aspectRatio: "auto" }} />
          </span>
          <ul className="relative grid gap-4" style={{ gridTemplateColumns: `repeat(${per}, minmax(0, 1fr))` }}>
            {row.map((item) => (
              <li key={item.seed} className="flex min-w-0 flex-col items-center">
                {/* the clothespin (cut-out capture slot) */}
                <span aria-hidden="true" className="relative z-10 -mb-3 block w-4">
                  <Placeholder id="W5-peg" ratio={0.35} />
                </span>
                <div
                  className="w-full origin-top rotate-(--hang) calm:rotate-0"
                  style={{ ["--hang" as string]: `${seedRotation(item.seed, 3)}deg` }}
                >
                  {item.node}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

const LAPTOP = "(min-width: 1024px)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(LAPTOP);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** 4 on laptop, 2 on phone (2 during SSR and the first paint). */
function useDefaultPerString(): number {
  return useSyncExternalStore(
    subscribe,
    () => (window.matchMedia(LAPTOP).matches ? 4 : 2),
    () => 2,
  );
}

export function StringLine({ children, perString, className }: StringLineProps) {
  const fallback = useDefaultPerString();
  const items: Hung[] = Children.toArray(children).map((node, i) => ({
    node,
    seed: isValidElement(node) && node.key != null ? String(node.key).replace(/^\.\$/, "") : String(i),
  }));
  const n = perString ?? fallback;
  const per = Number.isFinite(n) ? Math.max(1, Math.floor(n)) : 1;
  return <Strings items={items} per={per} className={`flex flex-col gap-8 ${className ?? ""}`} />;
}
