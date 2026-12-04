// Names and keys travel only in URL fragments (§15.4 layer 5, FR-PRIV-004, P-PRIV-c). Browsers never send the
// fragment to servers or preview crawlers, so `#f=` (the curser's display name) and `#k=` (a catch-up game key)
// stay between the two people. These builders make sure a value can't escape the fragment: path segments are
// percent-encoded (a stray "?" or "#" can't start a query or fragment) and fragment values are encoded too.

export interface LinkFragment {
  /** The sender's first name as typed locally (pass and candle links). */
  readonly f?: string | undefined;
  /** The end-to-end key of a catch-up game room. */
  readonly k?: string | undefined;
}

function encodePath(path: string): string {
  const segments = path.split("/").map((s) => encodeURIComponent(s));
  const joined = segments.join("/");
  return joined.startsWith("/") ? joined : `/${joined}`;
}

/** Replaces lone UTF-16 surrogates (which `encodeURIComponent` rejects) with U+FFFD. */
function wellFormed(s: string): string {
  return s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "�");
}

/** Builds `<origin><path>[#f=…&k=…]`. `origin` like "https://sevendays.example"; `path` like "/t/<token>". */
export function buildShareUrl(origin: string, path: string, fragment: LinkFragment = {}): string {
  const base = `${origin.replace(/\/+$/, "")}${encodePath(wellFormed(path))}`;
  const parts: string[] = [];
  if (fragment.f !== undefined && fragment.f !== "")
    parts.push(`f=${encodeURIComponent(wellFormed(fragment.f))}`);
  if (fragment.k !== undefined && fragment.k !== "")
    parts.push(`k=${encodeURIComponent(wellFormed(fragment.k))}`);
  return parts.length === 0 ? base : `${base}#${parts.join("&")}`;
}

/** Reads `f` and `k` from `location.hash` (with or without the leading "#"). Malformed escapes are kept raw. */
export function parseFragment(hash: string): LinkFragment {
  const out: { f?: string; k?: string } = {};
  for (const pair of hash.replace(/^#/, "").split("&")) {
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    const key = pair.slice(0, eq);
    let value = pair.slice(eq + 1);
    try {
      value = decodeURIComponent(value);
    } catch {
      /* keep raw */
    }
    if (key === "f" || key === "k") out[key] = value;
  }
  return out;
}

/** What a browser sends for `url`: the path and query, never the fragment. */
export function serverVisible(url: string): { readonly path: string; readonly query: string } {
  const u = new URL(url);
  return { path: u.pathname, query: u.search };
}

/** `url` without its fragment (what may be used as a request target). */
export function stripFragment(url: string): string {
  const i = url.indexOf("#");
  return i < 0 ? url : url.slice(0, i);
}
