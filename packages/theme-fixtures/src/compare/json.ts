export interface JsonDiff {
  path: string;
  kind: "missing" | "extra" | "changed";
  expected?: unknown;
  actual?: unknown;
}

export interface JsonCompareOptions {
  /** Where it returns true for an object's path ("" is the root), that object's key order must match. */
  keyOrder?: (path: string) => boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const IDENT = /^[A-Za-z_$][\w$]*$/;
const join = (path: string, k: string) => (IDENT.test(k) ? (path ? `${path}.${k}` : k) : `${path}[${JSON.stringify(k)}]`);

/** Compares two JSON values per path: key order ignored, array order kept. `missing` = in expected only. */
export function compareJson(
  expected: unknown,
  actual: unknown,
  options: JsonCompareOptions = {},
): { equal: boolean; diffs: JsonDiff[] } {
  const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
  const diffs: JsonDiff[] = [];
  const walk = (e: unknown, a: unknown, path: string) => {
    if (isObj(e) && isObj(a)) {
      if (options.keyOrder?.(path)) {
        const ek = Object.keys(e);
        const ak = Object.keys(a);
        if (ek.length === ak.length && ek.every((k) => own(a, k)) && ek.join("\0") !== ak.join("\0")) {
          diffs.push({ path, kind: "changed", expected: ek, actual: ak });
        }
      }
      for (const k of Object.keys(e)) {
        if (!own(a, k)) diffs.push({ path: join(path, k), kind: "missing", expected: e[k] });
        else walk(e[k], a[k], join(path, k));
      }
      for (const k of Object.keys(a)) if (!own(e, k)) diffs.push({ path: join(path, k), kind: "extra", actual: a[k] });
    } else if (Array.isArray(e) && Array.isArray(a)) {
      const len = Math.max(e.length, a.length);
      for (let i = 0; i < len; i++) {
        const p = `${path}[${i}]`;
        if (i >= a.length) diffs.push({ path: p, kind: "missing", expected: e[i] });
        else if (i >= e.length) diffs.push({ path: p, kind: "extra", actual: a[i] });
        else walk(e[i], a[i], p);
      }
    } else if (!Object.is(e, a)) {
      diffs.push({ path, kind: "changed", expected: e, actual: a });
    }
  };
  walk(expected, actual, "");
  return { equal: diffs.length === 0, diffs };
}

/** Throws an Error listing every diff when the two values differ. */
export function assertJsonEqual(expected: unknown, actual: unknown, options?: JsonCompareOptions): void {
  const r = compareJson(expected, actual, options);
  if (r.equal) return;
  const line = (d: JsonDiff) =>
    `  ${d.kind} ${d.path || "(root)"}` +
    (d.kind !== "extra" ? ` expected ${JSON.stringify(d.expected)}` : "") +
    (d.kind !== "missing" ? ` actual ${JSON.stringify(d.actual)}` : "");
  throw new Error(`JSON differs (${r.diffs.length}):\n` + r.diffs.map(line).join("\n"));
}
