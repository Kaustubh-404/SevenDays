"use client";
// Crisis resources from the report flow (FR-SAFE-006): one quiet line that links to /about#safety.
import Link from "next/link";
import { useT } from "@/lib/i18n";

export function SafetyLink({ className = "" }: { className?: string }) {
  const { t } = useT();
  return (
    <p className={`text-sm text-bone-dim ${className}`}>
      {t("CP-SAFE-crisis_intro")}{" "}
      <Link href="/about#safety" className="underline underline-offset-4">
        {t("CP-SAFE-support_link")}
      </Link>
    </p>
  );
}
