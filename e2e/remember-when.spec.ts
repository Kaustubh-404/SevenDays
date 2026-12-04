// Validates: FR-G-RW-001, FR-G-RW-002, FR-G-RW-003, FR-G-RW-004, FR-ENGINE-007 | Property: P-GAME-rw-a, P-GAME-rw-b, P-GAME-rw-c
// Remember When between two bonds, end to end: the room link carries the key (#k=), both seats see the same three
// prompts every round, answers are sealed and revealed side by side, marks combine symmetrically (Same + Same → in
// sync, any Never happened → a Memory Fight card), three rounds, then "Go deeper?" Yes + Yes opens the Tender round
// (tender-deck prompts only), and the finished room holds nothing but ciphertext.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { T } from "./flows";
import {
  ROOT,
  admin,
  bondPlayers,
  expect,
  hauntPlayer,
  newContext,
  pageErrors,
  pathOf,
  test,
} from "./fixtures";

type Mark = "same" | "close" | "never";
type Triple = [string, string, string];

const MARK_LABEL: Record<Mark, string> = {
  same: "Same ✓",
  close: "Close ~",
  never: "Never happened ✗",
};

/** English prompt texts of the Remember When deck, by tier (packages/games/src/decks/rw.json). */
const deck = JSON.parse(readFileSync(join(ROOT, "packages/games/src/decks/rw.json"), "utf8")) as {
  id: string;
  group: string;
  text: { en: string };
}[];
const TENDER = new Set(deck.filter((it) => it.id.startsWith("rw.tender.")).map((it) => it.text.en));
const NOT_TENDER = new Set(
  deck.filter((it) => !it.id.startsWith("rw.tender.")).map((it) => it.text.en),
);

/** Start a game from the Arcade tile with the first bond in the picker. */
async function startWithBond(page: Page, kind: string): Promise<void> {
  await page.goto("/arcade");
  await page
    .getByTestId(`tile-${kind}`)
    .getByRole("button", { name: "Play with a bond" })
    .click({ timeout: T.long });
  await page.getByTestId("bond-picker").getByRole("button").first().click();
}

/** The three prompt texts on the answer screen (each textarea's label). */
async function promptsOn(page: Page): Promise<Triple> {
  await page.getByTestId("rw-answer-0").waitFor({ timeout: 30_000 });
  const out: string[] = [];
  for (let i = 0; i < 3; i++) {
    out.push(
      await page
        .getByTestId(`rw-answer-${i}`)
        .evaluate((el) => ((el as HTMLTextAreaElement).labels?.[0]?.textContent ?? "").trim()),
    );
  }
  return out as Triple;
}

async function answer(page: Page, answers: Triple): Promise<void> {
  for (let i = 0; i < 3; i++) await page.getByTestId(`rw-answer-${i}`).fill(answers[i]!);
  await page.getByTestId("rw-seal").click();
}

/** Reveal: both answers side by side; then mark each pair and seal. */
async function mark(page: Page, mine: Triple, theirs: Triple, marks: [Mark, Mark, Mark]) {
  await page.getByTestId("rw-mine-0").waitFor({ timeout: 30_000 });
  for (let i = 0; i < 3; i++) {
    await expect(page.getByTestId(`rw-mine-${i}`)).toHaveText(mine[i]!);
    await expect(page.getByTestId(`rw-theirs-${i}`)).toHaveText(theirs[i]!);
  }
  const groups = page.locator("fieldset");
  for (let i = 0; i < 3; i++)
    await groups.nth(i).locator("label", { hasText: MARK_LABEL[marks[i]!] }).click();
  await page.getByTestId("rw-seal-marks").click();
}

