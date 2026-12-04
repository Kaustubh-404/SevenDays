"use client";
// Step 2 — name your ghost (§17.2.4, FR-CURSE-011, FR-SAFE-002, §15.9). The name, number and memory go ONLY to
// IndexedDB (lib/ghosts → LocalOnly, registered with the privacy scanner). The server learns one event: `summon`.
// "Pick a different ghost" later lands here again and replaces only the local record.
// The look (brief §6 /curse 2): the name is written ON a full-width blank cassette label, in handwriting, with the
// "stays on this phone" padlock sticker inside the field; the safety box is a yellow staff note. Each character typed
// thins the static by 3% (CurseFlow): only the count leaves this component, through `onTyped`, never the name.
import { Contact, Lock } from "@/components/shared/icons";
import { BlankLabel, BLANK_LABEL_INPUT, Sticker } from "@/components/objects";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { NodeResponse } from "@sd/contracts";
import { Chip, GhostButton, PrimaryButton } from "@/components/shared";
import { api, newId } from "@/lib/api";
import { saveGhost } from "@/lib/ghosts";
import { useFeatureT, useT } from "@/lib/i18n";
import {
  SESSION_KEYS,
  contactsApi,
  hasContactPicker,
  readStore,
  useClientValue,
  writeStore,
} from "./local";
import { StepHeader, type FlowCtx } from "./flow";
import { CURSE_STRINGS, type CurseKey } from "./strings";
import { StatusLine, useErrorText } from "./ui";

const MEMORY_CHIPS: CurseKey[] = ["mem_1", "mem_2", "mem_3", "mem_4", "mem_5", "mem_6"];

