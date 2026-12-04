# The 60-second demo

`/demo` shows the whole product to a first-time visitor in 60 seconds, on a laptop, with no login and no phone. The live URL appears here after the first production deploy: **`<APP_URL>/demo`**.

## Try it in 60 seconds

> **No login. A laptop is fine. 60 seconds.**
> 1. Open **<APP_URL>/demo** and press **INSERT TAPE**. The cursed tape plays its four captions (or press **SKIP**). Nothing runs before you press it.
> 2. Your "ghost" (someone you drifted from) is pre-filled. Press **Draft**: three openers arrive on index cards. The receipt shows everything that left your browser: the name is a blank.
> 3. Press **Send (demo)**, then stamp **I sent it**: the TV dies, a match strikes, and the room comes up in candlelight. Kavya (labelled DEMO GHOST · bot) replies; play one round of *Since We Last Spoke*.
> 4. Fly into **The Spread**: real, anonymous numbers. Then peek at **The Haunt**: candles that dim when friends go quiet, Polaroids and a plan.
> On a phone, open any invite link to see the real flow. Every bot says DEMO GHOST · bot, and every demo object carries one SCREENER COPY sticker. Demo activity is never counted.

## Chapter by chapter

The screener has one progress system: on a laptop, the sleeve on the right ("IN THIS SCREENER") lists the chapters with their timecodes and lights the one playing; on a phone, the tape counter at the top shows the timecode and "Chapter n of 8". **Next ▶▶|** (bottom-right on a phone) moves on from any chapter, and **Back** goes one chapter back, so nobody gets stuck. The Playwright scenarios E2E-02 (1280×800, keyboard only) and E2E-03 (390×844, taps) assert each budget in `e2e/demo.spec.ts`.

| Timecode | Chapter | What you see | What to point at | E2E budget |
|---|---|---|---|---|
| 00:00 | Cold open | The TV in the cold room, the cassette half in the slot, **INSERT TAPE**. After the tap: the odometer, then four captions (8.7 s). | No timer before the tap. Captions on, sound off until the tap. **SKIP** moves on at once; when the captions end, a 3 s countdown with **Pause** runs (WCAG 2.2.1). | first frame 1.5 s, cold 6 s |
| 00:10 | The rules | The rules on a rental slip; stamp **Accept the tape** (RENTED · DUE {date}) | "Nothing bad happens. Promise." | 4 s |
| 00:14 | Your ghost | The name written on a blank cassette label, a "stays in this browser" padlock sticker, memory chips | The lock sits inside the field | 6 s |
| 00:18 | The first line | Three openers on index cards (the cards are the choice); the receipt "WHAT LEFT YOUR BROWSER", raw request open on a laptop; OFFLINE DRAFTS on the receipt when the drafts are offline | The receipt's name line is a blank; the raw request shows `{friend}` | 6 s |
| 00:26 | Send it yourself | The message slip, a pretend share sheet (labelled targets, says it sends nothing, up for 2.2 s), "Did you send it?" with SENT / NOT YET stamps, then the lift (2.4 s): the TV powers off, the room goes dark, a match, the room swaps to candlelight | The thumbnail frame: a candle over the struck-through label and the REWOUND stamp | 7.5 s |
| 00:34 | A game with Kavya | Kavya (DEMO GHOST · bot) replies, "They replied"; one round of *Since We Last Spoke* on index cards | Pick her fib: it tears out, the truths get TRUE stamps, **Tell me more** opens a real message draft. Your fib is ordinary, so she may miss it. | 15 s |
| 00:46 | The Spread | The camera flies from the small demo reel to the real reel; DSEG7 counts "as of hh:mm" | Real counts; the demo reel is never counted | 10 s |
| 00:54 | The Haunt | A read-only demo Haunt: five candles on the shelf in every band, six Polaroids on a string, one NOW SHOWING summon; the end slip with **Curse a real friend** and **Behind the tape** | **Curse a real friend** starts a real tape | 5 s |

The whole path must finish within **60 s** (E2E budget `total`). Calm tape (in the ⋯ menu, on by default under reduced motion) turns the lift into a 300 ms cross-fade and removes static and the fib's tear.

## What stays honest

- **Every bot says DEMO GHOST · bot**, word for word, and each demo object (the tape, the shelf, the wall, the summon) carries one **SCREENER COPY** sticker.
- **Demo activity never reaches the public counters.** Demo nodes live on a separate demo reel.
- **AI off?** The drafts are offline examples, and the receipt says OFFLINE DRAFTS.
- **Realtime off?** The Spread uses the latest snapshot.
- **The demo game runs entirely in the browser.** It sends no game moves to the server.
- **The share sheet is pretend** and says so; nothing is sent from the demo.

## Running the demo locally

```bash
pnpm install && pnpm db:start && pnpm db:reset
cp .env.example apps/web/.env.local   # fill the Supabase values from `pnpm db:start`; DRAFT_MODE=mock
pnpm seed:demo --env dev              # creates the demo invite; put its raw token in DEMO_INVITE_TOKEN
pnpm dev                              # open http://localhost:3000/demo
pnpm e2e:demo                         # the timed demo-path checks
```

**Start over** (in the sleeve's small print on a laptop, or the ⋯ menu on a phone) asks first, then forgets this browser's demo. **Reset** the demo partition at any time with `pnpm db:reset` locally, or `pnpm seed:demo --env <dev|prod>` on a hosted project. The details are in [`docs/guidelines/demo-path.md`](docs/guidelines/demo-path.md).

## Presenting it live

1. Use a fresh incognito window at 1280×800 or larger, with sound on.
2. Say one line per chapter (the sleeve's "Watch for" panel has it); let **Next ▶▶|** pace you.
3. At "The first line", read the receipt aloud: "this is everything that left the browser". The name is a blank.
4. At "Send it yourself", stop talking for the lift: the TV dies, a match, candlelight.
5. End on **Curse a real friend**, and offer a phone with a real invite link for anyone who wants the full flow.
