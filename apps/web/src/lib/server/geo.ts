import "server-only";
/** Coarse, opt-in location from edge headers only (§15.3). Never an IP. */
export function edgeGeo(req: Request): { city: string | null; country: string | null; tz: string | null } {
  const city = req.headers.get("x-vercel-ip-city");
  const country = req.headers.get("x-vercel-ip-country");
  const tz = req.headers.get("x-vercel-ip-timezone");
  return {
    city: city ? decodeURIComponent(city).slice(0, 60) : null,
    country: country ? country.slice(0, 2) : null,
    tz: tz ? tz.slice(0, 64) : null,
  };
}