export function GhostStep({
  ctx,
  onBack,
  onTyped,
}: {
  ctx: FlowCtx;
  onBack?: () => void;
  onTyped?: (chars: number) => void;
}) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const errorText = useErrorText();
  const uid = useId();
  const { node, ghost } = ctx;
  const picker = useClientValue(hasContactPicker, false);
  const editing = Boolean(ghost);
  const alreadySummoned =
    node.state === "summoned" || (node.state === "rewound" && Boolean(node.summonedAt));
  // The Haunt's "Send them a tape" hands a name over in sessionStorage (read here, cleared below).
  // That name came from the server (the bond's own display name), so if it is saved unmodified it is marked
  // `knownToServer` and not registered with the privacy scanner (visiting their profile must still work).
  const [pending] = useState<string | null>(() =>
    ghost ? null : readStore("session", SESSION_KEYS.pendingGhost),
  );
  const [name, setName] = useState<string>(() => ghost?.name ?? pending ?? "");
  const [phone, setPhone] = useState<string>(() => ghost?.phone ?? "");
  const [chip, setChip] = useState<CurseKey | null>(null);
  const [memory, setMemory] = useState<string>(() => ghost?.memory ?? "");
  const [safeOk, setSafeOk] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [boxError, setBoxError] = useState<string | null>(null);
  const intent = useRef<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    writeStore("session", SESSION_KEYS.pendingGhost, null);
  }, []);
  // The static thins as the name is written: report the character count only.
  const typed = [...name.trim()].length;
  useEffect(() => {
    onTyped?.(typed);
  }, [typed, onTyped]);

  async function pickContact() {
    const c = contactsApi();
    if (!c) return;
    try {
      const [first] = await c.select(["name", "tel"], { multiple: false });
      const n = first?.name?.[0]?.trim();
      const tel = first?.tel?.[0]?.trim();
      if (n) setName(n.split(/\s+/)[0] ?? n);
      if (tel) setPhone(tel);
    } catch {
      setError(ft("contacts_failed"));
    }
  }

  async function next(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setNameError(ft("ghost_name_required"));
      nameRef.current?.focus();
      return;
    }
    setNameError(null);
    if (!safeOk) {
      setBoxError(ft("ghost_box_required"));
      boxRef.current?.focus();
      return;
    }
    setBoxError(null);
    setBusy(true);
    const mem = [chip ? ft(chip) : "", memory.trim()].filter(Boolean).join(", ");
    const trimmed = name.trim();
    const knownToServer =
      (pending !== null && trimmed === pending.trim()) ||
      (ghost?.knownToServer === true && trimmed === ghost.name.trim());
    await saveGhost(node.id, {
      name,
      phone: phone.trim() || null,
      memory: mem || null,
      ...(knownToServer ? { knownToServer: true } : {}),
    });
    await ctx.reloadLocal();
    if (!alreadySummoned) {
      intent.current ??= newId();
      // FR-CURSE-011: only the event. No name, no number.
      const r = await api.post<NodeResponse>("/api/curse/advance", {
        nodeId: node.id,
        event: "summon",
        clientEventId: intent.current,
      });
      if (!r.ok) {
        setBusy(false);
        if (r.code !== "network") intent.current = null;
        if (r.code === "illegal_transition") await ctx.refresh();
        setError(errorText(r));
        return;
      }
      intent.current = null;
      await ctx.refresh();
    }
    setBusy(false);
    ctx.go("draft");
  }

  return (
    <form onSubmit={(e) => void next(e)} noValidate className="flex flex-col gap-6">
      <StepHeader step={2} title={t("CP-CURSE-04")} {...(onBack ? { onBack } : {})}>
        <p className="measure text-base text-bone-dim">{ft("ghost_meaning")}</p>
        {editing ? (
          <p className="measure text-sm text-bone-dim">{ft("ghost_change_note")}</p>
        ) : null}
        {alreadySummoned && !ghost ? (
          <p className="measure text-sm text-lantern">{ft("ghost_forgotten")}</p>
        ) : null}
      </StepHeader>

      {/* Safety first (FR-SAFE-002, §15.9): who isn't a ghost, a required checkbox, and a kind way out. A staff note. */}
      <section
        className="paper on-paper flex -rotate-[0.6deg] flex-col gap-3 px-4 pb-4 pt-3"
        style={{ backgroundColor: "color-mix(in oklab, var(--paper), var(--lantern) 42%)" }}
        aria-labelledby={`${uid}-safe`}
      >
        <p className="font-spine text-xs text-ink-soft">{ft("ghost_staff_note")}</p>
        <h2 id={`${uid}-safe`} className="text-xl text-ink">
          {ft("ghost_safety_title")}
        </h2>
        <p className="measure text-base text-ink">{t("CP-SAFE-02")}</p>
        <p className="measure text-sm text-ink-soft">{t("CP-SAFE-pick_drifted")}</p>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base font-semibold text-ink">
          <input
            ref={boxRef}
            type="checkbox"
            required
            checked={safeOk}
            onChange={(e) => {
              setSafeOk(e.target.checked);
              if (e.target.checked) setBoxError(null);
            }}
            aria-invalid={boxError ? true : undefined}
            aria-describedby={boxError ? `${uid}-box-err` : undefined}
            className="size-5 shrink-0"
          />
          <span>{t("CP-SAFE-not_asked_away")}</span>
        </label>
        {boxError ? (
          <p id={`${uid}-box-err`} role="alert" className="text-sm font-semibold text-stamp-red">
            {boxError}
          </p>
        ) : null}
        <Link href="/about#safety" className="ink-link self-start text-sm text-ink">
          {t("CP-SAFE-cut_off")}
        </Link>
      </section>

      <div className="flex flex-col gap-2">
        <BlankLabel
          heading={<label htmlFor={`${uid}-name`}>{ft("ghost_name_label")}</label>}
          aside={
            <Sticker
              kind="custom"
              ink="blue"
              seed="ghost-lock"
              className="inline-flex items-center gap-1"
            >
              <Lock aria-hidden="true" className="size-3.5" />
              {t("CP-CURSE-field_lock")}
            </Sticker>
          }
        >
          <input
            id={`${uid}-name`}
            ref={nameRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            autoCapitalize="words"
            data-lpignore="true"
            data-1p-ignore="true"
            aria-invalid={nameError ? true : undefined}
            aria-describedby={`${uid}-name-hint${nameError ? ` ${uid}-name-err` : ""}`}
            className={`${BLANK_LABEL_INPUT} text-2xl`}
          />
        </BlankLabel>
        <p id={`${uid}-name-hint`} className="text-sm text-bone-dim">
          {t("CP-CURSE-05")}
        </p>
        {nameError ? (
          <p id={`${uid}-name-err`} role="alert" className="text-sm text-lantern">
            {nameError}
          </p>
        ) : null}
        {picker ? (
          <GhostButton
            onClick={() => void pickContact()}
            icon={<Contact className="size-5" />}
            className="mt-1 self-start"
          >
            {t("CP-CURSE-pick_contacts")}
          </GhostButton>
        ) : null}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-tel`} className="text-sm text-bone">
          {ft("ghost_phone_label")} <span className="text-bone-dim">({ft("optional")})</span>
        </label>
        <div className="relative">
          <input
            id={`${uid}-tel`}
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            maxLength={24}
            autoComplete="off"
            spellCheck={false}
            data-lpignore="true"
            data-1p-ignore="true"
            aria-describedby={`${uid}-tel-hint`}
            className="w-full pl-3 pr-11 text-base"
          />
          <Lock
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-bone-dim"
          />
        </div>
        <p id={`${uid}-tel-hint`} className="text-sm text-bone-dim">
          {ft("ghost_phone_hint")}
        </p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm text-bone">{t("CP-CURSE-06")}</legend>
        <div className="flex flex-wrap gap-2">
          {MEMORY_CHIPS.map((k) => (
            <Chip key={k} selected={chip === k} onClick={() => setChip(chip === k ? null : k)}>
              {ft(k)}
            </Chip>
          ))}
        </div>
        <label htmlFor={`${uid}-mem`} className="mt-2 text-sm text-bone">
          {ft("ghost_memory_free")} <span className="text-bone-dim">({ft("optional")})</span>
        </label>
        <textarea
          id={`${uid}-mem`}
          value={memory}
          onChange={(e) => setMemory(e.target.value)}
          rows={2}
          maxLength={200}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={`${uid}-mem-hint`}
          className="px-3 py-2 text-base"
        />
        <p id={`${uid}-mem-hint`} className="flex items-center gap-1 text-sm text-bone-dim">
          <Lock aria-hidden="true" className="size-3.5 shrink-0" />
          {ft("ghost_memory_hint")}
        </p>
      </fieldset>

      <div className="flex flex-col gap-2">
        <PrimaryButton type="submit" block busy={busy} data-testid="ghost-next">
          {t("CP-CURSE-07")}
        </PrimaryButton>
        <StatusLine tone="warn">{error}</StatusLine>
      </div>
    </form>
  );
}
