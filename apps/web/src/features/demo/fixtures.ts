// The read-only demo Haunt on /demo (§24.3, FR-DEMO-004). All fictional; each demo object carries one SCREENER COPY
// sticker (spec-decisions #63). Costumes follow the DDL ids (spec-decisions #1): Kavya is `diya_spirit` (Lantern Wisp,
// the kindness costume); the others keep one costume each wherever they appear in this demo. The six photos are grey
// placeholders `P1-demo-1…6` until the team's captures land (brief §0.1); captions and alt text are
// public/demo/polaroids.json.
import type { CandleState, CostumeId } from "@sd/contracts";

export type DemoNeedsKey =
  "needs_kavya" | "needs_sam" | "needs_arjun" | "needs_rohan" | "needs_meera";

export type DemoBond = {
  handle: string;
  name: string;
  costumeId: CostumeId;
  flame: number;
  band: CandleState;
  /** Days since the last shared moment (0 = today). */
  lastTogetherDays: number;
  needsYou: DemoNeedsKey;
  /** Kavya is the Demo Ghost bot; the others are demo profiles. */
  bot: boolean;
};

export const DEMO_BONDS: readonly DemoBond[] = [
  {
    handle: "kavya_demo",
    name: "Kavya",
    costumeId: "diya_spirit",
    flame: 86,
    band: "lit",
    lastTogetherDays: 0,
    needsYou: "needs_kavya",
    bot: true,
  },
  {
    handle: "sam_demo",
    name: "Sam",
    costumeId: "zombie",
    flame: 74,
    band: "lit",
    lastTogetherDays: 2,
    needsYou: "needs_sam",
    bot: false,
  },
  {
    handle: "arjun_demo",
    name: "Arjun",
    costumeId: "pumpkin",
    flame: 52,
    band: "flickering",
    lastTogetherDays: 5,
    needsYou: "needs_arjun",
    bot: false,
  },
  {
    handle: "rohan_demo",
    name: "Rohan",
    costumeId: "mummy",
    flame: 24,
    band: "embers",
    lastTogetherDays: 11,
    needsYou: "needs_rohan",
    bot: false,
  },
  {
    handle: "meera_demo",
    name: "Meera",
    costumeId: "black_cat",
    flame: 6,
    band: "ghosting",
    lastTogetherDays: 22,
    needsYou: "needs_meera",
    bot: false,
  },
];

export type DemoPolaroid = {
  placeholder: string;
  caption: string;
  alt: string;
  tagged: string | null;
};

/** The 6 captions of §24.3 with the alt texts of public/demo/polaroids.json (photos: grey P1 placeholders). */
export const DEMO_POLAROIDS: readonly DemoPolaroid[] = [
  {
    placeholder: "P1-demo-1",
    caption: "college canteen, 2019, the samosa incident",
    alt: "Illustration: a canteen table with a plate of samosas, one flying off the plate, two glasses of chai and a bowl of chutney.",
    tagged: "arjun_demo",
  },
  {
    placeholder: "P1-demo-2",
    caption: "first salary chai",
    alt: "Illustration: a glass of cutting chai with steam beside an envelope and a small stack of coins, under a warm hanging bulb at a tea stall.",
    tagged: null,
  },
  {
    placeholder: "P1-demo-3",
    caption: "found the hoodie. not returning it.",
    alt: "Illustration: a blue hoodie with little ears laid out on a bed under a string of warm lights.",
    tagged: "kavya_demo",
  },
  {
    placeholder: "P1-demo-4",
    caption: "hostel terrace, 2am maggi, no regrets",
    alt: "Illustration: a rooftop terrace at night under a moon and stars, with a steaming pot of noodles and two steel cups on the parapet.",
    tagged: "rohan_demo",
  },
  {
    placeholder: "P1-demo-5",
    caption: "Ohio snow vs Pune rain: who wins",
    alt: "Illustration split in two: snow falling on a pine tree and a snowy yard on the left, rain falling on an orange umbrella and puddles on the right, divided by a zigzag bolt.",
    tagged: "sam_demo",
  },
  {
    placeholder: "P1-demo-6",
    caption: "the bench where we planned everything",
    alt: "Illustration: an empty park bench at dusk under a tree, two paper cups and an open notebook on the seat, a street lamp glowing nearby.",
    tagged: null,
  },
];

export type DemoVote = "yes" | "maybe" | null;
export type DemoSummon = {
  title: string;
  kind: "call";
  status: "open";
  risesInDays: number;
  options: readonly { label: string; kavya: DemoVote }[];
};

/** "Sunday call": Sat 19:00 / Sun 11:00 / Sun 20:00 IST; Kavya yes on Sun 11:00, maybe on Sat 19:00. */
export const DEMO_SUMMON: DemoSummon = {
  title: "Sunday call",
  kind: "call",
  status: "open",
  risesInDays: 6,
  options: [
    { label: "Sat 19:00 IST", kavya: "maybe" },
    { label: "Sun 11:00 IST", kavya: "yes" },
    { label: "Sun 20:00 IST", kavya: null },
  ],
};
