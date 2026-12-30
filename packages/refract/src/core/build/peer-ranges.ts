// The version ranges of `AdapterSpec.peers` (docs/output-interface-0.2.md): the overlap of several, without a semver library. A range is alternatives joined by `||`, each a list of comparators (`^` `~` `>=` `>` `<=` `<`, a bare or partial
// version, `18.x`, `*`) that all hold. Prereleases, hyphen ranges, tags and `workspace:` are not read: they have no meaning in a published range, or none this can compare.
type Version = readonly [number, number, number];
/** `from` inclusive, `to` exclusive. */
interface Span { from: Version; to: Version }
const END: Version = [Infinity, 0, 0];
const less = (a: Version, b: Version): boolean => { const i = a.findIndex((x, k) => x !== b[k]); return i >= 0 && a[i]! < b[i]!; };

function comparator(text: string): Span | undefined {
  const m = /^(\^|~|>=|<=|>|<|=)?(\d+|[*x])(?:\.(\d+|[*x]))?(?:\.(\d+|[*x]))?$/.exec(text);
  if (m === null) return undefined;
  const given = m.slice(2, 5).map((x) => (x === undefined || !/\d/.test(x) ? undefined : Number(x)));
  // how many numbers are written before the first `x`
  const n = [...given, undefined].indexOf(undefined);
  if (given.slice(n).some((x) => x !== undefined)) return undefined;
  const from = [0, 1, 2].map((i) => (i < n ? given[i]! : 0)) as unknown as Version;
  /** The first version past the ones that share the numbers up to `i`. */
  const past = (i: number): Version => (i < 0 ? END : ([0, 1, 2].map((k) => (k < i ? from[k]! : k === i ? from[k]! + 1 : 0)) as unknown as Version));
  const all: Span = { from: [0, 0, 0], to: END };
  switch (m[1]) {
    case ">=": return { from, to: END };
    case ">": return n === 0 ? { from: END, to: END } : { from: past(n - 1), to: END };
    case "<": return { ...all, to: from };
    case "<=": return { ...all, to: past(n - 1) };
    case "~": return { from, to: past(Math.min(n - 1, 1)) };
    // the first number that is not 0, or the last one written
    case "^": { const i = from.findIndex((x) => x > 0); return { from, to: past(i < 0 ? n - 1 : i) }; }
    default: return { from, to: past(n - 1) };
  }
}
const both = (a: Span, b: Span): Span[] => {
  const s = { from: less(a.from, b.from) ? b.from : a.from, to: less(a.to, b.to) ? a.to : b.to };
  return less(s.from, s.to) ? [s] : [];
};
/** The spans of a range; undefined when it is not one this reads. */
export function spansOf(range: string): Span[] | undefined {
  const out: Span[] = [];
  for (const part of range.split("||")) {
    const list = part.replace(/([<>=^~])\s+/g, "$1").trim().split(/\s+/).map(comparator);
    if (list.includes(undefined)) return undefined;
    out.push(...(list as Span[]).reduce<Span[]>((acc, c) => acc.flatMap((s) => both(s, c)), [{ from: [0, 0, 0], to: END }]));
  }
  return out;
}
const text = ({ from, to }: Span): string => {
  const f = from.join(".");
  if (to === END) return less([0, 0, 0], from) ? `>=${f}` : "*";
  const same = (r: string): boolean => { const t = comparator(r)!.to; return !less(t, to) && !less(to, t); };
  return same(f) ? f : same(`^${f}`) ? `^${f}` : same(`~${f}`) ? `~${f}` : less([0, 0, 0], from) ? `>=${f} <${to.join(".")}` : `<${to.join(".")}`;
};
/** The versions both ranges take, as a range; undefined when there are none. */
export function overlap(a: string, b: string): string | undefined {
  if (a === b) return a;
  const spans = spansOf(a)!.flatMap((x) => spansOf(b)!.flatMap((y) => both(x, y)));
  const inside = (x: Span, y: Span): boolean => !less(x.from, y.from) && !less(y.to, x.to);
  // one that another holds says nothing; of two equal ones the first stays
  const kept = spans.filter((x, i) => !spans.some((y, k) => k !== i && inside(x, y) && (!inside(y, x) || k < i)));
  return kept.length === 0 ? undefined : kept.sort((x, y) => (less(x.from, y.from) ? -1 : 1)).map(text).join(" || ");
}
