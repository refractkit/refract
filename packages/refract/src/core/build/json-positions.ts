// JSON with positions (ADR 0002 open point, question 219; plan M1.T2.S9, review fixes 97b): a JSON theme, a JSON child or `extends` file and a JSON config are read here, so a
// message about them can say `file:line:col` beside its raw path. TS themes keep paths only (source maps are M4.4).
//
// Core stays fs-free: `parseJson(text, file)` takes the text and returns the data, a `locate` function and the messages (a syntax error, a duplicate key). Reading the file is
// the CLI's. No dependency: a small recursive scanner of standard JSON (no comments, no trailing commas, as `JSON.parse`), so the data is what `JSON.parse` gives (a duplicate
// key: the last one wins, as there, and a warning names the second; a `__proto__` key is a plain own key).
//
// Positions are kept as a tree that mirrors the data (one node per value: O(values) memory, no path strings), and a nest deeper than `MAX_DEPTH` is a syntax message.
// A position is a RANGE: `line`/`col` of the first character and `endLine`/`endCol` just after the last (a key's range is its quoted text, a value's its whole text).
// Lines and columns are 1-based; columns count UTF-16 code units, as editors do (VS Code, the LSP default), so an astral character is two columns. A line ends at LF, CRLF or a
// lone CR; a BOM at the start is skipped and not counted. A message carries the start only (`line`, `col`); the range is for tools that want to underline.
//
// Which position a message gets (`placeMessage`): the grammar knows whether a fault is about a key or about its value.
//   - a message about a KEY points at the key (its opening quote): the codes in `KEY_CODES` (an unknown key, a misspelt key, an old spelling of a key, a duplicate key);
//   - every other message points at the VALUE (its first character), and the root is the first character of the document;
//   - a path that is not in the file (a key that is missing, a `when[n]` the grammar expands to, a generated name) points at the nearest ancestor that is, at its key
//     (where the thing that lacks it is named); the root's is its value. The path may be spelled in any form `formatPath` can write.
import { CODES } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { formatPath } from "../schema/index.js";
import type { PathSegment } from "../schema/index.js";

export interface Range {
  /** 1-based. */
  line: number;
  /** 1-based, in UTF-16 code units. */
  col: number;
  /** The line and column just after the last character. */
  endLine: number;
  endCol: number;
}
/** The best range for a raw-theme path (C9): `kind` "key" prefers the key, "value" (the default) the value; a path the file does not hold gives its nearest ancestor's (see the header). */
export type Locator = (path: string, kind?: "key" | "value") => Range | undefined;

export interface ParsedJson {
  /** The data, as `JSON.parse` gives it; absent on a syntax error. */
  data?: unknown;
  /** A `shape.json-syntax` error (with `data` absent), or `shape.duplicate-key` warnings (with `data`); each at its position. */
  messages: Message[];
  locate: Locator;
}

/** The codes whose message is about a key, not its value. */
export const KEY_CODES: ReadonlySet<string> = new Set(["shape.unknown-key", "shape.near-key", "shape.old-spelling", "shape.duplicate-key"]);

const MAX_DEPTH = 64;
class Syntax extends Error {
  constructor(
    msg: string,
    readonly at: number,
  ) {
    super(msg);
  }
}
interface Node {
  key?: Range;
  value: Range;
  /** An object's children by key, a list's by index. */
  kids?: Map<string, Node> | Node[];
}

const show = (c: string | undefined): string => (c === undefined ? "the end of the text" : `${JSON.stringify(c)}`);
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const ESCAPES: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
const NONE: Locator = () => undefined;

