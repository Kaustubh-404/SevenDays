// Validates: FR-TAPE-012 | UIP-03
import { describe, expect, it } from "vitest";
import { bufferSize, CRT_GL_DEFAULTS } from "./crt-gl";

describe("crt-gl drawing buffer", () => {
  it("draws at half resolution with the DPR capped at 1.5", () => {
    expect(bufferSize(400, 500, 1)).toEqual([200, 250]);
    expect(bufferSize(400, 500, 3)).toEqual([300, 375]);
    expect(bufferSize(0, 0, 2)).toEqual([1, 1]);
    expect(bufferSize(400, 500, Number.NaN)).toEqual([200, 250]);
    expect(CRT_GL_DEFAULTS).toEqual({ fps: 24, scale: 0.5, maxDpr: 1.5 });
  });
});
