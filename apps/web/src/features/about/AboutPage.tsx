"use client";
// /about (§17.2.20, FR-PRIV-007, FR-SAFE-006, §15.3, §15.10, §15.11, §22.4; ui-brief §6 /about): the privacy page, set
// as the back of a VHS sleeve. Synopsis, Special features, a Technical specifications box ("Your ghost's name: this
// phone only"), the tape-path diagram (phone → AI, redacted → phone → WhatsApp) in real text, what leaves your phone,
// what we never do, a "Rated K for Kindness" parody box (no real rating marks), safety and helplines, Behind the tape,
// credits and the third-party disclosure. Anchors: #privacy, #safety, #behind (#credits too).
import { Lock, Phone, Server } from "@/components/shared/icons";
import { Icon, type IconName } from "@/components/shared/Icon";
import { SleevePanel } from "@/components/objects/Sleeve";
import { useState, type ReactNode } from "react";
import { BehindTheTape } from "@/components/about/BehindTheTape";
import { useFeatureT, useT } from "@/lib/i18n";
import { useClientValue } from "@/features/curse/local";
import { ABOUT_STRINGS } from "./strings";

const hashIsBehind = () => window.location.hash === "#behind";

/**
 * PLACEHOLDER — replace with the real contact address before launch (§15.10 "they can ask via the email on /about").
 * The `.invalid` TLD can never receive mail, so a forgotten placeholder fails safely.
 */
export const CONTACT_EMAIL = "privacy@seven-days.invalid";

/**
 * Crisis lines (FR-SAFE-006, docs/spec-decisions.md #14).
 * TODO(before launch, §18.5 item 9): RE-VERIFY BOTH NUMBERS on the day of launch — India Tele-MANAS 14416 and
 * US 988 Suicide & Crisis Lifeline. Do not ship without checking them against the official sources.
 */
const HELPLINES = [
  { id: "in", copy: "CP-SAFE-crisis_in", tel: "14416" },
  { id: "us", copy: "CP-SAFE-crisis_us", tel: "988" },
] as const;

/** §22.4 third-party disclosure, verbatim (also in the README). Kept in English everywhere on purpose. */
const DISCLOSURE =
  "Optional AI drafting uses the Anthropic API under its terms; the app works without it. Data is stored with Supabase (Mumbai) and served by Vercel. Analytics are first-party counters plus Umami (no cookies).";

/** docs/CREDITS.md */
const FONTS = [
  { font: "Anek Latin and Anek Devanagari (Ek Type)", licence: "SIL Open Font License 1.1" },
  { font: "Yatra One (Catherine Leigh Schmidt)", licence: "SIL Open Font License 1.1" },
  { font: "Sixtyfour (Jens Kutilek)", licence: "SIL Open Font License 1.1" },
  { font: "DSEG7 Classic (keshikan), unmodified", licence: "SIL Open Font License 1.1" },
  { font: "Shantell Sans (Shantell Martin, Arrow Type)", licence: "SIL Open Font License 1.1" },
  { font: "Kalam (Indian Type Foundry)", licence: "SIL Open Font License 1.1" },
] as const;

const ROWS = ["ghost", "ai", "pass", "msg", "candle", "tape", "games", "haunt"] as const;

