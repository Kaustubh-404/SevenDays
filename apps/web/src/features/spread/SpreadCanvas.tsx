"use client";
// SpreadCanvas (§7.3, §17.4): the radial tree on one <canvas> with d3-zoom pan/zoom, keyboard pan/zoom, viewport
// culling, LOD, burn-in of live nodes (+ the spread tick, pitched by depth), lineage highlight, "your candle" pulse,
// tap-a-node and camera flights. Used by /spread and /demo. H7 (brief §5): the optional opening (zoomed in on the
// deepest real chain, its flames lit hand to hand, then a pull-back to the whole reel), the spark + burn of new nodes,
// a pre-rendered glow sprite per flame, 30 fps on the low tier and redraw-on-change only on low/calm.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { select } from "d3-selection";
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from "d3-zoom";
import { sound } from "@/lib/sound";
import { currentTier } from "@/lib/tier";
import { H7_OPEN, PULLBACK_AT_MS, PULLBACK_MS } from "@/lib/fx/timelines/h7";
import { deepestChain, type SNode } from "./model";
import { layoutSpread, type SpreadLayout } from "./layout";
import { bornMs, buildScene, drawSpread, hitTest, type Scene, type View } from "./render";
import { idleAnimates, minFrameMs } from "./fps";

export type CameraTarget = "main" | "demo" | "all";

export type SpreadCanvasHandle = {
  /** Fly to a node (600 ms by default; instant in calm mode). */
  flyTo(key: string, opts?: { k?: number; ms?: number }): boolean;
  fit(target: CameraTarget, ms?: number): void;
  zoomBy(factor: number): void;
  /** Rewind replay time (unix seconds); null = live. Cheap: no React render. */
  setReplayTime(at: number | null): void;
  /** Animate these keys in (tracking band + tick). */
  born(keys: readonly string[]): void;
  /** Screen position of a node relative to the canvas (for overlays), or null. */
  screenOf(key: string): { x: number; y: number } | null;
};

type Props = {
  nodes: readonly SNode[];
  version: number;
  highlight: ReadonlySet<string> | null;
  pulseKey: string | null;
  selectedKey: string | null;
  onSelect?: (key: string | null) => void;
  initialCamera: CameraTarget;
  ariaLabel: string;
  /** The demo reel's canvas label (CP-SPREAD-demo). */
  demoLabel: string;
  calm: boolean;
  onUnsupported?: () => void;
  /** Called once the first frame is drawn with a layout. */
  onReady?: (layout: SpreadLayout) => void;
  className?: string;
  /** Play the H7 opening on the first frame (default off). Calm: the whole reel at once, chain lit. */
  intro?: boolean | undefined;
  /** The H7 opening's progress: the chain's hands, then "pullback", then "done". */
  onIntro?:
    | ((e: { phase: "hands" | "pullback" | "done"; hands: number; tipKey: string | null }) => void)
    | undefined;
  /** Draw the demo reel's label on the canvas (default true). */
  drawDemoLabel?: boolean | undefined;
  /** Every drawn frame: the camera, so DOM overlays (the Reel, labels) can follow it without a React render. */
  onFrame?:
    | ((
        view: { k: number; x: number; y: number; w: number; h: number },
        layout: SpreadLayout,
      ) => void)
    | undefined;
};

const ease = (e: number) => (e < 0.5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2);

