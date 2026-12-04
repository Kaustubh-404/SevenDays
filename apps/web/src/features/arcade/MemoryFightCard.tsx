"use client";
// Memory Fight card (FR-G-RW-004, CP-GAME-08): only the prompt and the two answers, generated on this device. It sits
// on the J-card as a torn-off slip of label paper: the prompt, both answers in handwriting, and the share button.
import { Stamp } from "@/components/objects";
import { useT, useFeatureT } from "@/lib/i18n";
import { ShareCardButton } from "./ShareCard";
import { ARCADE_STRINGS } from "./strings";

export interface MemoryFightCardProps {
  prompt: string;
  /** Your answer. */
  mine: string;
  /** Their answer. */
  theirs: string;
}

export function MemoryFightCard({ prompt, mine, theirs }: MemoryFightCardProps) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  // Shared from your side: "You say {their answer}. I say {your answer}. Settle this."
  const clean = (x: string) => x.trim().replace(/[.!?…]+$/, "");
  const line = t("CP-GAME-08", { a: clean(theirs), b: clean(mine) });
  const title = t("CP-GAME-rw_fight");
  return (
    <figure className="flex flex-col gap-3 border-y-2 border-dashed border-ink-soft/50 py-3 text-ink">
      <div>
        <Stamp ink="red" size="sm" seed={`fight:${prompt}`}>
          {title}
        </Stamp>
      </div>
      <figcaption className="text-lg font-semibold text-ink">{prompt}</figcaption>
      <div className="grid gap-2 sm:grid-cols-2">
        <p className="break-words font-hand text-hand text-ink">{theirs}</p>
        <p className="break-words font-hand text-hand text-ink">{mine}</p>
      </div>
      <p className="text-base text-ink">{line}</p>
      <div>
        <ShareCardButton
          filename="memory-fight.png"
          label={ft("fightShare")}
          savedLabel={ft("fightSaved")}
          spec={{
            kicker: title.toUpperCase(),
            title: prompt,
            blocks: [
              { label: "YOU SAY", text: theirs, tone: "phosphor" },
              { label: "I SAY", text: mine, tone: "lantern" },
            ],
            footer: line,
          }}
        />
      </div>
    </figure>
  );
}
