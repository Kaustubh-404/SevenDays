import "server-only";
import { createHash, createHmac } from "node:crypto";
import { env } from "./env";

/** Raw IPs are never stored. Rate-limit keys use sha256(ip || daily salt); the salt is derived, never persisted. */
export function clientIpHash(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") ?? "";
  const ip = (fwd.split(",")[0] ?? "").trim() || req.headers.get("x-real-ip") || "0.0.0.0";
  const day = new Date().toISOString().slice(0, 10);
  const salt = createHmac("sha256", env().LINK_TOKEN_SECRET).update(`ip-salt:${day}`).digest("hex");
  return createHash("sha256").update(ip + salt).digest("hex").slice(0, 32);
}