export const SpreadCanvas = forwardRef<SpreadCanvasHandle, Props>(function SpreadCanvas(
  {
    nodes,
    version,
    highlight,
    pulseKey,
    selectedKey,
    onSelect,
    initialCamera,
    ariaLabel,
    demoLabel,
    calm,
    onUnsupported,
    onReady,
    className,
    intro = false,
    onIntro,
    drawDemoLabel = true,
    onFrame,
  },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const zoomRef = useRef<ZoomBehavior<HTMLCanvasElement, unknown> | null>(null);
  const tRef = useRef<ZoomTransform>(zoomIdentity);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const dirty = useRef(true);
  const atRef = useRef<number | null>(null);
  const bornRef = useRef(new Map<string, number>());
  const flightRef = useRef<{
    from: { cx: number; cy: number; k: number };
    to: { cx: number; cy: number; k: number };
    start: number;
    ms: number;
  } | null>(null);
  const cameraSet = useRef(false);
  const calmRef = useRef(calm);
  const labelRef = useRef(demoLabel);
  const readyRef = useRef(onReady);
  const selectRef = useRef(onSelect);
  const introCb = useRef(onIntro);
  const frameCb = useRef(onFrame);
  const demoLabelOn = useRef(drawDemoLabel);
  const introOn = useRef(intro);
  const introRef = useRef<{ start: number; chain: number[]; pulled: boolean } | null>(null);
  useEffect(() => {
    calmRef.current = calm;
    labelRef.current = demoLabel;
    readyRef.current = onReady;
    selectRef.current = onSelect;
    introCb.current = onIntro;
    frameCb.current = onFrame;
    demoLabelOn.current = drawDemoLabel;
    dirty.current = true;
  });

  // Layout + scene, recomputed when the store changes.
  const scene: Scene = useMemo(() => {
    void version;
    const layout = layoutSpread(nodes);
    return buildScene(layout, new Map(nodes.map((n) => [n.key, n])));
  }, [nodes, version]);
  const sceneRef = useRef(scene);
  useEffect(() => {
    sceneRef.current = scene;
    dirty.current = true;
  }, [scene]);

  const hlRef = useRef<Uint8Array | null>(null);
  const pulseRef = useRef(-1);
  const selRef = useRef(-1);
  useEffect(() => {
    if (!highlight || highlight.size === 0) hlRef.current = null;
    else {
      const arr = new Uint8Array(scene.layout.keys.length);
      for (const k of highlight) {
        const i = scene.layout.index.get(k);
        if (i !== undefined) arr[i] = 1;
      }
      hlRef.current = arr;
    }
    pulseRef.current = pulseKey ? (scene.layout.index.get(pulseKey) ?? -1) : -1;
    selRef.current = selectedKey ? (scene.layout.index.get(selectedKey) ?? -1) : -1;
    dirty.current = true;
  }, [highlight, pulseKey, selectedKey, scene]);

  const applyTransform = useCallback((cx: number, cy: number, k: number) => {
    const canvas = canvasRef.current;
    const z = zoomRef.current;
    if (!canvas || !z) return;
    const { w, h } = sizeRef.current;
    z.transform(select(canvas), zoomIdentity.translate(w / 2 - cx * k, h / 2 - cy * k).scale(k));
  }, []);

  const cameraFor = useCallback((target: CameraTarget): { cx: number; cy: number; k: number } => {
    const L = sceneRef.current.layout;
    const { w, h } = sizeRef.current;
    const span = Math.max(1, Math.min(w, h));
    const fitDisc = (cx: number, cy: number, r: number, max: number) => ({
      cx,
      cy,
      k: Math.max(0.04, Math.min(max, span / (2 * r * 1.08))),
    });
    if (target === "demo" && L.demo) return fitDisc(L.demo.cx, L.demo.cy, L.demo.r, 3);
    if (target === "main" && L.main.count > 0) return fitDisc(0, 0, L.main.r, 2.5);
    if (target === "main" && L.demo) return fitDisc(L.demo.cx, L.demo.cy, L.demo.r, 3);
    // all: the main disc and the demo reel together
    const discs = [L.main, ...(L.demo ? [L.demo] : [])];
    const minX = Math.min(...discs.map((d) => d.cx - d.r));
    const maxX = Math.max(...discs.map((d) => d.cx + d.r));
    const minY = Math.min(...discs.map((d) => d.cy - d.r));
    const maxY = Math.max(...discs.map((d) => d.cy + d.r));
    const k = Math.max(
      0.04,
      Math.min(2.5, Math.min(w / ((maxX - minX) * 1.08), h / ((maxY - minY) * 1.08))),
    );
    return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, k };
  }, []);

  const startFlight = useCallback(
    (to: { cx: number; cy: number; k: number }, ms: number) => {
      const t = tRef.current;
      const { w, h } = sizeRef.current;
      const from = { cx: (w / 2 - t.x) / t.k, cy: (h / 2 - t.y) / t.k, k: t.k };
      if (calmRef.current || ms <= 0) {
        flightRef.current = null;
        applyTransform(to.cx, to.cy, to.k);
        return;
      }
      flightRef.current = { from, to, start: performance.now(), ms };
      dirty.current = true;
    },
    [applyTransform],
  );

  /** The camera that frames a set of placed nodes (the H7 opening's chain). */
  const cameraForChain = useCallback(
    (chain: readonly number[]): { cx: number; cy: number; k: number } => {
      const L = sceneRef.current.layout;
      const { w, h } = sizeRef.current;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const i of chain) {
        minX = Math.min(minX, L.x[i]!);
        maxX = Math.max(maxX, L.x[i]!);
        minY = Math.min(minY, L.y[i]!);
        maxY = Math.max(maxY, L.y[i]!);
      }
      const pad = 48;
      const k = Math.max(
        0.04,
        Math.min(3, Math.min(w / (maxX - minX + 2 * pad), h / (maxY - minY + 2 * pad))),
      );
      return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, k };
    },
    [],
  );

  useImperativeHandle(
    ref,
    () => ({
      flyTo(key, o = {}) {
        const L = sceneRef.current.layout;
        const i = L.index.get(key);
        if (i === undefined) return false;
        startFlight({ cx: L.x[i]!, cy: L.y[i]!, k: o.k ?? 2 }, o.ms ?? 600);
        return true;
      },
      fit(target, ms = 600) {
        startFlight(cameraFor(target), ms);
      },
      zoomBy(f) {
        const t = tRef.current;
        const { w, h } = sizeRef.current;
        const k = Math.max(0.04, Math.min(8, t.k * f));
        applyTransform((w / 2 - t.x) / t.k, (h / 2 - t.y) / t.k, k);
      },
      setReplayTime(at) {
        atRef.current = at;
        dirty.current = true;
      },
      born(keys) {
        const now = performance.now();
        const byKey = new Map(nodes.map((n) => [n.key, n]));
        let deepest = -1;
        for (const k of keys) {
          bornRef.current.set(k, now);
          const n = byKey.get(k);
          if (n && n.demo === 0 && n.d > deepest) deepest = n.d;
        }
        if (deepest >= 0) sound.play("spreadTick", { depth: deepest });
        dirty.current = true;
      },
      screenOf(key) {
        const L = sceneRef.current.layout;
        const i = L.index.get(key);
        if (i === undefined) return null;
        const t = tRef.current;
        return { x: t.x + L.x[i]! * t.k, y: t.y + L.y[i]! * t.k };
      },
    }),
    [nodes, startFlight, cameraFor, applyTransform],
  );

  // Canvas setup: context, d3-zoom, resize observer, render loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      onUnsupported?.();
      return;
    }
    ctxRef.current = ctx;
    const z = d3zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.04, 8])
      .on("zoom", (e: { transform: ZoomTransform; sourceEvent: unknown }) => {
        tRef.current = e.transform;
        if (e.sourceEvent) {
          flightRef.current = null; // the user took the camera
          if (introRef.current) introRef.current.pulled = true; // and the opening won't pull it back
        }
        dirty.current = true;
      });
    zoomRef.current = z;
    const sel = select(canvas);
    sel.call(z);

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const prev = sizeRef.current;
      const t = tRef.current;
      const centre =
        prev.w > 0 ? { cx: (prev.w / 2 - t.x) / t.k, cy: (prev.h / 2 - t.y) / t.k } : null;
      sizeRef.current = { w: r.width, h: r.height, dpr };
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      if (centre && cameraSet.current) applyTransform(centre.cx, centre.cy, t.k);
      dirty.current = true;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let raf = 0;
    let lastDraw = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const sc = sceneRef.current;
      const { w, h, dpr } = sizeRef.current;
      if (w === 0 || h === 0) return;
      const tier = currentTier();
      const calmNow = calmRef.current;
      // UI-H7-06: at most 30 fps on the low tier.
      if (now - lastDraw < minFrameMs(tier)) return;
      if (!cameraSet.current && sc.layout.keys.length > 0) {
        cameraSet.current = true;
        const keys = introOn.current ? deepestChain(sc.node) : [];
        const chain = keys
          .map((k) => sc.layout.index.get(k))
          .filter((i): i is number => i !== undefined);
        if (chain.length > 1 && !calmNow) {
          // H7: open zoomed in on the deepest real chain; it lights hand to hand, then the view pulls back.
          const c = cameraForChain(chain);
          applyTransform(c.cx, c.cy, c.k);
          introRef.current = { start: now, chain, pulled: false };
          introCb.current?.({
            phase: "hands",
            hands: chain.length,
            tipKey: keys[keys.length - 1] ?? null,
          });
        } else {
          const c = cameraFor(initialCamera);
          applyTransform(c.cx, c.cy, c.k);
          if (chain.length > 0) {
            introRef.current = { start: now - H7_OPEN.full.total, chain, pulled: true };
            introCb.current?.({
              phase: "done",
              hands: chain.length,
              tipKey: keys[keys.length - 1] ?? null,
            });
          }
        }
        readyRef.current?.(sc.layout);
      }
      const ir = introRef.current;
      if (ir) {
        const el = now - ir.start;
        if (!ir.pulled && el >= PULLBACK_AT_MS) {
          ir.pulled = true;
          startFlight(cameraFor(initialCamera), PULLBACK_MS);
          introCb.current?.({
            phase: "pullback",
            hands: ir.chain.length,
            tipKey: sc.layout.keys[ir.chain[ir.chain.length - 1]!] ?? null,
          });
        }
        if (el >= H7_OPEN.full.total) {
          introRef.current = null;
          introCb.current?.({
            phase: "done",
            hands: ir.chain.length,
            tipKey: sc.layout.keys[ir.chain[ir.chain.length - 1]!] ?? null,
          });
        }
        dirty.current = true;
      }
      const f = flightRef.current;
      if (f) {
        const e = Math.min(1, (now - f.start) / f.ms);
        const q = ease(e);
        const k = Math.exp(Math.log(f.from.k) + (Math.log(f.to.k) - Math.log(f.from.k)) * q);
        applyTransform(
          f.from.cx + (f.to.cx - f.from.cx) * q,
          f.from.cy + (f.to.cy - f.from.cy) * q,
          k,
        );
        if (e >= 1) flightRef.current = null;
      }
      // Burn-in bookkeeping: key → placed index; drop finished animations.
      const born = new Map<number, number>();
      const bornFor = bornMs(calmNow);
      for (const [key, start] of bornRef.current) {
        if (now - start > bornFor) {
          bornRef.current.delete(key);
          continue;
        }
        const i = sc.layout.index.get(key);
        if (i !== undefined) born.set(i, start);
      }
      // Low tier and Calm redraw on change only: no idle flicker or breathing.
      const idle = !calmNow && idleAnimates(tier);
      const animating =
        f !== null || born.size > 0 || (idle && (pulseRef.current >= 0 || sc.hasPending));
      if (!dirty.current && !animating) return;
      // Idle flicker/pulse only needs ~20 fps.
      if (!dirty.current && f === null && born.size === 0 && now - lastDraw < 50) return;
      dirty.current = false;
      lastDraw = now;
      const t = tRef.current;
      const view: View = { k: t.k, tx: t.x, ty: t.y, w, h, dpr };
      drawSpread(ctx, sc, view, {
        nowMs: now,
        calm: calmNow,
        at: atRef.current,
        highlight: hlRef.current,
        selected: selRef.current,
        pulse: pulseRef.current,
        born,
        demoLabel: labelRef.current,
        drawDemoLabel: demoLabelOn.current,
        steady: !idle,
        intro: introRef.current,
      });
      frameCb.current?.({ k: t.k, x: t.x, y: t.y, w, h }, sc.layout);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      sel.on(".zoom", null);
    };
    // The canvas is set up once; everything else flows through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const t = tRef.current;
    const { w, h, dpr } = sizeRef.current;
    const i = hitTest(
      sceneRef.current,
      { k: t.k, tx: t.x, ty: t.y, w, h, dpr },
      e.clientX - r.left,
      e.clientY - r.top,
      atRef.current,
    );
    selectRef.current?.(i >= 0 ? (sceneRef.current.layout.keys[i] ?? null) : null);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const t = tRef.current;
    const { w, h } = sizeRef.current;
    const cx = (w / 2 - t.x) / t.k;
    const cy = (h / 2 - t.y) / t.k;
    const step = 60 / t.k;
    let handled = true;
    switch (e.key) {
      case "ArrowLeft":
        applyTransform(cx - step, cy, t.k);
        break;
      case "ArrowRight":
        applyTransform(cx + step, cy, t.k);
        break;
      case "ArrowUp":
        applyTransform(cx, cy - step, t.k);
        break;
      case "ArrowDown":
        applyTransform(cx, cy + step, t.k);
        break;
      case "+":
      case "=":
        applyTransform(cx, cy, Math.min(8, t.k * 1.25));
        break;
      case "-":
      case "_":
        applyTransform(cx, cy, Math.max(0.04, t.k / 1.25));
        break;
      case "0": {
        const c = cameraFor("all");
        applyTransform(c.cx, c.cy, c.k);
        break;
      }
      case "Escape":
        selectRef.current?.(null);
        break;
      default:
        handled = false;
    }
    if (handled) {
      flightRef.current = null;
      e.preventDefault();
    }
  };

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={ariaLabel}
      tabIndex={0}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={`block h-full w-full touch-none select-none outline-offset-[-2px] ${className ?? ""}`}
    />
  );
});
