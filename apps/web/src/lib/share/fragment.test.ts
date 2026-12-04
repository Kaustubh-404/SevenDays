// Validates: FR-LINK-007
// `#f=<urlencoded display name>` (§13.9, §15.4 layer 5): appended to a pass link only when the sender typed a display
// name on this device, URL-encoded, capped at 30 characters, and read back on the device only. The browser half
// (the shared link, the landing overlay and "never sent to the server") is e2e/tape.spec.ts.
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFragment, withNameFragment } from "./index";

const LINK = "https://seven-days.example/t/AbCdEfGhIjKlMnOpQrStUv";

describe("FR-LINK-007 withNameFragment", () => {
  it("adds nothing when no display name was set", () => {
    for (const none of [undefined, null, "", "   ", "\n\t"])
      expect(withNameFragment(LINK, none)).toBe(LINK);
  });

  it("appends #f= with the trimmed, URL-encoded name", () => {
    expect(withNameFragment(LINK, "Aman")).toBe(`${LINK}#f=Aman`);
    expect(withNameFragment(LINK, "  Riya Sen ")).toBe(`${LINK}#f=Riya%20Sen`);
    expect(withNameFragment(LINK, "Zoë & Co #1")).toBe(
      `${LINK}#f=${encodeURIComponent("Zoë & Co #1")}`,
    );
    expect(withNameFragment(LINK, "राहुल")).toBe(`${LINK}#f=${encodeURIComponent("राहुल")}`);
    // The value can't break out of the fragment into a query or a second key.
    const odd = withNameFragment(LINK, "a&k=evil?x=1");
    expect(new URL(odd).search).toBe("");
    expect(new URLSearchParams(new URL(odd).hash.slice(1)).get("k")).toBeNull();
  });

  it("caps the name at 30 characters and keeps the link itself untouched", () => {
    const long = "Q".repeat(45);
    const out = withNameFragment(LINK, long);
    expect(out).toBe(`${LINK}#f=${"Q".repeat(30)}`);
    expect(out.split("#")[0]).toBe(LINK);
  });
});

describe("FR-LINK-007 readFragment (device only)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("decodes the name the sender put in the link", () => {
    vi.stubGlobal("window", {
      location: { hash: new URL(withNameFragment(LINK, "Riya Sen")).hash },
    });
    expect(readFragment("f")).toBe("Riya Sen");
  });

  it("is null without a fragment, and on the server", () => {
    vi.stubGlobal("window", { location: { hash: "" } });
    expect(readFragment("f")).toBeNull();
    vi.unstubAllGlobals();
    expect(typeof window).toBe("undefined");
    expect(readFragment("f")).toBeNull();
  });
});
