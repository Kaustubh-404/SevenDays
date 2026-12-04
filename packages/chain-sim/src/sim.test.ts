// Validates: FR-CURSE-009, FR-CURSE-010, FR-LINK-010, P-CORE-b, P-CORE-c, P-CORE-e, P-CORE-f
// chain-sim (§19.4): deterministic, matches the branching-process maths, and obeys the real rules.
import { describe, expect, it } from "vitest";
import { checkParams, planSeeds, simulate, simulateRun, theory } from "./sim";
import { checkEvents, parseEventLines } from "./check";
import { fitFromStats, wilson } from "./fit";
import { renderRun, renderTree } from "./report";

describe("simulate", () => {
  it("is deterministic for a fixed rng seed", () => {
    const a = simulate({ seeds: 12, runs: 150, rngSeed: 7 });
    const b = simulate({ seeds: 12, runs: 150, rngSeed: 7 });
    expect(b).toEqual(a);
    expect(renderRun(b)).toBe(renderRun(a));
    const c = simulate({ seeds: 12, runs: 150, rngSeed: 8 });
    expect(c.cursed.mean).not.toBe(a.cursed.mean);
  });

  it("mean offspring R ≈ p_open × p_pass × E[passes | passer] (§21.1)", () => {
    const s = simulate({ seeds: 40, runs: 400, rngSeed: 3 });
    expect(s.theory.r).toBeCloseTo(0.7 * 0.5 * 1.8, 3);
    expect(Math.abs(s.rSimulated - 0.63)).toBeLessThan(0.04);

    const t = simulate({
      seeds: 40,
      runs: 400,
      rngSeed: 4,
      openRate: 0.5,
      passDist: [0.2, 0.3, 0.3, 0.2],
      liftRate: 0.6,
    });
    expect(Math.abs(t.rSimulated - 0.5 * 0.8 * (1.5 / 0.8))).toBeLessThan(0.05);
  });

  it("links claimed after 7 days expire through the real claim check", () => {
    const p = {
      seeds: 30,
      runs: 200,
      rngSeed: 5,
      delayMedianH: 150,
      delayP90H: 400,
      horizonH: 2000,
    };
    const s = simulate(p);
    expect(s.expiredClaims).toBeGreaterThan(0);
    expect(Math.abs(s.rSimulated - theory(checkParams(p).params).r)).toBeLessThan(0.05);
    expect(s.theory.r).toBeLessThan(0.63);
  });

  it("never breaks the pass window: two or more children only under a lifted node", () => {
    const c = checkParams({ seeds: 30, horizonH: 72, rngSeed: 11 });
    for (let i = 0; i < 50; i++) {
      const run = simulateRun(c, i, true);
      expect(run.ruleRejections).toBe(0);
      const kids = new Map<number, number>();
      for (const n of run.tree ?? [])
        if (n.parent >= 0) kids.set(n.parent, (kids.get(n.parent) ?? 0) + 1);
      for (const [parent, count] of kids)
        if (count >= 2) expect(run.tree![parent]!.state).toBe("lifted");
    }
  });

  it("raises an impossible lift rate and says why", () => {
    const c = checkParams({ liftRate: 0.1 });
    expect(c.effectiveLiftRate).toBeCloseTo(0.3, 9);
    expect(c.warnings.join(" ")).toMatch(/passes 2–3 happen only after a lift/);
    expect(() => checkParams({ passDist: [0.5, 0.5, 0.5, 0.5] })).toThrow(/sum to 1/);
  });

  it("plan finds a seed count that meets the target", () => {
    const r = planSeeds({
      targetCursed: 20,
      targetReachOuts: 0,
      byHours: 32,
      confidence: 0.8,
      params: { runs: 200 },
    });
    expect(r.seedsNeeded).not.toBeNull();
    const row = r.rows.find((x) => x.seeds === r.seedsNeeded)!;
    expect(row.probability).toBeGreaterThanOrEqual(0.8);
  });

  it("draws trees", () => {
    const tree = [
      { parent: -1, state: "lifted", depth: 0, root: 0 },
      { parent: 0, state: "lifted", depth: 1, root: 0 },
      { parent: 1, state: "received", depth: 2, root: 0 },
      { parent: 0, state: "lapsed", depth: 1, root: 0 },
    ] as const;
    expect(renderTree(tree, 0)).toBe(["● seed", "├── ●", "│   └── ○", "└── ◌"].join("\n"));
  });
});

describe("check", () => {
  it("reports a node lifted twice and a claim by an ancestor, with minimal slices", () => {
    const { events, errors } = parseEventLines(
      [
        '{"at":"2026-12-03T04:30:00Z","type":"root_started","node":"n1","player":"a1"}',
        '{"at":"2026-12-03T04:31:00Z","type":"pass_created","node":"n1"}',
        '{"at":"2026-12-03T04:32:00Z","type":"warmed","node":"n1"}',
        '{"at":"2026-12-03T04:33:00Z","type":"summoned","node":"n1"}',
        '{"at":"2026-12-03T04:34:00Z","type":"reached_out","node":"n1"}',
        '{"at":"2026-12-03T04:35:00Z","type":"reached_out","node":"n1"}',
        '{"at":"2026-12-03T09:00:00Z","type":"claimed","node":"n2","player":"a1","parent":"n1","depth":1}',
        "not json",
      ].join("\n"),
    );
    expect(errors).toHaveLength(1);
    const report = checkEvents(events);
    expect(report.violations.map((v) => v.property).sort()).toEqual(["P-CORE-b", "P-CORE-e"]);
    const cycle = report.violations.find((v) => v.property === "P-CORE-b")!;
    expect(cycle.slice.map((e) => e.type)).toEqual(["root_started", "claimed"]);
  });

  it("a clean history has no violations", () => {
    const { events } = parseEventLines(
      [
        '{"at":"2026-12-03T04:30:00Z","type":"root_started","node":"n1","player":"a1"}',
        '{"at":"2026-12-03T04:31:00Z","type":"pass_created","node":"n1"}',
        '{"at":"2026-12-03T09:00:00Z","type":"claimed","node":"n2","player":"a2","parent":"n1","depth":1}',
        '{"at":"2026-12-10T04:30:00Z","type":"lapsed","node":"n1"}',
        '{"at":"2026-12-11T04:30:00Z","type":"rewound","node":"n1"}',
      ].join("\n"),
    );
    expect(checkEvents(events).violations).toEqual([]);
  });
});

describe("fit", () => {
  it("estimates R, open (with seeds sent), lift, reply and bond with 80% intervals", () => {
    const fit = fitFromStats(
      {
        cursed: 60,
        passed: 40,
        lifted: 24,
        reachedOut: 24,
        repliesSelf: 6,
        repliesVerified: 4,
        ghostsJoined: 2,
        bonds: 6,
      },
      { seedsSent: 24 },
    );
    expect(fit.r.est).toBeCloseTo(40 / 60, 9);
    expect(fit.r.lo).toBeLessThan(fit.r.est);
    expect(fit.open).toMatchObject({ est: 18 / 24, source: "observed" });
    expect(fit.lift.est).toBeCloseTo(0.4, 9);
    expect(fit.reply.est).toBeCloseTo(10 / 24, 9);
    expect(fit.params.passDist.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    const w = wilson(5, 10);
    expect(w.lo).toBeLessThan(0.5);
    expect(w.hi).toBeGreaterThan(0.5);
  });
});
