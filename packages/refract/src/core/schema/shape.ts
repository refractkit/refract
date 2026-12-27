// The shape check (A0002.2): run a schema over a raw theme, return every fault as a message (conventions C1),
// ordered by the document position of its path (C8).
import { CODES } from "../messages/index.js";
import type { Code, Message } from "../messages/index.js";
import { checkSink, isPlain, show } from "./builder.js";
import type { AnyNode, Issue, IssueKind } from "./builder.js";
import { formatPath } from "./path.js";
import type { PathSegment } from "./path.js";

const KIND_CODE: Record<IssueKind, Code> = {
  type: "shape.wrong-form",
  literal: "shape.wrong-form",
  "no-branch": "shape.no-branch",
  missing: "shape.missing-key",
  "unknown-key": "shape.unknown-key",
  "near-key": "shape.near-key",
  range: "shape.out-of-range",
  pattern: "shape.pattern",
  reserved: "name.reserved",
  function: "shape.function-value",
  clash: "name.clash",
  retired: "shape.old-spelling",
};

const FN_FIX = "write a registered name with its parameters (a theme is plain data: JSON can hold it)";
const JSON_FIX = "a theme is plain JSON data: write a string, a number, true, false, null, a list or an object, or remove it";

interface Found {
  path: PathSegment[];
  code: Code;
  problem: string;
  fix: string;
}

/**
 * One walk of the whole theme, in document order (depth first, key insertion order, list items by index, holes
 * numbered too). It numbers every path, reports each value JSON cannot hold (once, not descending into it), and
 * builds a copy with those values cut to null so the schema never meets them (and cannot loop on a cycle).
 */
function walk(data: unknown): { pos: Map<string, number>; found: Found[]; clean: unknown } {
  const pos = new Map<string, number>();
  const found: Found[] = [];
  const bad = (path: PathSegment[], code: Code, problem: string, fix: string): null => {
    found.push({ path, code, problem, fix });
    return null;
  };
  const visit = (v: unknown, path: PathSegment[], ancestors: object[], inList: boolean): unknown => {
    pos.set(formatPath(path), pos.size);
    switch (typeof v) {
      case "function":
        return bad(path, "shape.function-value", "a function is not theme data", FN_FIX);
      case "bigint":
        return bad(path, "shape.not-json", `${String(v)}n is not JSON data`, JSON_FIX);
      case "symbol":
        return bad(path, "shape.not-json", `${v.toString()} is not JSON data`, JSON_FIX);
      case "number":
        return Number.isFinite(v) ? v : bad(path, "shape.not-json", `${String(v)} is not JSON data`, JSON_FIX);
      case "undefined":
        return inList ? bad(path, "shape.not-json", "undefined is not JSON data", JSON_FIX) : v;
      case "object": {
        if (v === null) return v;
        if (ancestors.includes(v)) return bad(path, "shape.not-json", "this value contains itself", JSON_FIX);
        if (!Array.isArray(v) && !isPlain(v)) return bad(path, "shape.not-json", `${show(v)} is not JSON data`, JSON_FIX);
        const chain = [...ancestors, v];
        if (Array.isArray(v)) {
          const out: unknown[] = new Array<unknown>(v.length);
          for (let i = 0; i < v.length; i++) {
            if (i in v) out[i] = visit(v[i], [...path, i], chain, true);
            else pos.set(formatPath([...path, i]), pos.size);
          }
          return out;
        }
        const entries: [string, unknown][] = [];
        for (const [k, x] of Object.entries(v)) entries.push([k, x === undefined ? x : visit(x, [...path, k], chain, false)]);
        return Object.fromEntries(entries);
      }
      default:
        return v;
    }
  };
  const clean = visit(data, [], [], false);
  return { pos, found, clean };
}

/** [position of the nearest existing path, 0 if it is the path itself, 1 if a missing child after its parent]. */
function sortKey(path: PathSegment[], pos: Map<string, number>): [number, number] {
  for (let n = path.length; n >= 0; n--) {
    const at = pos.get(formatPath(path.slice(0, n)));
    if (at !== undefined) return [at, n === path.length ? 0 : 1];
  }
  return [0, 1];
}

const under = (path: PathSegment[], root: PathSegment[]): boolean => root.length <= path.length && root.every((s, i) => path[i] === s);

export function checkShape(schema: AnyNode, data: unknown, opts?: { authored?: boolean }): Message[] {
  const { pos, found, clean } = walk(data);
  const issues = checkSink(schema.hints, opts?.authored);
  schema.check(clean, [], issues);
  const rows: { m: Message; key: [number, number]; order: number }[] = [];
  const add = (path: PathSegment[], code: Code, problem: string, fix: string | undefined, order: number, extra?: Pick<Issue, "edit" | "sources">): void => {
    const m: Message = { code, level: CODES[code].level, path: formatPath(path), problem };
    if (fix) m.fix = fix;
    if (extra?.edit) m.edit = extra.edit;
    if (extra?.sources) m.sources = extra.sources.map((s) => ({ path: formatPath(s) }));
    rows.push({ m, key: sortKey(path, pos), order });
  };
  found.forEach((f, i) => add(f.path, f.code, f.problem, f.fix, i - found.length));
  issues.forEach((issue, i) => {
    if (found.some((f) => under(issue.path, f.path))) return;
    add(issue.path, issue.code ?? KIND_CODE[issue.kind], issue.problem, issue.fix, i, issue);
  });
  rows.sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || (a.m.code < b.m.code ? -1 : a.m.code > b.m.code ? 1 : 0) || a.order - b.order);
  return rows.map((r) => r.m);
}
