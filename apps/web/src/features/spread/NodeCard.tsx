"use client";
// Tap a node (§7.5): depth, state, when (relative), descendants, and "ghost-born branch" if applicable. No identities.
// Also the "Find my candle" result. It is an index card laid on the reel (brief §3), ink on paper, not a UI card.
import { Icon } from "@/components/shared/Icon";
import { Sticker } from "@/components/objects/Sticker";
import { useFeatureT, useT } from "@/lib/i18n";
import { isGhostBorn, lineageOf, statusOf, type SNode } from "./model";
import { STATUS_KEY, relativeTime } from "./ListView";
import { formatCount } from "./format";
import { spreadStrings } from "./strings";

export function NodeCard({
  nodes,
  nodeKey,
  mine,
  onClose,
}: {
  nodes: readonly SNode[];
  nodeKey: string;
  mine: boolean;
  onClose: () => void;
}) {
  const { lang } = useT();
  const ft = useFeatureT(spreadStrings);
  const n = nodes.find((x) => x.key === nodeKey);
  if (!n) return null;
  const lin = lineageOf(nodes, nodeKey);
  const ghost = isGhostBorn(nodes, nodeKey);
  return (
    <section
      aria-live="polite"
      aria-label={ft("card_generation", { d: n.d })}
      className="paper-card pointer-events-auto relative w-[min(300px,calc(100vw-2rem))] p-4 pr-12 text-sm"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-1 top-1 inline-flex size-11 items-center justify-center rounded-paper text-ink-soft hover-fine:text-ink"
      >
        <Icon name="close" className="size-4" />
        <span className="sr-only">{ft("close")}</span>
      </button>
      {mine ? (
        <p className="mb-2 text-base font-semibold leading-snug text-ink">
          {lin.descendants.length > 0
            ? ft("find_card", { n: lin.generations, m: lin.descendants.length })
            : ft("find_card_none")}
        </p>
      ) : null}
      <p className="font-spine text-base text-ink">
        {n.d === 0 && n.demo === 0
          ? ft("card_seed")
          : ft("card_generation", { d: formatCount(n.d) })}
      </p>
      <ul className="mt-2 flex flex-col gap-1 text-ink">
        <li>{ft(STATUS_KEY[statusOf(n)])}</li>
        <li className="text-ink-soft">{ft("card_when", { when: relativeTime(n.t, lang) })}</li>
        <li className="text-ink-soft">
          {ft("card_descendants", { n: formatCount(lin.descendants.length) })}
        </li>
        {ghost ? (
          <li className="inline-flex items-center gap-1.5">
            <Icon name="ghost" className="size-4" />
            {ft("card_ghost_born")}
          </li>
        ) : null}
        {n.demo === 1 ? (
          <li className="mt-1 flex flex-wrap items-center gap-2">
            <Sticker kind="screener" seed="spread-node">
              {ft("screener")}
            </Sticker>
            <span className="text-ink-soft">{ft("card_demo")}</span>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
