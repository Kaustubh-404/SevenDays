"use client";
// One pass (FR-LINK-006/007/008, §10.5.3 step 4): POST /api/curse/pass creates the invite, then the best channel
// opens right away (Web Share → WhatsApp), with Copy and SMS as fallbacks. `#f=<own first name>` is appended on the
// device only if the player typed one. The recipient label (typed or from the Contact Picker) goes to IndexedDB.
// The look (brief §6 /curse 1, 6): the recipient is written on a blank tape label; making the copy plays a 600 ms
// "dubbing" strip, "COPY n OF 3" (Calm: the words only).
import { Contact } from "@/components/shared/icons";
import { useEffect, useId, useRef, useState } from "react";
import { BlankLabel, BLANK_LABEL_INPUT } from "@/components/objects";
import type { CursePassResponse } from "@sd/contracts";
import { PrimaryButton } from "@/components/shared";
import { api, newId } from "@/lib/api";
import { saveLabel } from "@/lib/ghosts";
import { useFeatureT, useT } from "@/lib/i18n";
import { canWebShare, shareVia, withNameFragment } from "@/lib/share";
import { sound } from "@/lib/sound";
import { ShareButtons } from "./ShareButtons";
import {
  SESSION_KEYS,
  contactsApi,
  hasContactPicker,
  setDisplayName,
  useClientValue,
  useDisplayName,
  useStoredString,
  writeStore,
} from "./local";
import { CURSE_STRINGS } from "./strings";
import { StatusLine, useErrorText } from "./ui";

export function PassComposer({
  nodeId,
  passNumber,
  alreadyMade,
  onCreated,
  onLabel,
  onShared,
}: {
  nodeId: string;
  passNumber: number;
  /** The server already counts this pass (made on an earlier visit). */
  alreadyMade: boolean;
  onCreated?: (r: CursePassResponse | null) => void;
  onLabel?: () => void;
  onShared?: () => void;
}) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const errorText = useErrorText();
  const uid = useId();
  const displayName = useDisplayName();
  const stored = useStoredString("session", SESSION_KEYS.passUrl(nodeId, passNumber));
  const picker = useClientValue(hasContactPicker, false);
  const [created, setCreated] = useState<{ inviteId: string; url: string } | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intent = useRef<string | null>(null);
  const [dubbing, setDubbing] = useState(false);
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!dubbing) return;
    const el = bar.current;
    const calm = document.documentElement.classList.contains("calm");
    const a =
      el && !calm && typeof el.animate === "function"
        ? el.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
            duration: 600,
            easing: "linear",
            fill: "forwards",
          })
        : null;
    const id = window.setTimeout(() => setDubbing(false), 600);
    return () => {
      window.clearTimeout(id);
      a?.cancel();
    };
  }, [dubbing]);

  const url = created?.url ?? stored;
  const link = url ? withNameFragment(url, displayName) : null;
  const text = link ? t("CP-WA-01", { link }) : "";

  async function persistLabel(inviteId: string, value: string) {
    if (!value.trim()) return;
    await saveLabel(inviteId, value);
    onLabel?.();
  }

  async function make() {
    void sound.unlock();
    sound.play("cassetteClunk");
    setBusy(true);
    setError(null);
    intent.current ??= newId();
    const r = await api.post<CursePassResponse>("/api/curse/pass", {
      nodeId,
      clientEventId: intent.current,
    });
    setBusy(false);
    if (!r.ok) {
      if (r.code !== "network") intent.current = null;
      setError(errorText(r));
      if (r.code === "pass_limit" || r.code === "illegal_transition") onCreated?.(null);
      return;
    }
    setCreated({ inviteId: r.data.inviteId, url: r.data.url });
    setDubbing(true);
    writeStore("session", SESSION_KEYS.passUrl(nodeId, r.data.passNumber), r.data.url);
    await persistLabel(r.data.inviteId, label);
    onCreated?.(r.data);
    // FR-LINK-006: open the best available channel straight away; the buttons below are the fallbacks.
    const msg = t("CP-WA-01", { link: withNameFragment(r.data.url, displayName) });
    const res = await shareVia(canWebShare() ? "share" : "whatsapp", msg);
    if (res.ok) onShared?.();
  }

  async function pickContact() {
    const c = contactsApi();
    if (!c) return;
    try {
      const [first] = await c.select(["name"], { multiple: false });
      const name = first?.name?.[0]?.trim();
      if (name) {
        setLabel(name);
        if (created) await persistLabel(created.inviteId, name);
      }
    } catch {
      setError(ft("contacts_failed"));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <BlankLabel
        heading={
          <label htmlFor={`${uid}-to`}>
            {ft("pass_to_label")} ({ft("optional")})
          </label>
        }
        aside={
          picker ? (
            <button
              type="button"
              onClick={() => void pickContact()}
              className="tap inline-flex items-center gap-2 text-sm font-semibold text-ink"
            >
              <Contact aria-hidden="true" className="size-5" />
              <span className="sr-only md:not-sr-only">{t("CP-CURSE-pick_contacts")}</span>
            </button>
          ) : null
        }
      >
        <input
          id={`${uid}-to`}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={() => {
            if (created) void persistLabel(created.inviteId, label);
          }}
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={`${uid}-to-hint`}
          className={BLANK_LABEL_INPUT}
        />
        <p id={`${uid}-to-hint`} className="text-sm text-ink-soft">
          {ft("pass_to_hint")}
        </p>
      </BlankLabel>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-me`} className="text-sm text-bone">
          {ft("pass_name_label")} <span className="text-bone-dim">({ft("optional")})</span>
        </label>
        <input
          id={`${uid}-me`}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={30}
          autoComplete="given-name"
          aria-describedby={`${uid}-me-hint`}
          className="px-3 text-base"
        />
        <p id={`${uid}-me-hint`} className="text-sm text-bone-dim">
          {ft("pass_name_hint", { name: displayName.trim() || "…" })}
        </p>
      </div>

      <p role="status" className={dubbing ? "flex flex-col gap-1" : "sr-only"}>
        {dubbing ? (
          <>
            <span className="font-osd text-sm text-osd chroma">
              {ft("pass_dubbing", { n: passNumber })}
            </span>
            <span
              aria-hidden="true"
              className="block h-1.5 w-full overflow-hidden rounded-[2px] bg-cold-void"
            >
              <span ref={bar} className="block h-full w-full origin-left bg-lantern" />
            </span>
          </>
        ) : null}
      </p>

      {link ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-bone">{ft("pass_ready")}</p>
          <ShareButtons text={text} label={t("CP-SHARE-share")} onShared={() => onShared?.()} />
        </div>
      ) : alreadyMade ? (
        <p className="text-sm text-bone-dim">{ft("pass_made_earlier")}</p>
      ) : (
        <PrimaryButton block busy={busy} onClick={() => void make()} data-testid="pass-make">
          {ft("pass_make")}
        </PrimaryButton>
      )}
      <StatusLine tone="warn">{error}</StatusLine>
    </div>
  );
}
