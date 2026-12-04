"use client";
// /demo chapter 8 (§17.3, FR-DEMO-004, ui-brief §6 /haunt /wall /summons, spec decision #63): a read-only peek at a
// demo Haunt. Three demo objects, each with ONE SCREENER COPY sticker instead of per-element DEMO badges:
// - the shelf: five LitRows in all four candle bands (the flame is the status; no numbers on screen), Kavya's spine
//   carrying "DEMO GHOST · bot" word for word;
// - the wall: a StringLine of six Polaroids (grey P1-demo-1…6 placeholders until the captures land);
// - the summon: a NOW SHOWING Poster with its showtimes on TicketStubs.
// Nothing here is interactive and nothing is fetched.
import { KAVYA } from "@sd/games";
import { LitRow } from "@/features/haunt/LitRow";
import { Placeholder, Polaroid, Poster, StringLine, TicketStub } from "@/components/objects";
import { useT, useFeatureT } from "@/lib/i18n";
import { DEMO_BONDS, DEMO_POLAROIDS, DEMO_SUMMON } from "./fixtures";
import { BotLabel, Screener } from "./ui";
import { demoStrings } from "./strings";

function PeekTitle({
  id,
  children,
  seed,
}: {
  id: string;
  children: React.ReactNode;
  seed: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 id={id} className="text-xl text-bone">
        {children}
      </h3>
      <Screener seed={seed} />
    </div>
  );
}

export function HauntPeek() {
  const ft = useFeatureT(demoStrings);
  const { lang } = useT();
  return (
    <section
      aria-labelledby="demo-haunt-title"
      className="flex w-full flex-col gap-10"
      data-testid="haunt-peek"
    >
      <div className="flex flex-col gap-1">
        <h2 id="demo-haunt-title" tabIndex={-1} className="text-2xl text-bone outline-none">
          {ft("haunt_title")}
        </h2>
        <p className="text-base text-bone-dim">{ft("haunt_sub")}</p>
      </div>

      <section
        aria-labelledby="demo-bonds-title"
        className="flex flex-col gap-2"
        data-demo-object="shelf"
      >
        <PeekTitle id="demo-bonds-title" seed="shelf">
          {ft("bonds_title")}
        </PeekTitle>
        <ul className="flex flex-col gap-1">
          {DEMO_BONDS.map((b) => (
            <LitRow
              key={b.handle}
              name={b.bot ? KAVYA.name : b.name}
              handle={`@${b.handle}`}
              costumeId={b.costumeId}
              flame={b.flame}
              band={b.band}
              sticker={b.bot ? <BotLabel /> : undefined}
              line={ft(b.needsYou)}
            />
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="demo-wall-title"
        className="flex flex-col gap-4"
        data-demo-object="wall"
      >
        <PeekTitle id="demo-wall-title" seed="wall">
          {ft("wall_title")}
        </PeekTitle>
        <StringLine perString={3}>
          {DEMO_POLAROIDS.map((p) => (
            <Polaroid
              key={p.placeholder}
              seed={p.placeholder}
              flat
              alt={p.alt}
              caption={
                <>
                  {p.caption}
                  {p.tagged ? (
                    <span className="block font-body text-xs leading-4 text-ink-soft">
                      {ft("with_handle", { handle: p.tagged })}
                    </span>
                  ) : null}
                </>
              }
            >
              <span role="img" aria-label={p.alt} className="block size-full">
                <Placeholder id={p.placeholder} ratio={1} className="size-full" />
              </span>
            </Polaroid>
          ))}
        </StringLine>
      </section>

      <section
        aria-labelledby="demo-summon-title"
        className="flex flex-col gap-4"
        data-demo-object="summon"
      >
        <PeekTitle id="demo-summon-title" seed="summon">
          {ft("summon_title")}
        </PeekTitle>
        <Poster
          kicker={ft("now_showing")}
          title={DEMO_SUMMON.title}
          titleId="demo-summon-poster"
          seed="demo-summon"
          className="mx-auto"
          lang={lang === "hi" ? "en" : undefined}
        >
          <p className="text-center text-sm text-ink-soft">
            {ft("summon_open", { n: DEMO_SUMMON.risesInDays })}
          </p>
          {DEMO_SUMMON.options.map((o) => (
            <TicketStub key={o.label} label={o.label} torn={o.kavya === "yes"} className="mx-auto">
              {o.kavya
                ? ft("kavya_vote", { vote: ft(o.kavya === "yes" ? "vote_yes" : "vote_maybe") })
                : ft("no_votes")}
            </TicketStub>
          ))}
          <p className="text-center text-sm text-ink-soft">{ft("read_only")}</p>
        </Poster>
      </section>
    </section>
  );
}
