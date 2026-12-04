# Seeding plan, Day 1 (simulated)

> **These are simulated priors, not observed data.** Every number below comes from `packages/chain-sim`
> running the real curse rules (`@sd/chain-core`) on the §21.1 prior rates. Nobody has claimed a tape yet.
> Day 2 replaces these priors with fitted rates (`pnpm sim fit` → `pnpm sim plan --observed`, §21.3).

Generated 2026-12-02 with `rng-seed 1`, so anyone can reproduce it byte for byte. Seed names never go in
this file (`privacy.md` rule 9).

## The model in one paragraph

A chain letter is a branching process. Each person who claims a tape passes it to 0–3 friends; each pass
is claimed with probability p_open. The mean number of claimed children per person is
**R = p_open × p_pass × E[passes per passer]**. With the §21.1 priors (0.7 × 0.5 × 1.8) R ≈ 0.63. When R < 1
every chain eventually stops, and S seeds produce about S × p_open / (1 − R) people in total (≈ 45 for 24
seeds). Real chain letters behave like this: Liben-Nowell & Kleinberg (PNAS 2008) reconstructed the
spread of Internet chain-letter petitions and found deep, narrow trees averaging about one child per
node, most nodes having exactly one. So the seed count, not virality, sets the Day 3 numbers.

The simulator adds what the formula leaves out:
- **time:** a link is claimed a log-normal delay after it is sent (median 6 h, p90 18 h), so a 32-hour
  window (Day 2 10:00 → Day 3 18:00 IST) holds only about 3–4 generations;
- **the real rules:** pass 1 comes before the ghost step, passes 2–3 only after a lift, links expire after
  7 days, and a tape lapses at its deadline (all enforced by `checkClaim`, `recordPass` and `nodeReducer`).

## Run: 24 seeds (the current plan)

`pnpm sim run --seeds 24 --runs 500`

```text
Seven Days chain-sim · run — SIMULATED from priors, not observed data
  seeds 24 · open 0.70 · pass-dist 0.50,0.20,0.20,0.10 (p_pass 0.50, E[passes | passer] 1.80)
  lift 0.40 · reply 0.40 · bond 0.25 · link→claim delay median 6 h, p90 18 h
  horizon 32 h · runs 500 · rng-seed 1

R (theory, p_open × Σk·p_k × P(claimed within 7 d)) = 0.630 · R (simulated mean offspring) = 0.632
Extinct by the horizon: 2.6% of runs · eventual extinction of all 24 seeds (branching theory): 100.0% (R < 1: every chain ends) · expected eventual cursed ≈ 45

by the horizon                      p10  p50  p90    mean
cursed                               22   32   44    32.7
reach-outs (L0, self-reported)        6   11   19    11.9
replies (self-reported)               1    3    6     3.3
bonds                                 0    2    3     1.8
max depth                             2    3    5     3.1
live chains (claim in last 12 h)      2    4    6     4.1

cursed over time (p10 / p50 / p90)
  h   0     0    0    0  
  h   4     3    5    8  ███
  h   8     8   12   17  ████████
  h  12    13   18   23  ████████████
  h  16    16   22   29  ███████████████
  h  20    18   25   33  █████████████████
  h  24    20   28   37  ███████████████████
  h  28    21   30   41  ████████████████████
  h  32    22   32   44  ██████████████████████

typical run #9 (cursed 32, nearest the median) — ● reached out (lifted) · ○ still cursed · ◌ lapsed (forgiven) · ✕ broken

chain of 9 (depth 5)
● seed
├── ●
│   ├── ●
│   │   ├── ●
│   │   │   └── ●
│   │   │       └── ●
│   │   └── ○
│   └── ○
└── ○

chain of 4 (depth 2)
● seed
├── ●
│   └── ○
└── ○

chain of 2 (depth 1)
● seed
└── ○

timing assumptions: pass 1 2 min after the claim; claim→lift median 15 min, p90 12 h; lift→reply median 6 h; no rewinds modelled.
rules: driven through @sd/chain-core (checkClaim, createNode, recordPass, nodeReducer); 0 claims hit expired links; 0 unexpected rule refusals; 0 runs capped.
```

