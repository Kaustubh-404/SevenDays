import { NextResponse, type NextRequest } from "next/server";

// Per-request CSP nonce (§15.7) + a light per-instance limiter for link pages (60/min per IP, §15.6). Raw IPs are
// only held in memory for the current minute, never stored or logged.
const SUPA = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supaWs = SUPA.replace(/^http/, "ws");
const UMAMI = "https://cloud.umami.is";

// Previews may scale the limit for E2E from one runner IP (docs/spec-decisions.md #53); production never does.
const scaleRaw = Number(process.env.RATE_LIMIT_SCALE ?? "1");
const LINK_MAX =
  60 * (process.env.VERCEL_ENV !== "production" && Number.isInteger(scaleRaw) && scaleRaw >= 1 && scaleRaw <= 100 ? scaleRaw : 1);
const hits = new Map<string, { n: number; at: number }>();
function limited(ip: string): boolean {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.at > 60_000) {
    hits.set(ip, { n: 1, at: now });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  h.n++;
  return h.n > LINK_MAX;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (/^\/(t|r|g|h|s)\/[A-Za-z0-9_-]{1,40}\/?$/.test(pathname)) {
    const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "local";
    if (limited(ip)) return new NextResponse("Too much static. Try again in a bit.", { status: 429, headers: { "Retry-After": "60" } });
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${UMAMI}${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${SUPA}`,
    "media-src 'self' blob:",
    `connect-src 'self' ${SUPA} ${supaWs} ${UMAMI}`,
    "font-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|fonts|tape|og|icons|demo/|sw.js|calm-init.js|favicon.ico|manifest.webmanifest).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }, { type: "header", key: "purpose", value: "prefetch" }],
    },
  ],
};
