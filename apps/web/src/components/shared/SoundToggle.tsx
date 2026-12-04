"use client";
// Sound toggle (brief §4): sound is off until the first tap; turning it on here counts as that tap (unlock runs inside
// the change handler). Mute persists in localStorage. Haptics follow the same switch (off when muted).
import { useSyncExternalStore } from "react";
import { sound } from "../../lib/sound";
import { ToggleSwitch } from "../objects/SlideSwitch";

export interface SoundToggleProps {
  label?: string;
  description?: string;
  className?: string;
}

export function SoundToggle({ label = "Sound", description = "Tape hiss, clunks and chimes. Every sound has a caption.", className }: SoundToggleProps) {
  const muted = useSyncExternalStore(sound.subscribe, () => sound.isMuted(), () => false);
  const unlocked = useSyncExternalStore(sound.subscribe, () => sound.isUnlocked(), () => false);
  const on = !muted && unlocked;

  const toggle = (next: boolean) => {
    if (!next) {
      sound.setMuted(true);
      return;
    }
    void sound.unlock();
    sound.setMuted(false);
    sound.play("cassetteClunk");
  };

  return <ToggleSwitch label={label} description={description} on={on} onChange={toggle} className={className} />;
}