## Plan: how many seeds reach the Day 3 target

`pnpm sim plan --target-cursed 50 --target-reach-outs 20 --by-hours 32 --confidence 0.8`

```text
Seven Days chain-sim · plan — SIMULATED from priors (§21.1: open 0.7, pass 0.5, 1.8 passes per passer)
target: ≥ 50 cursed and ≥ 20 reach-outs within 32 h, with 80.0% confidence
  open 0.70 · pass-dist 0.50,0.20,0.20,0.10 (p_pass 0.50, E[passes | passer] 1.80)
  lift 0.40 · reply 0.40 · bond 0.25 · link→claim delay median 6 h, p90 18 h
  horizon 32 h · runs 1000 · rng-seed 1

 seeds  P(target)  cursed p50  reach-outs p50
     9       0.0%          12               4
    15       0.1%          20               7
    24       3.1%          32              11
    40      44.5%          53              19
    54      79.5%          72              26
    55      81.3%          73              26  ← needed

Seeds needed: 55
```

The §21.3 reseed rule looks at the **median** projection, so the same target at 50% confidence:

`pnpm sim plan --target-cursed 50 --by-hours 32 --confidence 0.5`

```text
Seven Days chain-sim · plan — SIMULATED from priors (§21.1: open 0.7, pass 0.5, 1.8 passes per passer)
target: ≥ 50 cursed and ≥ 0 reach-outs within 32 h, with 50.0% confidence
  open 0.70 · pass-dist 0.50,0.20,0.20,0.10 (p_pass 0.50, E[passes | passer] 1.80)
  lift 0.40 · reply 0.40 · bond 0.25 · link→claim delay median 6 h, p90 18 h
  horizon 32 h · runs 1000 · rng-seed 1

 seeds  P(target)  cursed p50  reach-outs p50
     9       0.0%          12               4
    15       0.1%          20               7
    24       3.4%          32              11
    37      47.0%          49              17
    38      54.6%          51              18  ← needed
    40      62.9%          53              19

Seeds needed: 38
```

## What this says (under the priors)

- **24 seeds project a median of 32 cursed by Day 3 18:00** (80% range 22–44) and 11 reach-outs. That is
  below the §21.3 reseed threshold of 50, and the median of 4 live chains is below its threshold of 8.
- **About 38 seeds** give an even chance of reaching 50 cursed; **about 55** give 80% confidence of 50 cursed
  and 20 reach-outs.
- The §21.1 table's "~61 by Day 3 18:00" for 24 seeds counts every seed as claimed and four full
  generations at R = 0.7 (24 × (1 + 0.7 + 0.49 + 0.34) ≈ 61). In the simulation 30% of seeds never open,
  R is 0.63, and claim delays leave the third and fourth generations mostly unfinished by the horizon, so
  the same 24 seeds reach about half that.
- Expect to reseed at the Day 2 15:00 check unless the first fitted rates beat the priors. The cheapest
  lever is more one-to-one seeds; R itself only rises if people pass more or open more.

**Decision (team, Day 1 night):** seeds per developer = ____ (total ____). Recorded by: ____.

## Limits of this run

- All seeds are sent at hour 0. The §21.2 US evening wave (19:00–21:00 IST) is not modelled, nor are rewinds,
  ghost joins (L3) or follow-up nudges.
- Lift, reply and bond timing are fixed assumptions (claim → lift median 15 min, p90 12 h; lift → reply
  median 6 h; lift → bond median 12 h).
- Bonds and replies are counted from simple rates per lift; The Haunt itself is not simulated.

## Day 2 re-runs (§21.3)

```sh
pnpm sim fit --stats-url https://<site>/api/stats --seeds-sent <n> --out fit.json
pnpm sim run --observed fit.json --seeds <n> --horizon-hours <hours to Day 3 18:00>
pnpm sim plan --observed fit.json --target-cursed 50 --by-hours <hours to Day 3 18:00>
```

Save those outputs to `docs/launch/day2-20.md`, and label them as fitted from observed counters.
