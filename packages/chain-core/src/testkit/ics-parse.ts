// A tiny RFC 5545 reader for tests: unfolds lines, splits properties and builds the component tree.

export type IcsProperty = { name: string; params: Record<string, string>; value: string };
export type IcsComponent = { name: string; props: IcsProperty[]; children: IcsComponent[] };

export function unfold(text: string): string[] {
  if (/\r(?!\n)|(?<!\r)\n/.test(text)) throw new Error("bare CR or LF (lines must end with CRLF)");
  if (!text.endsWith("\r\n")) throw new Error("file must end with CRLF");
  return text
    .slice(0, -2)
    .replace(/\r\n[ \t]/g, "")
    .split("\r\n");
}

export function parseProperty(line: string): IcsProperty {
  const colon = line.indexOf(":");
  if (colon < 0) throw new Error(`no colon in line: ${line}`);
  const [name = "", ...paramParts] = line.slice(0, colon).split(";");
  const params: Record<string, string> = {};
  for (const p of paramParts) {
    const eq = p.indexOf("=");
    params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1);
  }
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) };
}

export function parseIcs(text: string): IcsComponent {
  const stack: IcsComponent[] = [];
  let root: IcsComponent | null = null;
  for (const line of unfold(text)) {
    const prop = parseProperty(line);
    if (prop.name === "BEGIN") {
      const c: IcsComponent = { name: prop.value, props: [], children: [] };
      const parent = stack[stack.length - 1];
      if (parent) parent.children.push(c);
      else if (root === null) root = c;
      else throw new Error("more than one top-level component");
      stack.push(c);
    } else if (prop.name === "END") {
      const c = stack.pop();
      if (!c || c.name !== prop.value) throw new Error(`mismatched END:${prop.value}`);
    } else {
      const c = stack[stack.length - 1];
      if (!c) throw new Error(`property outside a component: ${line}`);
      c.props.push(prop);
    }
  }
  if (root === null || stack.length > 0) throw new Error("unterminated calendar");
  return root;
}

export const prop = (c: IcsComponent, name: string): IcsProperty | undefined =>
  c.props.find((p) => p.name === name);

export function unescapeText(v: string): string {
  return v.replace(/\\([\\;,nN])/g, (_m, ch: string) => (ch === "n" || ch === "N" ? "\n" : ch));
}

/** `YYYYMMDDTHHMMSSZ` → Date (UTC only). */
export function parseUtc(v: string): Date {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(v);
  if (!m) throw new Error(`not a UTC date-time: ${v}`);
  const [, y, mo, d, h, mi, s] = m.map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return new Date(Date.UTC(y, mo - 1, d, h, mi, s));
}

export function octets(line: string): number {
  return new TextEncoder().encode(line).byteLength;
}
