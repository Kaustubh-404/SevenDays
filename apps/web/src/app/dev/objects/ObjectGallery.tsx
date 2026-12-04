"use client";
import { useState } from "react";
import { World } from "@/components/shell/World";
import {
  BlankLabel, BLANK_LABEL_INPUT, Candle, Cassette, CostumeAvatar, Envelope, GameBox, JCard, LightPool, MessageSlip,
  Odometer, Polaroid, Poster, Receipt, Reel, RentalSlip, ShadowPuppet, Sleeve, SleevePanel, SlideSwitch, Spine, Stamp,
  StampBox, Sticker, StringLine, TicketStub, ToggleSwitch, TV, VCRPanel,
} from "@/components/objects";
import { PrimaryButton, GhostButton } from "@/components/shared";

const BANDS = [
  { band: "lit", flame: 92 },
  { band: "flickering", flame: 62 },
  { band: "embers", flame: 31 },
  { band: "ghosting", flame: 8 },
] as const;

function Section({ title, temp, children }: { title: string; temp: number; children: React.ReactNode }) {
  return (
    <World temp={temp} className="min-h-0 px-4 py-10 md:px-8">
      <h2 className="mb-6 text-2xl">{title}</h2>
      <div className="flex flex-col gap-10">{children}</div>
    </World>
  );
}

