"use client";
// Root-layout error boundary. It replaces the root layout, so it renders its own <html>/<body> and styles, with no
// providers: "PLEASE STAND BY" on a flat cold screen, "Rukawat ke liye khed hai" underneath in Hinglish and Hindi
// (the language isn't known here), what went wrong in English (CP-STATE-crashed), a retry and a plain link home.
import { useEffect } from "react";
import { t } from "@sd/copy";
import { reportClientError } from "@/lib/error-report";
import "@/styles/globals.css";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportClientError("boundary", error, error.digest ?? null);
  }, [error]);
  return (
    <html lang="en">
      <body className="min-h-dvh bg-cold-void text-bone antialiased">
        <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-gutter py-10">
          <div aria-hidden="true" className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-screen bg-cold-surface px-4 text-center">
            <p className="font-osd text-lg uppercase text-bone">{t("CP-STATE-standby", "en")}</p>
            <p className="text-base text-bone">{t("CP-STATE-standby_sub", "hinglish")}</p>
            <p lang="hi" className="text-base text-bone">
              {t("CP-STATE-standby_sub", "hi")}
            </p>
          </div>
          <h1 role="alert" className="text-2xl text-bone">
            {t("CP-STATE-crashed", "en")}
          </h1>
          <button type="button" onClick={reset} className="key key-lantern w-full">
            {t("CP-ERR-retry", "en")}
          </button>
          {/* A full reload on purpose: the app shell itself failed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className="ink-link self-start text-base">
            Back to the start
          </a>
        </main>
      </body>
    </html>
  );
}
