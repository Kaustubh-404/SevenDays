"use client";
// Global chrome (§17.1): phone bottom tab bar once a handle exists (Haunt · Arcade · Wall · Spread); laptop left rail
// with the same items + About; a header overflow with Calm tape, Sound and language. Full-screen (no chrome) on the
// curse flow, tape/ghost links and TV mode.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import {
  Ghost,
  Gamepad2,
  Image as ImageIcon,
  Orbit,
  Info,
  MoreHorizontal,
  Bell,
} from "@/components/shared/icons";
import { useMe } from "@/lib/hooks/useMe";
import { CalmToggle, Sheet, SoundToggle } from "@/components/shared";
import { LanguageSwitch } from "@/components/shared/LanguageSwitch";
import { OfflineBanner } from "@/components/shared";
import { worldFor } from "@/lib/world";
import { World } from "./World";

const TABS = [
  { href: "/haunt", label: "Haunt", Icon: Ghost },
  { href: "/arcade", label: "Arcade", Icon: Gamepad2 },
  { href: "/wall", label: "Wall", Icon: ImageIcon },
  { href: "/spread", label: "Spread", Icon: Orbit },
] as const;

const BARE = [/^\/t\//, /^\/r\//, /^\/curse/, /^\/demo/];

function Overflow() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      title="Settings"
      trigger={
        <button
          type="button"
          aria-label="Settings"
          className="tap inline-flex items-center justify-center rounded-key text-bone-dim hover-fine:text-bone"
        >
          <MoreHorizontal aria-hidden size={22} />
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <CalmToggle />
        <SoundToggle />
        <LanguageSwitch />
        <nav className="flex flex-col gap-2 text-sm">
          <Link href="/about" className="link">
            About · privacy · safety
          </Link>
          <Link href="/settings" className="link">
            Settings (Blocked, Save your Haunt, Delete)
          </Link>
        </nav>
      </div>
    </Sheet>
  );
}

function subscribeUrl(cb: () => void): () => void {
  window.addEventListener("popstate", cb);
  return () => window.removeEventListener("popstate", cb);
}

function ChromeInner({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "/";
  // TV mode (/spread?tv=1) is read from the URL on the client only. useSearchParams would make every statically
  // rendered route bail out to client rendering up to a Suspense boundary, so the server HTML would be replaced on
  // hydration (the LCP image re-created ~3 s late on a mid-range phone).
  const tvParam = useSyncExternalStore(
    subscribeUrl,
    () => new URLSearchParams(window.location.search).get("tv") === "1",
    () => false,
  );
  const { me } = useMe();
  const tv = path.startsWith("/spread") && tvParam;
  const bare = tv || BARE.some((r) => r.test(path));
  const hasHandle = Boolean(me?.profile);
  const unread = me?.unread ?? 0;
  const { temp } = worldFor(path);
  if (bare)
    return (
      <World temp={temp}>
        <main id="main">{children}</main>
      </World>
    );
  return (
    <World temp={temp}>
      <div className={hasHandle ? "min-h-dvh lg:grid lg:grid-cols-[220px_1fr]" : "min-h-dvh"}>
        {hasHandle ? (
          <nav
            aria-label="Main"
            className="hidden lg:flex lg:flex-col lg:gap-1 lg:bg-surface/60 lg:p-4 lg:sticky lg:top-0 lg:h-dvh"
          >
            <Link href="/" className="font-spine mb-6 text-base text-bone">
              SEVEN DAYS
            </Link>
            {TABS.map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={path.startsWith(href) ? "page" : undefined}
                className="tap flex items-center gap-3 rounded-key px-3 text-bone-dim hover-fine:text-bone aria-[current=page]:bg-surface-2 aria-[current=page]:text-bone"
              >
                <Icon aria-hidden size={20} /> {label}
                {href === "/haunt" && unread > 0 ? (
                  <span className="ml-auto rounded-paper bg-lantern px-2 text-xs font-bold text-ink">
                    {unread > 9 ? "9+" : unread}
                  </span>
                ) : null}
              </Link>
            ))}
            <Link
              href="/about"
              className="tap mt-auto flex items-center gap-3 rounded-key px-3 text-bone-dim hover-fine:text-bone"
            >
              <Info aria-hidden size={20} /> About
            </Link>
          </nav>
        ) : null}
        <div className="flex min-h-dvh flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between bg-void px-4 py-2 shadow-[0_8px_16px_-12px_rgb(0_0_0/0.9)] lg:px-8">
            <Link href="/" className="font-spine text-sm text-bone lg:hidden">
              SEVEN DAYS
            </Link>
            <span className="hidden lg:block" />
            <div className="flex items-center gap-1">
              {hasHandle ? (
                <Link
                  href="/haunt#whispers"
                  aria-label={`Whispers: ${unread} unread`}
                  className="tap relative inline-flex items-center justify-center rounded-key text-bone-dim hover-fine:text-bone"
                >
                  <Bell aria-hidden size={20} />
                  {unread > 0 ? (
                    <span className="absolute right-1 top-1 rounded-paper bg-lantern px-1 text-xs font-bold text-ink">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  ) : null}
                </Link>
              ) : null}
              <Overflow />
            </div>
          </header>
          <OfflineBanner />
          <main id="main" className={`flex-1 ${hasHandle ? "pb-24 lg:pb-8" : ""}`}>
            {children}
          </main>
          {hasHandle ? (
            <nav
              aria-label="Main"
              className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 bg-void pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_16px_-12px_rgb(0_0_0/0.9)] lg:hidden"
            >
              {TABS.map(({ href, label, Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={path.startsWith(href) ? "page" : undefined}
                  className="tap relative flex flex-col items-center justify-center gap-1 py-2 text-xs text-bone-dim aria-[current=page]:text-lantern"
                >
                  <Icon aria-hidden size={22} />
                  {label}
                  {href === "/haunt" && unread > 0 ? (
                    <span className="absolute right-[30%] top-1 rounded-paper bg-lantern px-1 text-xs font-bold text-ink">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  ) : null}
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
      </div>
    </World>
  );
}

export function AppChrome({ children }: { children: ReactNode }) {
  return (
    <>
      <ChromeInner>{children}</ChromeInner>
    </>
  );
}