export function ObjectGallery() {
  const [tone, setTone] = useState<"warm" | "funny" | "short">("warm");
  const [on, setOn] = useState(false);
  const [pick, setPick] = useState(0);
  const [sealed, setSealed] = useState(false);
  const [torn, setTorn] = useState(false);
  const [off, setOff] = useState(false);
  return (
    <main className="flex flex-col">
      <Section title="Cold world (--temp 0)" temp={0}>
        <div className="flex flex-wrap items-start gap-6">
          <div className="w-full max-w-sm">
            <TV poweredOff={off} onPoweredOff={() => setTimeout(() => setOff(false), 1200)}>
              <p className="p-4 font-osd text-osd text-osd">PLAY SP</p>
            </TV>
            <GhostButton className="mt-3" onClick={() => setOff(true)}>Power off (H2)</GhostButton>
          </div>
          <VCRPanel clock={{ d: 6, h: 4, m: 12 }} clockLabel="6 days 4 hours 12 minutes left" copies={2} rec>
            <PrimaryButton>Insert tape</PrimaryButton>
          </VCRPanel>
        </div>
        <div className="flex flex-wrap gap-6">
          <SlideSwitch label="Tone" value={tone} onChange={setTone} options={[{ value: "warm", label: "SP", ariaLabel: "SP: warm" }, { value: "funny", label: "LP", ariaLabel: "LP: funny" }, { value: "short", label: "EP", ariaLabel: "EP: short" }]} />
          <div className="w-72"><ToggleSwitch label="Calm tape" description="No static, soft fades." on={on} onChange={setOn} /></div>
          <Odometer value={14} label="hands" />
          <Odometer value={123456} label="reach-outs" />
        </div>
        <div className="w-64"><Reel label="The Spread" stamp={<Sticker kind="screener" />}><span /></Reel></div>
      </Section>

      <Section title="Twilight (--temp 0.4)" temp={0.4}>
        <div className="grid max-w-3xl gap-6 md:grid-cols-2">
          <Cassette label="Riya" subLabel="CURSED · 7 DAYS" />
          <Cassette label="Meera" subLabel="CURSED · 7 DAYS" struck writeIn="rewound with love ✓" />
        </div>
        <BlankLabel heading="Name your ghost" aside={<Sticker kind="custom">stays on this phone</Sticker>}>
          <input aria-label="Ghost name" className={BLANK_LABEL_INPUT} defaultValue="Riya" />
        </BlankLabel>
        <div role="radiogroup" aria-label="Drafts" className="grid max-w-3xl gap-4 md:grid-cols-3">
          {["Hey {friend}! Saw a chai stall today and thought of you.", "Okay {friend}, confession: I still have your umbrella.", "Been too long. Coffee soon?"].map((t, i) => (
            <MessageSlip key={i} index={i} text={t} selected={pick === i} onSelect={() => setPick(i)} friendLabel="your friend" />
          ))}
        </div>
        <div className="max-w-sm">
          <Receipt title="WHAT LEFT YOUR PHONE" header={<Sticker kind="offline" />} lines={[{ k: "language", v: "hinglish" }, { k: "tone", v: "warm" }, { k: "memory", v: "college canteen with {friend}" }, { k: "name", v: "", blank: true }]} raw={<pre className="text-xs">{`{ "lang": "hinglish", "vibe": "warm" }`}</pre>} />
        </div>
        <div className="max-w-md">
          <RentalSlip title="The rules" stamps={<StampBox stamp="RENTED · DUE 11 DEC">Accept the tape</StampBox>}>
            <p className="text-base">Pass it to one friend. Nothing bad happens. Promise.</p>
          </RentalSlip>
        </div>
      </Section>

      <Section title="Warm world (--temp 1)" temp={1}>
        <div className="flex flex-wrap items-end gap-10">
          {BANDS.map((b) => (
            <LightPool key={b.band} intensity={b.flame / 100} className="flex flex-col items-center gap-2 p-6">
              <Candle flame={b.flame} band={b.band} name="Kavya" size="lg" showLabel />
            </LightPool>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <CostumeAvatar costumeId="bedsheet_ghost" size={64} handle="riya" />
          <CostumeAvatar costumeId="pumpkin" size={48} handle="arjun" ghosting="ghosting" />
          <ShadowPuppet costumeId="black_cat" flame={70} />
          <Stamp ink="red">REWOUND</Stamp>
          <Stamp ink="blue">HOUSEFULL</Stamp>
          <Sticker kind="new" />
          <Sticker kind="needs" />
          <Sticker kind="liveish" />
        </div>
        <div className="flex max-w-2xl flex-col gap-3">
          {BANDS.map((b) => (
            <Spine key={b.band} title={b.band === "lit" ? "Meera" : b.band === "flickering" ? "Kavya" : b.band === "embers" ? "Arjun" : "Sam"}>
              <Candle flame={b.flame} band={b.band} name="friend" size="sm" />
            </Spine>
          ))}
          <Spine title="Reserved for ______" empty />
        </div>
        <StringLine>
          {[1, 2, 3, 4].map((i) => (
            <Polaroid key={i} seed={`p${i}`} alt="A placeholder photo" caption={i === 1 ? "chai at 2 am" : "the terrace"} date="03 12 26" flat />
          ))}
        </StringLine>
        <div className="grid max-w-4xl gap-8 md:grid-cols-3">
          <GameBox title="Coffin Drop" meta="2 players · 2 min" />
          <GameBox title="Trick or Treat" meta="2 players · 2 min" ajar peek={<ShadowPuppet costumeId="bat" flame={80} />} />
          <Envelope label="Round 1" sealed={sealed} onSeal={() => setSealed(true)} />
        </div>
        <div className="grid max-w-4xl gap-8 md:grid-cols-2">
          <JCard title="Remember When" tracks={[{ n: 1, title: "the bus that never came", side: "A" }, { n: 2, title: "Diwali on the roof", side: "A" }]} />
          <Poster kicker="NOW SHOWING" title="Chai on Saturday">
            <TicketStub label="Sat 7 pm" torn={torn} onTear={() => setTorn(true)} ariaLabel="Vote for Saturday 7 pm" />
          </Poster>
        </div>
        <div className="max-w-2xl">
          <Sleeve title="About Seven Days" credits="Fonts: Anek, Yatra One, Sixtyfour, DSEG7, Shantell Sans, Kalam (OFL)">
            <SleevePanel heading="Technical specifications">Your ghost&apos;s name: this phone only.</SleevePanel>
          </Sleeve>
        </div>
      </Section>
    </main>
  );
}
