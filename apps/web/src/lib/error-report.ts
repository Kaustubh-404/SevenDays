"use client";
// Client error reporting (FR-OPS-006). Sends the error's class name, its first bundle position, the route with every
// dynamic segment folded away and a client id. Never the message, the stack text or the URL: those can hold names,
// tokens or fragments. Goes through lib/api.ts, so the privacy scanner still sees it. At most 5 reports per page load,
// each distinct error once, and a failed report is never itself reported.
import type { ClientErrorReport } from "@sd/contracts";
import { api, newId } from "./api";

const MAX_PER_LOAD = 5;
const sent = new Set<string>();
let count = 0;
let installed = false;

/** `/t/AbC…` → `/t/*`; `/spread` → `/spread`; anything odd → `/`. */
export function foldPage(pathname: string): string {
  const [first = "", ...rest] = pathname.split("/").filter(Boolean);
  const seg = /^[a-z-]{1,30}$/.test(first) ? first : "";
  return `/${seg}${seg && rest.length ? "/*" : ""}`;
}

/** First stack frame as `<file>:<line>:<col>`, using only the bundle file's base name (no host, path or query). */
export function firstFrame(stack: string | undefined): string | null {
  if (!stack) return null;
  for (const line of stack.split("\n")) {
    const m = /([^/\s()?#]+?)(?:\?[^:\s()]*)?:(\d{1,7}):(\d{1,7})\)?\s*$/.exec(line.trim());
    if (m && /^[A-Za-z0-9_.~@%+-]{1,120}$/.test(m[1]!)) return `${m[1]}:${m[2]}:${m[3]}`;
  }
  return null;
}

function classOf(e: unknown): string {
  const n = e instanceof Error ? e.name : typeof e;
  return /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(n) ? n : "Error";
}

export function reportClientError(kind: ClientErrorReport["kind"], error: unknown, digest?: string | null): void {
  if (typeof window === "undefined" || count >= MAX_PER_LOAD) return;
  const where = firstFrame(error instanceof Error ? error.stack : undefined);
  const errorClass = classOf(error);
  const page = foldPage(window.location.pathname);
  const key = `${kind}|${errorClass}|${where}|${page}`;
  if (sent.has(key)) return;
  sent.add(key);
  count++;
  const safeDigest = digest && /^[A-Za-z0-9]{1,40}$/.test(digest) ? digest : null;
  const body: ClientErrorReport = { kind, errorClass, where, page, digest: safeDigest, clientRid: newId() };
  void api.post("/api/client-error", body, { auth: "none" }).catch(() => undefined);
}

/** Install once from the app shell. */
export function installErrorReporter(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (ev) => {
    // Resource load errors (img/script) have no `error`; they are not app errors.
    if (ev.error === undefined && !(ev instanceof ErrorEvent && ev.message)) return;
    reportClientError("error", ev.error ?? new Error("ScriptError"));
  });
  window.addEventListener("unhandledrejection", (ev) => reportClientError("unhandledrejection", ev.reason));
}