/** Reads JSON text with positions. `file` goes on the messages. Never throws for a fault in the text. */
export function parseJson(text: string, file?: string): ParsedJson {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const starts = [0]; // the index of the first character of each line
  for (let i = 0; i < src.length; i++) {
    const c = src.charCodeAt(i);
    if (c === 10 || (c === 13 && src.charCodeAt(i + 1) !== 10)) starts.push(i + 1);
  }
  const at = (i: number): { line: number; col: number } => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= i) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo + 1, col: i - starts[lo]! + 1 };
  };
  const range = (from: number, to: number): Range => {
    const a = at(from);
    const b = at(to);
    return { line: a.line, col: a.col, endLine: b.line, endCol: b.col };
  };
  const messages: Message[] = [];

  let i = 0;
  const ws = (): void => {
    while (i < src.length) {
      const c = src.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13) i++;
      else break;
    }
  };
  const expect = (ch: string): void => {
    if (src[i] !== ch) throw new Syntax(`expected ${show(ch)}, found ${show(src[i])}`, i);
    i++;
  };
  const string = (): string => {
    expect('"');
    let out = "";
    let from = i;
    for (;;) {
      const c = src[i];
      if (c === undefined) throw new Syntax("the string is not closed", i);
      if (c === '"') {
        out += src.slice(from, i);
        i++;
        return out;
      }
      if (c < " ") throw new Syntax("a line break or control character inside a string (write it as an escape)", i);
      if (c === "\\") {
        out += src.slice(from, i);
        const e = src[i + 1];
        if (e === "u") {
          const hex = src.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new Syntax("\\u needs four hex digits", i);
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else if (e !== undefined && Object.prototype.hasOwnProperty.call(ESCAPES, e)) {
          out += ESCAPES[e];
          i += 2;
        } else throw new Syntax(`an escape ${e === undefined ? "with nothing after the backslash" : `\\${e}`} is not JSON`, i);
        from = i;
      } else i++;
    }
  };
  /** Reads one value; `path` is the segments so far (spelled only for a duplicate-key message). */
  const value = (path: PathSegment[], key: Range | undefined, depth: number): { data: unknown; node: Node } => {
    if (depth > MAX_DEPTH) throw new Syntax(`nested deeper than ${MAX_DEPTH} levels`, i);
    ws();
    const start = i;
    const c = src[i];
    const finish = (data: unknown, kids?: Node["kids"]): { data: unknown; node: Node } => ({ data, node: { ...(key && { key }), value: range(start, i), ...(kids && { kids }) } });
    if (c === "{") {
      i++;
      const o: Record<string, unknown> = {};
      const kids = new Map<string, Node>();
      ws();
      if (src[i] === "}") {
        i++;
        return finish(o, kids);
      }
      for (;;) {
        ws();
        if (src[i] !== '"') throw new Syntax(`expected a key (a string), found ${show(src[i])}`, i);
        const ks = i;
        const name = string();
        const kr = range(ks, i);
        ws();
        expect(":");
        const prior = kids.get(name);
        const v = value([...path, name], kr, depth + 1);
        if (prior !== undefined) {
          // the last copy wins, as in JSON.parse; the dropped copy's positions go with it (the map holds the kept one)
          messages.push({
            code: "shape.duplicate-key",
            level: CODES["shape.duplicate-key"].level,
            path: formatPath([...path, name]),
            problem: `the key ${JSON.stringify(name)} is written twice (the first, at line ${prior.key!.line}, is dropped)`,
            fix: "keep one of them",
            ...(file !== undefined && { file }),
            line: kr.line,
            col: kr.col,
          });
        }
        kids.set(name, v.node);
        Object.defineProperty(o, name, { value: v.data, enumerable: true, writable: true, configurable: true });
        ws();
        if (src[i] === ",") {
          i++;
          continue;
        }
        if (src[i] === "}") {
          i++;
          return finish(o, kids);
        }
        throw new Syntax(`expected "," or "}", found ${show(src[i])}`, i);
      }
    }
    if (c === "[") {
      i++;
      const a: unknown[] = [];
      const kids: Node[] = [];
      ws();
      if (src[i] === "]") {
        i++;
        return finish(a, kids);
      }
      for (;;) {
        const v = value([...path, a.length], undefined, depth + 1);
        a.push(v.data);
        kids.push(v.node);
        ws();
        if (src[i] === ",") {
          i++;
          continue;
        }
        if (src[i] === "]") {
          i++;
          return finish(a, kids);
        }
        throw new Syntax(`expected "," or "]", found ${show(src[i])}`, i);
      }
    }
    if (c === '"') {
      const s = string();
      return finish(s);
    }
    for (const [word, v] of [["true", true], ["false", false], ["null", null]] as const) {
      if (src.startsWith(word, i)) {
        i += word.length;
        return finish(v);
      }
    }
    NUMBER.lastIndex = i;
    const n = NUMBER.exec(src);
    if (n) {
      i += n[0].length;
      return finish(Number(n[0]));
    }
    throw new Syntax(`expected a value, found ${show(c)}`, i);
  };

  try {
    const root = value([], undefined, 0);
    ws();
    if (i < src.length) throw new Syntax(`expected the end of the text, found ${show(src[i])}`, i);
    return { data: root.data, messages, locate: locatorOf(root.node) };
  } catch (e) {
    if (!(e instanceof Syntax)) throw e;
    const p = at(Math.min(e.at, src.length));
    return {
      messages: [
        {
          code: "shape.json-syntax",
          level: CODES["shape.json-syntax"].level,
          path: "",
          problem: `not valid JSON: ${e.message}`,
          fix: "fix the JSON syntax at this position",
          ...(file !== undefined && { file }),
          line: p.line,
          col: p.col,
        },
      ],
      locate: NONE,
    };
  }
}

