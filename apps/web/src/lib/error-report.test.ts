// Validates: FR-OPS-006, FR-PRIV-006
import { describe, expect, it, vi } from "vitest";
import { ClientErrorReport } from "@sd/contracts";

vi.mock("./api", () => ({ api: { post: vi.fn(async () => ({ ok: true })) }, newId: () => "00000000-0000-4000-8000-000000000001" }));
const { firstFrame, foldPage } = await import("./error-report");

describe("client error reports carry no personal data", () => {
  it("folds every dynamic route segment away", () => {
    expect(foldPage("/t/AbCdEfGhIjKlMnOpQrStUv")).toBe("/t/*");
    expect(foldPage("/u/riya_k")).toBe("/u/*");
    expect(foldPage("/arcade/rooms/0b6f7c4e-1a2b-4c3d-8e9f-001122334455")).toBe("/arcade/*");
    expect(foldPage("/spread")).toBe("/spread");
    expect(foldPage("/")).toBe("/");
    expect(foldPage("/Riya%20Sharma")).toBe("/");
  });

  it("keeps only the bundle file's base name and position from a stack", () => {
    const chrome = "TypeError: Cannot read properties of undefined (reading 'Riya')\n    at x (https://sevendays.app/_next/static/chunks/app/page-3f2a.js?dpl=abc:12:345)\n    at y (https://sevendays.app/_next/static/chunks/main.js:1:2)";
    expect(firstFrame(chrome)).toBe("page-3f2a.js:12:345");
    const firefox = "x@https://sevendays.app/_next/static/chunks/0123.js:7:89\n";
    expect(firstFrame(firefox)).toBe("0123.js:7:89");
    expect(firstFrame(undefined)).toBeNull();
    expect(firstFrame("no frames here")).toBeNull();
  });

  it("the contract refuses free text where a message could hide", () => {
    const ok = { kind: "error", errorClass: "TypeError", where: "page-3f2a.js:12:345", page: "/t/*", digest: null, clientRid: "00000000-0000-4000-8000-000000000001" };
    expect(ClientErrorReport.safeParse(ok).success).toBe(true);
    expect(ClientErrorReport.safeParse({ ...ok, errorClass: "Cannot read Riya" }).success).toBe(false);
    expect(ClientErrorReport.safeParse({ ...ok, page: "/t/AbCdEfGhIjKl" }).success).toBe(false);
    expect(ClientErrorReport.safeParse({ ...ok, where: "https://x.app/a.js:1:2" }).success).toBe(false);
    expect(ClientErrorReport.safeParse({ ...ok, message: "Riya" }).success).toBe(false);
  });
});
