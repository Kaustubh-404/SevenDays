// The CRT pass over the playing tape, as one raw WebGL2 program (docs/design/ui-brief.md §4 tiers, §9; spec decision
// #67; playbook §3.3). Replaces the Pixi + pixi-filters pass: ~4 KB, one triangle, no buffers, half resolution,
// 24 fps, paused when the tab is hidden. High tier only, never under Calm or reduced motion (CrtPass gates it), never
// required: the baked video keeps playing underneath and tearing this down is always safe.
//
// Flash safety: the shader's static (`noise`) and tracking (`track`) are uniforms that callers ramp, never step; the
// grain is mean-preserving, so the picture's average luminance does not jump frame to frame.

const VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex;
uniform vec2  uRes;
uniform float uTime;
uniform float uCurve;
uniform float uChroma;
uniform float uNoise;
uniform float uTrack;
uniform float uWobble;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 barrel(vec2 uv, float k){ vec2 c = uv * 2.0 - 1.0; c *= 1.0 + k * dot(c, c); return c * 0.5 + 0.5; }
void main() {
  vec2 uv = barrel(vUv, uCurve);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float line = floor(uv.y * uRes.y);
  uv.x += uWobble * (sin(uv.y * 6.0 + uTime * 1.3) * 0.0015 + (hash(vec2(line, floor(uTime * 24.0))) - 0.5) * 0.0008);
  float bandY = fract(-uTime * 0.07);
  float band = smoothstep(0.06, 0.0, abs(uv.y - bandY)) * uTrack;
  uv.x += band * (hash(vec2(line, uTime)) - 0.5) * 0.03;
  vec2 px = vec2(uChroma / uRes.x, 0.0);
  vec3 col = vec3(texture(uTex, uv + px).r, texture(uTex, uv).g, texture(uTex, uv - px).b);
  col *= 0.9 + 0.1 * sin(uv.y * uRes.y * 3.14159);
  float n = hash(uv * uRes + fract(uTime) * 100.0) - 0.5;
  col += n * (0.08 + band * 0.6);
  col = mix(col, vec3(hash(uv * uRes + uTime)), uNoise * 0.85);
  vec2 d = vUv - 0.5; col *= 1.0 - dot(d, d) * 0.9;
  o = vec4(col, 1.0);
}`;

export type CrtUniforms = { curve: number; chroma: number; noise: number; track: number; wobble: number };
export type CrtGlOptions = { fps: number; scale: number; maxDpr: number };
export const CRT_GL_DEFAULTS: CrtGlOptions = { fps: 24, scale: 0.5, maxDpr: 1.5 };
export const CRT_GL_UNIFORMS: CrtUniforms = { curve: 0.06, chroma: 1.5, noise: 0, track: 0.3, wobble: 0.6 };

/** Drawing-buffer size for a CSS size (pure): half resolution, DPR capped. */
export function bufferSize(cssW: number, cssH: number, dpr: number, o: CrtGlOptions = CRT_GL_DEFAULTS): [number, number] {
  const s = Math.min(Number.isFinite(dpr) && dpr > 0 ? dpr : 1, o.maxDpr) * o.scale;
  return [Math.max(1, Math.round(cssW * s)), Math.max(1, Math.round(cssH * s))];
}

export interface CrtGlPass {
  uniforms: CrtUniforms;
  /** Resolves after the first frame with video in it is drawn. */
  firstFrame: Promise<void>;
  destroy(): void;
}

type VfcVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
  cancelVideoFrameCallback?: (id: number) => void;
};

/** Create the pass on `canvas`, drawing `video`. Returns null when WebGL2 is missing or slow (major caveat). */
export function createCrtPass(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  opts: CrtGlOptions = CRT_GL_DEFAULTS,
  onLost?: () => void,
): CrtGlPass | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "low-power",
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
  gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const U = { res: u("uRes"), time: u("uTime"), curve: u("uCurve"), chroma: u("uChroma"), noise: u("uNoise"), track: u("uTrack"), wobble: u("uWobble") };

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const resize = () => {
    const [w, h] = bufferSize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio, opts);
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const v = video as VfcVideo;
  const hasVfc = typeof v.requestVideoFrameCallback === "function";
  let dirty = true;
  let vfc = 0;
  const onFrame = () => {
    dirty = true;
    vfc = v.requestVideoFrameCallback!(onFrame);
  };
  if (hasVfc) vfc = v.requestVideoFrameCallback!(onFrame);

  let drawn: () => void = () => {};
  const firstFrame = new Promise<void>((res) => (drawn = res));
  const uni: CrtUniforms = { ...CRT_GL_UNIFORMS };
  let raf = 0;
  let last = 0;
  let running = false;
  let hadVideo = false;
  const frameMs = 1000 / opts.fps;
  const loop = (t: number) => {
    raf = requestAnimationFrame(loop);
    if (t - last < frameMs - 2) return;
    last = t;
    if (dirty && video.readyState >= 2) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
      dirty = !hasVfc;
      hadVideo = true;
    }
    if (!hadVideo) return;
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform1f(U.time, t / 1000);
    gl.uniform1f(U.curve, uni.curve);
    gl.uniform1f(U.chroma, uni.chroma);
    gl.uniform1f(U.noise, uni.noise);
    gl.uniform1f(U.track, uni.track);
    gl.uniform1f(U.wobble, uni.wobble);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawn();
  };
  const start = () => {
    if (!running) {
      running = true;
      raf = requestAnimationFrame(loop);
    }
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);
  const onLostCtx = (e: Event) => {
    e.preventDefault();
    stop();
    onLost?.();
  };
  canvas.addEventListener("webglcontextlost", onLostCtx, { once: true });
  start();

  return {
    uniforms: uni,
    firstFrame,
    destroy() {
      stop();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLostCtx);
      if (vfc && typeof v.cancelVideoFrameCallback === "function") v.cancelVideoFrameCallback(vfc);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

/** Mount the pass in `host` (a canvas covering the video). Resolves once it has drawn; rejects on abort or failure. */
export async function mountCrtGl({
  host,
  video,
  signal,
  onFail,
}: {
  host: HTMLElement;
  video: HTMLVideoElement;
  signal: AbortSignal;
  onFail: () => void;
}): Promise<{ destroy(): void }> {
  if (signal.aborted) throw new Error("aborted");
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  host.appendChild(canvas);
  const cleanup = () => canvas.remove();
  let pass: CrtGlPass | null = null;
  try {
    pass = createCrtPass(canvas, video, CRT_GL_DEFAULTS, onFail);
  } catch (e) {
    cleanup();
    throw e;
  }
  if (!pass) {
    cleanup();
    throw new Error("webgl2 unavailable");
  }
  const p = pass;
  const handle = {
    destroy() {
      p.destroy();
      cleanup();
    },
  };
  await new Promise<void>((res, rej) => {
    const abort = () => {
      handle.destroy();
      rej(new Error("aborted"));
    };
    signal.addEventListener("abort", abort, { once: true });
    void p.firstFrame.then(() => {
      signal.removeEventListener("abort", abort);
      res();
    });
  });
  return handle;
}
