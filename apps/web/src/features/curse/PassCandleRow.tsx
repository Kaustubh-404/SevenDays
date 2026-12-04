"use client";
// PassCandleRow (§17.4; brief §6 /curse 1 and 6): the three copies of a tape as three blank tapes — not passed /
// passed / claimed. Each state is spelled out in text under its tape (never colour alone); the one up next sits in a
// pool of light. Recipient labels come from IndexedDB and are written on the tape's label on this device only.
import type { PassDto } from "@sd/contracts";
import { Cassette } from "@/components/objects";
import { useFeatureT } from "@/lib/i18n";
import { CURSE_STRINGS } from "./strings";

export function PassCandleRow({
  passes,
  labels,
  next,
}: {
  passes: readonly PassDto[];
  labels: ReadonlyMap<string, string>;
  /** The copy that is up next (sits in a pool of light). */
  next?: number | null;
}) {
  const ft = useFeatureT(CURSE_STRINGS);
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="font-spine text-sm text-bone-dim">{ft("candle_row_label")}</figcaption>
      <ol className="grid grid-cols-3 gap-3">
        {[1, 2, 3].map((n) => {
          const p = passes.find((x) => x.passNumber === n);
          const state = !p ? "unlit" : p.status === "claimed" ? "claimed" : "passed";
          const label = p ? labels.get(p.inviteId) : undefined;
          const text = ft(
            state === "unlit"
              ? "candle_unlit"
              : state === "claimed"
                ? "candle_claimed"
                : "candle_passed",
            { n },
          );
          return (
            <li
              key={n}
              data-candle={state}
              data-next={next === n || undefined}
              className={`flex flex-col items-center gap-2 text-center ${next === n ? "light-pool" : ""}`}
            >
              <Cassette
                size="sm"
                label={label ? <span className="text-lg">{label}</span> : "\u00a0"}
                subLabel={`COPY ${n}`}
              />
              <span className="text-sm leading-5 text-bone">{text}</span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
