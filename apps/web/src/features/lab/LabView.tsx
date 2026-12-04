"use client";
// /lab — Curse Lab (§17.2.21, S): sliders → "Simulate 2,000 chains" with @sd/chain-sim's browser-safe `simulate()`
// in a Web Worker (so the page never freezes) → a percentile chart, one typical tree growing, and a one-sentence
// summary. Same rules as the real tape (the simulator drives @sd/chain-core). A cold-world screen (brief §1, §3): the
// controls are the deck's front panel on the cold surface, the result prints on a thermal receipt, and the chart and
// the typical tree sit on the void in cold light. No cards.
import { useEffect, useId, useRef, useState } from "react";
import { DEFAULT_PARAMS, simulate, type SimParams, type SimSummary } from "@sd/chain-sim";
import { PrimaryButton, GhostButton } from "@/components/shared";
import { useFeatureT } from "@/lib/i18n";
import { PercentileChart } from "./PercentileChart";
import { TypicalTree } from "./TypicalTree";
import { labStrings } from "./strings";
import type { SimResult, SimJob } from "./sim.worker";

const RUNS = 2000;

type Inputs = {
  seeds: number;
  open: number;
  pass: number;
  w1: number;
  w2: number;
  w3: number;
  hours: number;
};

/** Sliders → simulator params. passDist = [1 − pass, pass·w1, pass·w2, pass·w3] (weights normalised, exact sum). */
export function toParams(i: Inputs): Partial<SimParams> {
  const total = i.w1 + i.w2 + i.w3 || 1;
  const p0 = 1 - i.pass;
  const p1 = (i.pass * i.w1) / total;
  const p2 = (i.pass * i.w2) / total;
  const p3 = Math.max(0, 1 - p0 - p1 - p2);
  return {
    seeds: i.seeds,
    openRate: i.open,
    passDist: [p0, p1, p2, p3],
    horizonH: i.hours,
    runs: RUNS,
    rngSeed: 1,
  };
}

const DEFAULTS: Inputs = (() => {
  const [p0, p1, p2, p3] = DEFAULT_PARAMS.passDist;
  return {
    seeds: 24,
    open: DEFAULT_PARAMS.openRate,
    pass: Math.round((1 - p0) * 100) / 100,
    w1: Math.round(p1 * 100),
    w2: Math.round(p2 * 100),
    w3: Math.round(p3 * 100),
    hours: 48,
  };
})();