test.describe("Remember When", () => {
  test("two bonds: #k= link, identical prompts, reveal, marks, Memory Fight, Go deeper? Yes + Yes → Tender round, ciphertext only", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const a = await hauntPlayer("rwa", { displayName: "Rememberone" });
    const b = await hauntPlayer("rwb", { displayName: "Remembertwo" });
    await bondPlayers(a, b);
    const pa = await (await newContext(browser, { player: a })).newPage();
    const pb = await (await newContext(browser, { player: b })).newPage();
    const errors = [...pageErrors(pa), ...pageErrors(pb)];

    await startWithBond(pa, "remember_when");
    const linkEl = pa.getByTestId("room-link");
    await linkEl.waitFor({ timeout: T.long });
    const url = ((await linkEl.textContent()) ?? "").trim();
    // A catch-up game: the key travels only in the link fragment (FR-ENGINE-007).
    expect(url).toMatch(/\/g\/[A-Za-z0-9_-]{22}#k=[A-Za-z0-9_-]{43}$/);
    await pa.getByTestId("open-room").click();
    await pa.waitForURL(/\/arcade\?room=/, { timeout: T.long });
    const roomId = new URL(pa.url()).searchParams.get("room")!;

    await pb.goto(pathOf(url));
    await pb.getByTestId("join-room").click({ timeout: T.long });

    // Distinctive fictional words, so any plaintext stored on the server would be found below.
    const A: Triple[] = [
      [
        "the zorvane bakery by the bridge",
        "a borrowed quillet bicycle",
        "singing off key at the fair",
      ],
      ["the brambleton bus that never came", "a kite called Mistrelle", "cold tea on the terrace"],
      [
        "the great pillowfort collapse",
        "a parrot that said dravish",
        "losing the shoe in the river",
      ],
      ["you shared your umbrella with me", "the tolvane picnic in the rain", "your terrible jokes"],
    ];
    const B: Triple[] = [
      [
        "the zorvane bakery near the bridge",
        "your cousin's quillet scooter",
        "the yarnwick dance contest",
      ],
      ["the brambleton bus in the storm", "a kite called Mistrelle", "cold tea on the terrace"],
      [
        "the great pillowfort collapse",
        "a parrot that said krennick",
        "losing the shoe in the river",
      ],
      ["you shared your umbrella with me", "the tolvane picnic in the rain", "your terrible jokes"],
    ];
    // Round 1 mixes every result; round 2 is fully in sync; round 3 has one close pair; round 4 (Tender) in sync.
    const MA: [Mark, Mark, Mark][] = [
      ["same", "same", "close"],
      ["same", "same", "same"],
      ["same", "close", "same"],
      ["same", "same", "same"],
    ];
    const MB: [Mark, Mark, Mark][] = [
      ["same", "close", "never"],
      ["same", "same", "same"],
      ["same", "same", "same"],
      ["same", "same", "same"],
    ];
    const LINES = [
      "1/3 — the tape has some static",
      "3/3 — your memories are in sync",
      "2/3 — mostly in sync. Mostly.",
      "3/3 — your memories are in sync",
    ];

    for (let r = 0; r < 4; r++) {
      if (r === 3) {
        // Tender round 4: only after both sealed "Go deeper? Yes" (FR-G-RW-003).
        for (const p of [pa, pb])
          await expect(p.getByText("Tender round", { exact: true })).toBeVisible({ timeout: 30_000 });
      }
      // P-GAME-rw-a at the UI: both seats see the same three prompts.
      const promptsA = await promptsOn(pa);
      const promptsB = await promptsOn(pb);
      expect(promptsB, `round ${r + 1} prompts`).toEqual(promptsA);
      expect(new Set(promptsA).size).toBe(3);
      for (const p of promptsA) {
        // P-GAME-rw-b at the UI: Tender prompts appear in round 4 only.
        if (r === 3) expect(TENDER.has(p), p).toBe(true);
        else expect(NOT_TENDER.has(p), p).toBe(true);
      }

      await answer(pa, A[r]!);
      await expect(
        pa.getByText(`Waiting for @${b.handle} to seal theirs…`, { exact: true }),
      ).toBeVisible({
        timeout: 30_000,
      });
      // P-GAME-rw-c: no reveal (and so no marking) until both answers are sealed.
      await expect(pa.getByTestId("rw-theirs-0")).toHaveCount(0);
      await answer(pb, B[r]!);

      await mark(pa, A[r]!, B[r]!, MA[r]!);
      await mark(pb, B[r]!, A[r]!, MB[r]!);

      // The combined result, identical on both sides (symmetric rule).
      const result = (p: Page) => p.getByRole("region", { name: `Round ${r + 1} · ${LINES[r]}` });
      for (const p of [pa, pb]) await expect(result(p)).toBeVisible({ timeout: 30_000 });

      if (r === 0) {
        // Pair 3 was marked Never happened by B → a Memory Fight card on both sides (FR-G-RW-004).
        for (const [p, mine, theirs] of [
          [pa, A[0]![2], B[0]![2]],
          [pb, B[0]![2], A[0]![2]],
        ] as const) {
          const card = result(p).locator("figure").filter({ hasText: "Memory Fight" });
          await expect(card).toHaveCount(1);
          await expect(card.locator("figcaption")).toHaveText(promptsA[2]);
          await expect(card).toContainText(`You say ${theirs}. I say ${mine}. Settle this.`);
          // the result labels lost their emoji (brief §8.9)
          await expect(result(p).getByText("in sync", { exact: true })).toHaveCount(1);
          await expect(result(p).getByText("close enough ~")).toHaveCount(1);
        }
      } else {
        for (const p of [pa, pb])
          await expect(
            result(p).locator("figure").filter({ hasText: "Memory Fight" }),
          ).toHaveCount(0);
      }

      if (r < 2) {
        for (const p of [pa, pb]) await p.getByRole("button", { name: "Next round" }).click();
      } else if (r === 2) {
        // After round 3: the running total, then "Go deeper?" — both say Yes.
        for (const p of [pa, pb]) {
          await expect(p.getByText("6 of 9 memories in sync")).toBeVisible({ timeout: 30_000 });
          await expect(p.getByRole("heading", { name: "Go deeper?" })).toBeVisible();
        }
        await pa.getByRole("button", { name: /^Yes/ }).click();
        await expect(
          pa.getByText(`Waiting for @${b.handle} to seal theirs…`, { exact: true }),
        ).toBeVisible({
          timeout: 30_000,
        });
        await pb.getByRole("button", { name: /^Yes/ }).click();
        // Yes + Yes: round 4 starts; the round-3 result stays up until "Next round".
        for (const p of [pa, pb])
          await p.getByRole("button", { name: "Next round" }).click({ timeout: 30_000 });
      }
    }

    // The end: everything the tape remembers, 9 of 12 in sync, on both sides.
    for (const p of [pa, pb]) {
      await expect(p.getByRole("heading", { name: "What the tape remembers" })).toBeVisible({
        timeout: 30_000,
      });
      await expect(p.getByText("9 of 12 memories in sync")).toBeVisible();
      // Every round is listed; only round 1 had a Memory Fight.
      for (const [i, line] of LINES.entries())
        await expect(p.getByRole("region", { name: `Round ${i + 1} · ${line}` })).toBeVisible();
      await expect(p.locator("figure").filter({ hasText: "Memory Fight" })).toHaveCount(1);
    }

    // In the DB: an end-to-end encrypted room, finished, with no plaintext answers anywhere.
    const db = admin();
    await expect
      .poll(
        async () =>
          (await db.from("rooms").select("status").eq("id", roomId).single()).data?.status,
        {
          timeout: 30_000,
        },
      )
      .toBe("finished");
    const { data: roomRow } = await db
      .from("rooms")
      .select("state, e2e, kind")
      .eq("id", roomId)
      .single();
    const { data: moves } = await db.from("room_moves").select("payload").eq("room_id", roomId);
    expect(roomRow!.e2e).toBe(true);
    expect(roomRow!.kind).toBe("remember_when");
    // 4 rounds × (2 answers + 2 marks) + 2 deeper seals (+ the score reports).
    expect(moves!.length).toBeGreaterThanOrEqual(18);
    const blob = (JSON.stringify(roomRow) + JSON.stringify(moves)).toLowerCase();
    for (const w of [
      "zorvane",
      "quillet",
      "yarnwick",
      "brambleton",
      "mistrelle",
      "pillowfort",
      "dravish",
      "krennick",
      "tolvane",
      "umbrella",
      "terrace",
    ])
      expect(blob, w).not.toContain(w);
    // The deeper choice is sealed too: no plaintext "deeper" flag on the server.
    expect(blob).not.toContain('"deeper":true');

    expect(errors).toEqual([]);
    await pa.context().close();
    await pb.context().close();
  });
});