export function AboutPage() {
  const { t, lang } = useT();
  const at = useFeatureT(ABOUT_STRINGS);
  const hiProps = lang === "hi" ? { lang: "hi" } : {};
  // /about#behind opens the drawer straight away; closing it leaves it closed.
  const hashBehind = useClientValue(hashIsBehind, false, ["hashchange"]);
  const [drawer, setDrawer] = useState<boolean | null>(null);
  const behindOpen = drawer ?? hashBehind;

  const path: {
    icon: IconName;
    title: "path_1" | "path_2" | "path_3" | "path_4";
    sub: "path_1_sub" | "path_2_sub" | "path_3_sub" | "path_4_sub";
  }[] = [
    { icon: "phone", title: "path_1", sub: "path_1_sub" },
    { icon: "robot", title: "path_2", sub: "path_2_sub" },
    { icon: "phone", title: "path_3", sub: "path_3_sub" },
    { icon: "message", title: "path_4", sub: "path_4_sub" },
  ];
  const specs = [
    ["spec_ghost_k", "spec_ghost_v"],
    ["spec_ai_k", "spec_ai_v"],
    ["spec_msg_k", "spec_msg_v"],
    ["spec_contacts_k", "spec_contacts_v"],
    ["spec_games_k", "spec_games_v"],
    ["spec_ads_k", "spec_ads_v"],
  ] as const;

  return (
    <div className="mx-auto w-full max-w-3xl px-gutter py-8 lg:px-gutter-laptop" {...hiProps}>
      {/* The back of the sleeve: kraft card stock, printed panels on it. */}
      <article className="paper-kraft on-paper flex flex-col gap-10 px-4 py-6 text-ink sm:px-8 sm:py-8">
        <header className="flex flex-col gap-4">
          <h1 className="text-3xl text-ink">{at("title")}</h1>
          <p className="measure flex items-start gap-2 text-lg font-semibold text-ink">
            <Lock aria-hidden="true" className="mt-1 size-5 shrink-0" />
            <span>{at("privacy_lead")}</span>
          </p>
          <nav aria-label={at("nav_label")} className="flex flex-wrap gap-x-5 gap-y-1">
            {(
              [
                ["#privacy", "nav_privacy"],
                ["#safety", "nav_safety"],
                ["#behind", "nav_behind"],
                ["#credits", "nav_credits"],
              ] as const
            ).map(([href, key]) => (
              <a key={href} href={href} className="ink-link text-base font-semibold text-ink">
                {at(key)}
              </a>
            ))}
          </nav>
        </header>

        <div className="grid items-start gap-4 md:grid-cols-2">
          <SleevePanel heading={at("synopsis_title")}>
            <p className="measure">{at("lead")}</p>
          </SleevePanel>
          <SleevePanel heading={at("features_title")}>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-base">
              {(["feat_1", "feat_2", "feat_3", "feat_4", "feat_5"] as const).map((k) => (
                <li key={k}>{at(k)}</li>
              ))}
            </ul>
          </SleevePanel>
        </div>

        {/* 1–2. Privacy: the specs box, the tape path, what leaves your phone, what we never do (FR-PRIV-007, §15.3). */}
        <section
          id="privacy"
          aria-labelledby="privacy-h"
          className="flex scroll-mt-20 flex-col gap-6"
        >
          <h2 id="privacy-h" className="text-2xl text-ink">
            {at("privacy_title")}
          </h2>

          <SleevePanel heading={at("specs_title")} className="border-2 border-ink">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
              {specs.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="font-spine text-sm text-ink sm:pt-0.5">{at(k)}</dt>
                  <dd className="m-0 -mt-1 text-base font-semibold text-ink sm:mt-0">{at(v)}</dd>
                </div>
              ))}
            </dl>
          </SleevePanel>

          <div className="flex flex-col gap-3">
            <h3 className="text-xl text-ink">{at("path_title")}</h3>
            <ol aria-label={at("path_label")} className="grid list-none gap-3 p-0 sm:grid-cols-4">
              {path.map((p, i) => (
                <li
                  key={`${p.title}-${i}`}
                  className="paper on-paper relative flex flex-col gap-1 px-3 py-3 shadow-none"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <Icon name={p.icon} size={22} />
                    <span>
                      <span className="sr-only">{i + 1}. </span>
                      {at(p.title)}
                    </span>
                  </span>
                  <span className="text-sm text-ink">
                    <FriendToken text={at(p.sub)} />
                  </span>
                  {i < path.length - 1 ? (
                    <Icon
                      name="tr-play"
                      size={16}
                      className="absolute -bottom-3 left-1/2 z-10 -translate-x-1/2 rotate-90 text-ink sm:-right-3 sm:bottom-auto sm:left-auto sm:top-1/2 sm:-translate-y-1/2 sm:translate-x-0 sm:rotate-0"
                    />
                  ) : null}
                </li>
              ))}
            </ol>
          </div>

          <h3 className="text-xl text-ink">{t("CP-PRIV-what_leaves")}</h3>
          <ul className="flex flex-col gap-3">
            {ROWS.map((r) => (
              <li key={r} className="paper on-paper flex flex-col gap-2 px-4 py-3 shadow-none">
                <p className="font-semibold text-ink">{at(`row_${r}`)}</p>
                <p className="flex gap-2 text-sm text-ink">
                  <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <span>
                    <span className="font-semibold">{t("CP-PRIV-stays")}: </span>
                    {at(`row_${r}_stays`)}
                  </span>
                </p>
                <p className="flex gap-2 text-sm text-ink">
                  <Server aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <span>
                    <span className="font-semibold">{t("CP-PRIV-reaches")}: </span>
                    <FriendToken text={at(`row_${r}_reaches`)} />
                  </span>
                </p>
              </li>
            ))}
          </ul>

          <p className="measure text-base font-semibold text-ink">{t("CP-PRIV-doesnt_follow")}</p>

          <Sub title={at("keep_title")}>
            <ul className="measure flex list-disc flex-col gap-1 pl-5 text-sm text-ink">
              {(["keep_1", "keep_2", "keep_3", "keep_4", "keep_5", "keep_6"] as const).map((k) => (
                <li key={k}>{at(k)}</li>
              ))}
            </ul>
            <p className="measure text-sm text-ink">{at("analytics")}</p>
          </Sub>

          <Sub title={at("never_title")}>
            <ul className="measure flex list-disc flex-col gap-1 pl-5 text-sm text-ink">
              {(["never_1", "never_2", "never_3", "never_4", "never_5"] as const).map((k) => (
                <li key={k}>{at(k)}</li>
              ))}
            </ul>
          </Sub>

          <Sub title={at("delete_title")}>
            <p className="measure text-sm text-ink">
              {at("delete_body", { email: "\u0000" })
                .split("\u0000")
                .map((part, i, arr) => (
                  <span key={i}>
                    {part}
                    {i < arr.length - 1 ? (
                      <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold">
                        {CONTACT_EMAIL}
                      </a>
                    ) : null}
                  </span>
                ))}
            </p>
          </Sub>
        </section>

        {/* The parody rating box: our own letter in a printed square, no real ratings-board marks. */}
        <section
          aria-labelledby="rated-h"
          className="flex items-stretch gap-4 border-[3px] border-ink p-3"
        >
          <span
            aria-hidden="true"
            className="grid w-16 shrink-0 place-items-center border-[3px] border-ink text-3xl font-bold leading-none text-ink"
          >
            {at("rated_letter")}
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id="rated-h" className="font-spine text-base text-ink">
              {at("rated_title")}
            </h2>
            <p className="text-sm text-ink">{at("rated_body")}</p>
            <p className="text-xs text-ink">{at("rated_note")}</p>
          </div>
        </section>

        {/* 3–4. Safety and helplines (FR-SAFE-006, §15.9). */}
        <section
          id="safety"
          aria-labelledby="safety-h"
          className="flex scroll-mt-20 flex-col gap-6"
        >
          <h2 id="safety-h" className="text-2xl text-ink">
            {at("safety_title")}
          </h2>
          <Sub title={at("ghost_title")}>
            <p className="measure text-sm text-ink">{t("CP-SAFE-02")}</p>
            <p className="measure text-sm text-ink">{t("CP-SAFE-cut_off")}</p>
          </Sub>
          <Sub title={at("block_title")}>
            <p className="measure text-sm text-ink">{at("block_body")}</p>
            <p className="measure text-sm text-ink">{at("break_body")}</p>
          </Sub>
          <Sub title={at("age_title")}>
            <p className="measure text-sm text-ink">{at("age_body")}</p>
          </Sub>
          <SleevePanel heading={at("help_title")}>
            <div id="helplines" className="flex flex-col gap-3">
              <p className="measure text-sm text-ink">{t("CP-SAFE-crisis_intro")}</p>
              <ul className="flex flex-col gap-2">
                {HELPLINES.map((h) => (
                  <li key={h.id}>
                    <a
                      href={`tel:${h.tel}`}
                      className="key key-lantern no-underline normal-case tracking-normal"
                    >
                      <Phone aria-hidden="true" className="size-5" />
                      {t(h.copy)}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-ink">{at("help_note")}</p>
            </div>
          </SleevePanel>
        </section>

        {/* 5. Behind the tape (built in components/about). */}
        <section
          id="behind"
          aria-labelledby="behind-h"
          className="flex scroll-mt-20 flex-col gap-4"
        >
          <h2 id="behind-h" className="text-2xl text-ink">
            {t("CP-PRIV-behind_tape")}
          </h2>
          <p className="measure text-sm text-ink">{at("behind_intro")}</p>
          <div>
            <BehindTheTape open={behindOpen} onOpenChange={setDrawer} />
          </div>
        </section>

        {/* 6. Credits, licences, services, disclosure (§15.11, §22.4, docs/CREDITS.md): the sleeve's small print. */}
        <section
          id="credits"
          aria-labelledby="credits-h"
          className="flex scroll-mt-20 flex-col gap-6 border-t-2 border-ink/40 pt-6"
        >
          <h2 id="credits-h" className="text-2xl text-ink">
            {at("credits_title")}
          </h2>
          <Sub title={at("fonts_title")}>
            <table className="w-full max-w-lg border-collapse text-left text-sm" lang="en">
              <thead>
                <tr className="text-ink">
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    {at("font_col")}
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    {at("licence_col")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {FONTS.map((f) => (
                  <tr key={f.font} className="border-t border-ink/30">
                    <th scope="row" className="py-2 pr-4 font-normal text-ink">
                      {f.font}
                    </th>
                    <td className="py-2 text-ink">{f.licence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="measure text-sm text-ink">{at("icons_line")}</p>
            <p className="measure text-sm text-ink">{at("sound_line")}</p>
            <p className="measure text-sm text-ink">{at("textures_line")}</p>
            <p className="measure text-sm text-ink">{at("photos_line")}</p>
            <p className="measure text-sm text-ink">
              {at("candle_line")}{" "}
              <a
                className="ink-link"
                href="https://commons.wikimedia.org/wiki/File:027_Lighting_And_Blowing_Of_A_Candle_(Slow_Motion)_Video_By_Giles_Laurent.webm"
                rel="noopener noreferrer"
              >
                Source
              </a>{" "}
              ·{" "}
              <a className="ink-link" href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener noreferrer">
                CC BY-SA 4.0
              </a>
            </p>
            <p className="measure text-sm text-ink">{at("tape_line")}</p>
          </Sub>
          <Sub title={at("services_title")}>
            <ul className="measure flex list-disc flex-col gap-1 pl-5 text-sm text-ink">
              {(
                [
                  "service_anthropic",
                  "service_supabase",
                  "service_vercel",
                  "service_umami",
                ] as const
              ).map((k) => (
                <li key={k}>{at(k)}</li>
              ))}
            </ul>
            <p className="measure text-sm text-ink">{at("licence_line")}</p>
          </Sub>
          <Sub title={at("disclosure_title")}>
            <p className="measure text-sm text-ink" lang="en">
              {DISCLOSURE}
            </p>
          </Sub>
        </section>
      </article>
    </div>
  );
}

/** Shows the literal `{friend}` placeholder as a hand-ruled blank, so the redaction is visible in the text. */
function FriendToken({ text }: { text: string }) {
  const parts = text.split("{friend}");
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 ? (
            <code className="mx-0.5 border-b-2 border-ink px-1 font-body font-semibold text-ink">
              {"{friend}"}
            </code>
          ) : null}
        </span>
      ))}
    </>
  );
}

function Sub({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xl text-ink">{title}</h3>
      {children}
    </div>
  );
}