function Slider({
  label,
  help,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  help?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-spine text-sm text-bone">
          {label}
        </label>
        <output htmlFor={id} className="font-clock text-xl leading-none text-lantern">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={format(value)}
        {...(help ? { "aria-describedby": `${id}-h` } : {})}
        className="h-11 w-full cursor-pointer accent-[var(--lantern)]"
      />
      {help ? (
        <p id={`${id}-h`} className="text-sm text-bone-dim">
          {help}
        </p>
      ) : null}
    </div>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function LabView() {
  const ft = useFeatureT(labStrings);
  const [inputs, setInputs] = useState<Inputs>(DEFAULTS);
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState<SimSummary | null>(null);
  const [ranHours, setRanHours] = useState(48);
  const [error, setError] = useState<string | null>(null);
  const [mainThread, setMainThread] = useState(false);
  const worker = useRef<Worker | null>(null);
  const reqId = useRef(0);

  useEffect(() => () => worker.current?.terminate(), []);

  const set = (k: keyof Inputs) => (v: number) => setInputs((s) => ({ ...s, [k]: v }));

  const finish = (s: SimSummary | null, err: string | null) => {
    setRunning(false);
    if (s) {
      setSummary(s);
      setRanHours(s.params.horizonH);
    }
    setError(err);
  };

  const run = () => {
    const params = toParams(inputs);
    const id = ++reqId.current;
    setRunning(true);
    setError(null);
    try {
      if (!worker.current) {
        worker.current = new Worker(new URL("./sim.worker.ts", import.meta.url), {
          type: "module",
        });
      }
      const w = worker.current;
      w.onmessage = (e: MessageEvent<SimResult>) => {
        if (e.data.id !== reqId.current) return;
        if (e.data.ok) finish(e.data.summary, null);
        else finish(null, ft("error"));
      };
      w.onerror = () => {
        worker.current?.terminate();
        worker.current = null;
        finish(null, ft("error"));
      };
      w.postMessage({ id, params } satisfies SimJob);
    } catch {
      // No workers (very old browser or a locked-down page): run here after the "running" state has painted.
      setMainThread(true);
      window.setTimeout(() => {
        try {
          finish(simulate(params), null);
        } catch {
          finish(null, ft("error"));
        }
      }, 50);
    }
  };

  const cancel = () => {
    reqId.current++;
    worker.current?.terminate();
    worker.current = null;
    setRunning(false);
  };

  const s = summary;
  const r = s ? s.rSimulated : 0;
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 lg:px-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl text-bone">{ft("title")}</h1>
        <p className="measure text-base text-bone-dim">{ft("intro")}</p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[340px_minmax(0,1fr)]">
        <form
          className="flex flex-col gap-5 self-start rounded-key bg-cold-surface p-5 shadow-[inset_0_1px_0_rgb(237_230_214/0.08),inset_0_-2px_6px_rgb(0_0_0/0.5),0_14px_28px_-10px_rgb(0_0_0/0.75)]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!running) run();
          }}
        >
          <Slider
            label={ft("seeds")}
            help={ft("seeds_help")}
            value={inputs.seeds}
            min={1}
            max={50}
            step={1}
            format={String}
            onChange={set("seeds")}
          />
          <Slider
            label={ft("open_rate")}
            help={ft("open_help")}
            value={inputs.open}
            min={0.05}
            max={1}
            step={0.05}
            format={pct}
            onChange={set("open")}
          />
          <Slider
            label={ft("pass_rate")}
            help={ft("pass_help")}
            value={inputs.pass}
            min={0}
            max={1}
            step={0.05}
            format={pct}
            onChange={set("pass")}
          />
          <fieldset className="flex flex-col gap-3 rounded-paper bg-cold-void/60 p-3 shadow-[inset_0_2px_4px_rgb(0_0_0/0.7)]">
            <legend className="float-left mb-1 w-full font-spine text-sm text-bone">
              {ft("dist_title")}
            </legend>
            <p className="clear-left text-sm text-bone-dim">{ft("dist_help")}</p>
            {(["w1", "w2", "w3"] as const).map((k, i) => {
              const total = inputs.w1 + inputs.w2 + inputs.w3 || 1;
              return (
                <Slider
                  key={k}
                  label={ft(i === 0 ? "dist_1" : i === 1 ? "dist_2" : "dist_3")}
                  value={inputs[k]}
                  min={0}
                  max={100}
                  step={5}
                  format={(v) => `${Math.round((v / total) * 100)}%`}
                  onChange={set(k)}
                />
              );
            })}
          </fieldset>
          <Slider
            label={ft("hours")}
            help={ft("hours_help")}
            value={inputs.hours}
            min={6}
            max={168}
            step={6}
            format={(v) => `${v} h`}
            onChange={set("hours")}
          />
          <div className="flex flex-wrap gap-2">
            <PrimaryButton type="submit" busy={running} block>
              {running ? ft("running") : ft("run")}
            </PrimaryButton>
            {running ? <GhostButton onClick={cancel}>{ft("cancel")}</GhostButton> : null}
          </div>
          <p className="text-sm text-bone-dim">{ft("assumptions")}</p>
        </form>

        <section aria-live="polite" aria-busy={running} className="flex min-w-0 flex-col gap-6">
          {running ? (
            <p className="font-osd text-base uppercase text-bone">{ft("running")}</p>
          ) : null}
          {mainThread && running ? (
            <p className="text-sm text-bone-dim">{ft("main_thread")}</p>
          ) : null}
          {error ? (
            <p role="alert" className="text-base text-lantern">
              {error}
            </p>
          ) : null}
          {s ? (
            <>
              <div
                className="receipt flex max-w-xl flex-col gap-3 px-5 py-4"
                data-testid="lab-summary"
              >
                <p className="text-xl font-semibold leading-snug text-ink">
                  {ft("summary", { seeds: s.params.seeds, n: s.cursed.p50, h: ranHours })}
                </p>
                <ul className="flex flex-col gap-1 border-t border-dashed border-ink/30 pt-3 text-sm text-ink-soft">
                  <li>{ft("range", { p10: s.cursed.p10, p90: s.cursed.p90 })}</li>
                  <li>{ft("reach_outs", { n: s.reachOuts.p50 })}</li>
                  <li>{ft("r_value", { r: r.toFixed(2), kind: r >= 1 ? "R ≥ 1" : "R < 1" })}</li>
                  <li>
                    {ft("extinct", { pct: Math.round(s.extinctByHorizon * 100), h: ranHours })}
                  </li>
                </ul>
              </div>
              <PercentileChart series={s.series} runs={s.params.runs} />
              <TypicalTree
                tree={s.typicalRun.tree}
                runKey={`${s.params.rngSeed}-${s.typicalRun.index}-${s.params.seeds}-${s.cursed.p50}-${ranHours}`}
              />
              {s.warnings.length > 0 ? (
                <details className="receipt max-w-xl px-5 py-3 text-sm text-ink-soft">
                  <summary className="min-h-11 cursor-pointer">{ft("notes")}</summary>
                  <ul className="mt-2 list-disc pl-5">
                    {s.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