function locatorOf(root: Node): Locator {
  return (path, kind = "value") => {
    const segs = parsePath(path);
    let deepest = root;
    let depth = 0;
    for (const seg of segs) {
      const k = deepest.kids;
      const kid = k === undefined ? undefined : Array.isArray(k) ? k[Number(seg)] : k.get(String(seg));
      if (kid === undefined) break;
      deepest = kid;
      depth++;
    }
    if (depth === segs.length) return kind === "key" ? (deepest.key ?? deepest.value) : deepest.value;
    // not in the file: the nearest ancestor's key (the root's value)
    return deepest === root ? root.value : (deepest.key ?? deepest.value);
  };
}

/** The segments of a path spelled as `formatPath` does (a `[n]` is a list index, a `["…"]` a key with its escapes). */
export function parsePath(path: string): PathSegment[] {
  const out: PathSegment[] = [];
  let i = 0;
  while (i < path.length) {
    if (path[i] === ".") i++;
    if (path[i] === "[") {
      if (path[i + 1] === '"') {
        let j = i + 2;
        while (j < path.length && path[j] !== '"') j += path[j] === "\\" ? 2 : 1;
        out.push(JSON.parse(path.slice(i + 1, j + 1)) as string);
        i = j + 2;
      } else {
        const j = path.indexOf("]", i);
        out.push(Number(path.slice(i + 1, j)));
        i = j + 1;
      }
    } else {
      let j = i;
      while (j < path.length && path[j] !== "." && path[j] !== "[") j++;
      out.push(path.slice(i, j));
      i = j;
    }
  }
  return out;
}

/** The message with `line` and `col` from the locator (and `file`, when given); a message that has a `line` already is kept as it is. */
export function placeMessage(m: Message, locate: Locator, file?: string): Message {
  if (m.line !== undefined) return m;
  const r = locate(m.path, KEY_CODES.has(m.code) ? "key" : "value");
  if (r === undefined) return m;
  return { ...m, ...(file !== undefined && { file }), line: r.line, col: r.col };
}

/** The pass a code belongs to (C8): shape, then merge, then the model. */
const passOf = (code: string): number => (code.startsWith("shape.") ? 0 : code.startsWith("merge.") ? 1 : 2);

/**
 * Messages of the same file and the same pass that have a position, in `line:col` order, each group in the slots it already holds (C8: the key order of a parsed object puts
 * integer-like keys first, so the document order of a JSON file is its text order). Passes keep their order; messages without a position stay where they are.
 */
export function orderByPosition(messages: readonly Message[]): Message[] {
  const out = [...messages];
  const slots = new Map<string, number[]>();
  out.forEach((m, i) => {
    if (m.line === undefined || m.file === undefined) return;
    const k = `${passOf(m.code)}|${m.file}`;
    const s = slots.get(k);
    if (s) s.push(i);
    else slots.set(k, [i]);
  });
  for (const idx of slots.values()) {
    const sorted = idx.map((i) => messages[i]!).map((m, n) => ({ m, n })).sort((a, b) => a.m.line! - b.m.line! || (a.m.col ?? 0) - (b.m.col ?? 0) || a.n - b.n).map((x) => x.m);
    idx.forEach((slot, n) => (out[slot] = sorted[n]!));
  }
  return out;
}

const has = (v: unknown, path: readonly PathSegment[]): boolean => {
  let cur = v;
  for (const seg of path) {
    if (typeof cur !== "object" || cur === null || !Object.prototype.hasOwnProperty.call(cur, seg)) return false;
    cur = (cur as Record<string, unknown>)[seg];
  }
  return true;
};

/**
 * Which layer wrote a path: `own[i]` is what layer `i` wrote (the root first, as its file holds it), and the writer is the LAST layer that holds the path, so a child that
 * restates a parent's value is the one named (Q618). A path no layer holds (a key that is missing, a name the grammar generates) belongs to the last layer that holds its nearest
 * ancestor. The root is the last layer's.
 */
export function writerLayer(own: readonly unknown[], path: string): number {
  const segs = parsePath(path);
  for (let n = segs.length; n > 0; n--) {
    const prefix = segs.slice(0, n);
    for (let i = own.length - 1; i >= 0; i--) if (has(own[i], prefix)) return i;
  }
  return own.length - 1;
}
