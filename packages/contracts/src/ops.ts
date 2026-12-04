// Operations contracts. POST /api/client-error (FR-OPS-006): a client error report that carries no free text, so it
// cannot carry personal data. The server logs it with its own request ID. Addition: docs/spec-decisions.md #50.
import { z } from "zod";
import { Uuid } from "./common";

export const CLIENT_ERROR_KINDS = ["error", "unhandledrejection", "boundary"] as const;
export const ClientErrorReport = z.strictObject({
  kind: z.enum(CLIENT_ERROR_KINDS),
  /** The error's class name only (`TypeError`), never its message. */
  errorClass: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,39}$/),
  /** First stack frame as `<bundle file>:<line>:<col>`; null when unknown. */
  where: z
    .string()
    .regex(/^[A-Za-z0-9_.~@%+-]{1,120}:\d{1,7}:\d{1,7}$/)
    .nullable(),
  /** The route with every dynamic segment folded away: `/t/*`, `/u/*`, `/spread`. */
  page: z.string().regex(/^\/[a-z-]{0,30}(\/\*)?$/),
  /** Next.js server-error digest for boundary reports. */
  digest: z
    .string()
    .regex(/^[A-Za-z0-9]{1,40}$/)
    .nullable(),
  /** Client-side id, so one report can be found in the log. */
  clientRid: Uuid,
});
export type ClientErrorReport = z.infer<typeof ClientErrorReport>;
