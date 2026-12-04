"use client";
// /wall/new (§17.2.17): the composer page. Needs a Haunt (else → /haunt/claim?next=/wall/new).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft } from "@/components/shared/icons";
import { useFeatureT } from "@/lib/i18n";
import { PolaroidComposer } from "@/components/wall/PolaroidComposer";
import { wallStrings } from "./strings";
import { useActiveBonds } from "./useActiveBonds";

export function NewPolaroidPage() {
  const ft = useFeatureT(wallStrings);
  const router = useRouter();
  const { bonds, needsHandle } = useActiveBonds();

  useEffect(() => {
    if (needsHandle) router.replace(`/haunt/claim?next=${encodeURIComponent("/wall/new")}`);
  }, [needsHandle, router]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-12 pt-4 lg:px-8 lg:pt-8">
      <Link
        href="/wall"
        className="inline-flex min-h-11 items-center gap-2 text-sm text-bone-dim no-underline hover-fine:text-bone"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> {ft("back")}
      </Link>
      <header className="mb-6 mt-2">
        <h1 className="text-2xl text-bone">{ft("new_title")}</h1>
        <p className="measure mt-1 text-base text-bone-dim">{ft("new_sub")}</p>
      </header>
      <PolaroidComposer
        bonds={needsHandle ? [] : bonds}
        onPosted={(id) => router.push(`/wall#${id}`)}
      />
    </div>
  );
}
