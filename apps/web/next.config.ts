import type { NextConfig } from "next";

// Security headers (§15.7). The CSP (with a per-request nonce) is set in src/proxy.ts.
const securityHeaders = [
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
];

const config: NextConfig = {
  reactStrictMode: true,
  // Parallel local servers (UI overhaul agents, E2E) can each use their own build dir: NEXT_DIST_DIR=.next-a.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  agentRules: false,
  poweredByHeader: false,
  transpilePackages: [
    "@sd/contracts",
    "@sd/chain-core",
    "@sd/haunt-core",
    "@sd/games",
    "@sd/privacy",
    "@sd/copy",
    "@sd/chain-sim",
  ],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
      { source: "/tape/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      { source: "/fonts/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/og/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default config;
