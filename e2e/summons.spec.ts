// Validates: FR-SUMMON-003, FR-SUMMON-004, FR-SUMMON-006, FR-SUMMON-008 | E2E-15
// Summons between two bonds in different time zones: three options from the composer, the bond votes Yes on option 2
// from the /s/ link, the creator's Yes auto-confirms it at once, a valid client-generated .ics downloads and the
// WhatsApp hand-off is offered; a past option is refused with option_past (on create and on vote).
import { readFileSync } from "node:fs";
import { outboundUrl, T } from "./flows";
import {
  admin,
  bondPlayers,
  cei,
  expect,
  hauntPlayer,
  newContext,
  pathOf,
  phoneOnly,
  test,
} from "./fixtures";

phoneOnly();

/** "YYYY-MM-DDTHH:MM" wall time in `tz`, `days` from now (a datetime-local value). */
function localInput(days: number, hhmm: string, tz: string): string {
  const d = new Date(Date.now() + days * 86_400_000);
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  return `${ymd}T${hhmm}`;
}
const toIcs = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");

test("E2E-15 summon with 3 options → bond votes Yes on #2 → creator's Yes auto-confirms → .ics + WhatsApp; option_past", async ({
  browser,
}, info) => {
  const a = await hauntPlayer("suma", { displayName: "Summoner", tz: "Asia/Kolkata" });
  const b = await hauntPlayer("sumb", { displayName: "Summoned", tz: "America/Toronto" });
  await bondPlayers(a, b);
  const title = `Video call ${Date.now().toString(36).slice(-4)}`;

  // A composes with ?new=1&with=<b> (the invitee is preselected).
  const pa = await (
    await newContext(browser, {
      player: a,
      timezoneId: "Asia/Kolkata",
      acceptDownloads: true,
      locale: "en-GB",
    })
  ).newPage();
  await pa.goto(`/summons?new=1&with=${b.handle}`);
  const dlg = pa.getByRole("dialog");
  await expect(dlg.getByRole("heading", { name: "Summon a plan" })).toBeVisible({
    timeout: T.long,
  });
  await expect(dlg.getByRole("button", { name: `@${b.handle}` })).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: T.long },
  );
  await dlg.getByLabel("Title").fill(title);
  // Client-side check: a time in the past is refused before anything is sent.
  await dlg.getByLabel("Time 1", { exact: true }).fill(localInput(-1, "10:00", "Asia/Kolkata"));
  await dlg.getByRole("button", { name: "Summon them" }).click();
  await expect(dlg.getByText("Pick a time at least 30 minutes from now.")).toBeVisible();
  await dlg.getByRole("button", { name: "Add a time" }).click();
  const times = [
    localInput(2, "19:30", "Asia/Kolkata"),
    localInput(3, "19:30", "Asia/Kolkata"),
    localInput(4, "08:00", "Asia/Kolkata"),
  ];
  for (const [i, v] of times.entries())
    await dlg.getByLabel(`Time ${i + 1}`, { exact: true }).fill(v);
  await dlg.getByRole("button", { name: "Summon them" }).click();
  await expect(pa.getByRole("heading", { name: title })).toBeVisible({ timeout: T.long });

  const open = await a.call("GET", "/api/summons?status=open");
  const s = open.body.items.find((x: { title: string }) => x.title === title);
  expect(s.options).toHaveLength(3);
  expect(s.creatorTz).toBe("Asia/Kolkata");
  const opt2 = s.options[1];
  expect(new Date(opt2.startsAt).toISOString()).toBe(
    new Date(`${times[1]}:00+05:30`).toISOString(),
  );

  // B votes Yes on option 2 from the /s/ link (shown in B's zone, with the creator's zone in small text).
  const pb = await (
    await newContext(browser, { player: b, timezoneId: "America/Toronto", locale: "en-GB" })
  ).newPage();
  await pb.goto(pathOf(s.url));
  await expect(pb.getByRole("heading", { name: title })).toBeVisible({ timeout: T.long });
  await expect(pb.getByText(/in Kolkata/).first()).toBeVisible();
  const groupsB = pb.getByRole("group", { name: /^Your vote for/ });
  await expect(groupsB).toHaveCount(3);
  await groupsB.nth(1).getByRole("button", { name: "Yes" }).click();
  await expect(groupsB.nth(1).getByRole("button", { name: "Yes" })).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: T.short },
  );
  // Not confirmed yet: the creator hasn't voted.
  expect(
    (await a.call("GET", "/api/summons?status=confirmed")).body.items.some(
      (x: { id: string }) => x.id === s.id,
    ),
  ).toBe(false);

  // A votes Yes on option 2 → everyone is in → auto-confirm, shown at once (CP-SUMMON-03).
  await pa.goto(`/summons#${s.id}`);
  const cardA = pa.locator(`article[id="${s.id}"]`);
  await expect(cardA).toBeVisible({ timeout: T.long });
  await cardA
    .getByRole("group", { name: /^Your vote for/ })
    .nth(1)
    .getByRole("button", { name: "Yes" })
    .click();
  // CP-SUMMON-03 shows at once (on the card and as a toast)…
  await expect(pa.getByText(new RegExp(`^Summoned\\. ${title} on `)).first()).toBeVisible({
    timeout: T.short,
  });
  const confirmed = (await a.call("GET", "/api/summons?status=confirmed")).body.items.find(
    (x: { id: string }) => x.id === s.id,
  );
  expect(confirmed?.confirmedOptionId).toBe(opt2.id);
  // …and the plan now lives under Happening (a list refresh moves it out of Rising; #<id> opens its tab).
  await pa.reload();
  await expect(pa.getByRole("tab", { name: "Happening" })).toHaveAttribute(
    "aria-selected",
    "true",
    {
      timeout: T.long,
    },
  );
  const happening = pa.locator(`article[id="${s.id}"]`);
  await expect(happening.getByText(new RegExp(`^Summoned\\. ${title} on `)).first()).toBeVisible({
    timeout: T.long,
  });

  // A valid client-generated .ics (RFC 5545: CRLF, folded at 75 octets, UTC times, one alarm, no attendees).
  const [download] = await Promise.all([
    pa.waitForEvent("download"),
    happening.getByRole("button", { name: "Add to calendar" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.ics$/);
  const icsPath = info.outputPath("summon.ics");
  await download.saveAs(icsPath);
  const ics = readFileSync(icsPath, "utf8");
  const unfolded = ics.replace(/\r\n[ \t]/g, "");
  const field = (k: string) =>
    unfolded
      .split("\r\n")
      .find((l) => l.startsWith(k))
      ?.slice(k.length);
  expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  expect(unfolded).toMatch(/BEGIN:VEVENT[\s\S]*END:VEVENT/);
  expect(field("UID:")?.startsWith(`${s.id}@`)).toBe(true);
  expect(field("SUMMARY:")).toContain(title);
  expect(field("DTSTART:")).toBe(toIcs(new Date(opt2.startsAt).toISOString()));
  expect(field("DTEND:")).toBe(
    toIcs(new Date(Date.parse(opt2.startsAt) + opt2.durationMin * 60_000).toISOString()),
  );
  expect(unfolded).toMatch(/BEGIN:VALARM[\s\S]*TRIGGER:-PT30M[\s\S]*END:VALARM/);
  expect(unfolded).not.toMatch(/ATTENDEE|mailto:/i);
  expect(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);

  // The WhatsApp hand-off is offered with a prefilled message.
  const wa = await outboundUrl(pa, () =>
    happening.getByRole("button", { name: "Tell them on WhatsApp" }).click(),
  );
  expect(wa).toMatch(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//);
  expect(decodeURIComponent(wa.replace(/\+/g, " "))).toContain("It's happening: our call on");

  // option_past: a past option on create, and a vote on an option that has passed.
  const soon = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
  const pastCreate = await a.call("POST", "/api/summons", {
    kind: "game_night",
    title: "Arcade night",
    inviteeHandles: [b.handle],
    options: [{ startsAt: new Date(Date.now() - 3_600_000).toISOString() }, { startsAt: soon(30) }],
    tz: "Asia/Kolkata",
    clientRef: cei(),
  });
  expect(pastCreate.status).toBe(422);
  expect(pastCreate.body.error.code).toBe("option_past");
  const s2 = (
    await a.call("POST", "/api/summons", {
      kind: "game_night",
      title: "Arcade night",
      inviteeHandles: [b.handle],
      options: [{ startsAt: soon(30) }, { startsAt: soon(54) }],
      tz: "Asia/Kolkata",
      clientRef: cei(),
    })
  ).body.summon;
  await admin()
    .from("summon_options")
    .update({ starts_at: new Date(Date.now() - 7_200_000).toISOString() })
    .eq("id", s2.options[0].id);
  const pastVote = await b.call("POST", `/api/summons/${s2.id}/vote`, {
    votes: [{ optionId: s2.options[0].id, value: "yes" }],
  });
  expect(pastVote.status).toBe(422);
  expect(pastVote.body.error.code).toBe("option_past");
  // The UI shows the passed time without vote buttons.
  await pb.goto(`/summons#${s2.id}`);
  const cardB2 = pb.locator(`article[id="${s2.id}"]`);
  await expect(cardB2.getByText("This time has passed.")).toBeVisible({ timeout: T.long });
  await expect(cardB2.getByRole("group", { name: /^Your vote for/ })).toHaveCount(1);
  await pa.context().close();
  await pb.context().close();
});
