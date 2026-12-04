// POST /api/client-error [public] — client error reports (FR-OPS-006). The body has no free text (class name, bundle
// position, folded route, digest), so the error log stays free of personal data (FR-PRIV-006). Logged with this
// request's ID alongside the client's own id.
import { ClientErrorReport } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";

export const POST = route(
  {
    name: "client-error",
    auth: "public",
    body: ClientErrorReport,
    maxBytes: 1024,
    limits: ({ ip }) => [per.min(`client-error:ip:${ip}`, 20), per.day(`client-error:ip:${ip}`, 500)],
  },
  async (c) => {
    const rid = c.headers.get("X-Request-Id");
    const b = c.body;
    console.error(
      JSON.stringify({ rid, route: "client-error", clientRid: b.clientRid, kind: b.kind, errorClass: b.errorClass, where: b.where, page: b.page, digest: b.digest }),
    );
    return { ok: true };
  },
);
