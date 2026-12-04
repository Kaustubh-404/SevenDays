"use client";
// The 3-way language switch (brief §3 SlideSwitch: EN / Hinglish / हिन्दी). Reachable from the app chrome, the VCR
// panel on /t and the curse flow (brief §6 /t row).
import { useT } from "@/lib/i18n";
import { SlideSwitch } from "../objects/SlideSwitch";

export function LanguageSwitch({ className, hideLabel }: { className?: string | undefined; hideLabel?: boolean | undefined }) {
  const { lang, setLang } = useT();
  return (
    <SlideSwitch
      label="Language"
      hideLabel={hideLabel}
      value={lang}
      onChange={setLang}
      className={className}
      options={[
        { value: "en", label: "EN", ariaLabel: "English" },
        { value: "hinglish", label: "Hinglish" },
        { value: "hi", label: "हिन्दी", lang: "hi" },
      ]}
    />
  );
}
