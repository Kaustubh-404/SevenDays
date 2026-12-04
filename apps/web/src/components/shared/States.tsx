// ErrorState and EmptyState: plain-language states that sit in a pool of light on the void (brief §3: no cards).
// Error copy never blames the user, never threatens, and says what went wrong; pass copy from packages/copy (CP-ERR-*).
import { CircleAlert, Ghost } from "@/components/shared/icons";
import type { ReactNode } from "react";

export interface ErrorStateProps {
  title: string;
  body?: ReactNode;
  /** Usually a PrimaryButton/GhostButton ("Try again", "Start a tape"). */
  action?: ReactNode;
  /** Announce immediately (for errors that replace content after an action). Default false. */
  live?: boolean;
  /** Heading level for the title. Default 2. */
  headingLevel?: 1 | 2 | 3;
  className?: string;
}

export function ErrorState({ title, body, action, live = false, headingLevel = 2, className }: ErrorStateProps) {
  const H = `h${headingLevel}` as const;
  return (
    <section
      {...(live ? { role: "alert" as const } : {})}
      className={`light-pool mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-8 text-center ${className ?? ""}`}
    >
      <CircleAlert aria-hidden="true" className="size-8 text-ember" />
      <H className="text-2xl text-bone">{title}</H>
      {body ? <div className="measure text-base text-bone-dim">{body}</div> : null}
      {action ? <div className="mt-2 flex flex-wrap justify-center gap-3">{action}</div> : null}
    </section>
  );
}

export interface EmptyStateProps {
  title: string;
  body?: ReactNode;
  /** Decorative icon/illustration. Default: a small ghost. */
  icon?: ReactNode;
  action?: ReactNode;
  headingLevel?: 2 | 3;
  className?: string;
}

export function EmptyState({ title, body, icon, action, headingLevel = 2, className }: EmptyStateProps) {
  const H = `h${headingLevel}` as const;
  return (
    <section className={`mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-10 text-center ${className ?? ""}`}>
      <span aria-hidden="true" className="text-bone-dim">
        {icon ?? <Ghost className="size-10" strokeWidth={1.5} />}
      </span>
      <H className="text-2xl text-bone">{title}</H>
      {body ? <div className="measure text-base text-bone-dim">{body}</div> : null}
      {action ? <div className="mt-2 flex flex-wrap justify-center gap-3">{action}</div> : null}
    </section>
  );
}
