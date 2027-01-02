// `check.unknown-name` (`refract check`; ADR 0011 decision 7 in part): component classes, `data-<prefix>-…` attributes and their literal values that an app's markup writes and no theme has. Utility classes are
// `value.utility-class-unknown`'s (unknown.ts), variables `check.unknown-variable`'s. A false report is worse than a missed one, so when a name may be the app's own, nothing is said:
//  - a class, or an attribute's name, is said only when it is one slip from a real one (see `slip`)
//  - a value is said when the attribute is an axis of the theme; of a mode or the brand (an app may write `system` there) only when it is one edit from a real value. A value is suggested only as a slip
//  - an on/off attribute takes any value as on, so only a slip of `false` (which turns it on) is said
//  - a name a file of the app selects (`.x`, `[data-x]`, `&-x`) is the app's own
//  - a name built from parts, a value that is filled in at run time, a comment: not read
//  - an empty prefix judges nothing
import { NOT_CODE, eachClassString, nameIn, nestedRoots, oneEdit, trimName } from "./unknown.js";

/** How many names one message lists. */
const LISTED = 10;

/** What the themes of a run have. `values`: per attribute, its values; `open`: a value far from all of them may be the app's own. */
export interface MarkupNames {
  /** Every class the builds know: never said. */
  classes: Set<string>;
  /** The classes a slip may be of: parts, structures, containers (the utility ones are `value.utility-class-unknown`'s). */
  near: Set<string>;
  attributes: Set<string>;
  values: Map<string, Set<string>>;
  open: Set<string>;
}

type Dict = Record<string, unknown>;
const dict = (v: unknown): Dict => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Dict) : {});

/** One theme as the check reads it: the manifest's text, the printed CSS, and the classes and axes of its models (an island has its own). */
export interface BuiltTheme {
  manifest?: string | undefined;
  css: readonly string[];
  classes: readonly string[];
  /** The attribute of each axis and its values. */
  axes: readonly (readonly [string, readonly string[]])[];
}

const SELECTED = /\[\s*(data-[\w-]+)\s*(?:[~|^$*]?=\s*\\?(?:"([^"\\\]]*)|'([^'\\\]]*)|([\w-]+)))?/g;

/** The names of every theme of the run. */
export function markupNames(themes: readonly BuiltTheme[], prefix: string): MarkupNames {
  const out: MarkupNames = { classes: new Set(), near: new Set(), attributes: new Set([`data-${prefix}-group`]), values: new Map(), open: new Set() };
  const lead = `${prefix}-`;
  const add = (attribute: unknown, values?: Iterable<unknown>, open = false): void => {
    if (typeof attribute !== "string") return;
    out.attributes.add(attribute);
    if (open) out.open.add(attribute);
    if (values === undefined) return;
    let set = out.values.get(attribute);
    if (set === undefined) out.values.set(attribute, (set = new Set()));
    for (const v of values) set.add(String(v));
    // an on/off attribute is written bare, as "true" or as "false"
    if (set.has("true")) set.add("false");
  };
  const near = (classes: unknown): void => {
    if (typeof classes !== "string") return;
    for (const c of classes.split(" "))
      if (c !== "") {
        out.classes.add(c);
        if (c.startsWith(lead)) out.near.add(c);
      }
  };
  const axes = (v: unknown): void => {
    for (const a of Object.values(dict(v)).map(dict)) {
      const values = (a["values"] ?? []) as unknown[];
      add(a["attribute"], values);
      for (const x of Object.values(dict(a["responsive"]))) add(x, values);
    }
  };
  /** A component part or a structure; a structure group holds them by name. */
  const carrier = (v: unknown): void => {
    const x = dict(v);
    if (x["anchor"] === undefined) return void Object.values(x).forEach(carrier);
    near(x["anchor"]);
    for (const c of String(x["className"] ?? "").split(" ")) out.classes.add(c);
    for (const a of (x["attributes"] ?? []) as string[]) out.attributes.add(a);
    axes(x["axes"]);
  };
  for (const t of themes) {
    const m = t.manifest === undefined ? {} : (JSON.parse(t.manifest) as Dict);
    for (const c of Object.values(dict(m["components"])).map(dict)) {
      Object.values(dict(c["parts"])).forEach(carrier);
      axes(c["axes"]);
    }
    for (const e of Object.values(dict(m["elements"])).map(dict)) axes(e["axes"]);
    Object.values(dict(m["structures"])).forEach(carrier);
    for (const c of Object.values(dict(m["containers"])).map(dict)) near(c["anchor"]);
    for (const x of Object.values(dict(m["modes"])).map(dict)) add(x["attribute"], x["values"] as unknown[], true);
    for (const s of Object.values(dict(m["scopes"])).map(dict)) {
      for (const [a, v] of Object.entries(dict(s["attributes"]))) add(a, [v], true);
      if (typeof s["class"] === "string") out.classes.add(s["class"]);
    }
    t.classes.forEach(near);
    for (const [a, values] of t.axes) add(a, values);
  }
  // what the CSS prints is real too; it adds a value to a set and makes none
  for (const { css } of themes)
    for (const text of css) {
      for (const m of text.matchAll(/\.(-?[_a-zA-Z](?:[\w-]|\\.)*)/g)) out.classes.add(m[1]!.replace(/\\(.)/g, "$1"));
      for (const m of text.matchAll(SELECTED)) {
        out.attributes.add(m[1]!);
        const value = m[2] ?? m[3] ?? m[4];
        if (value !== undefined) out.values.get(m[1]!)?.add(value);
      }
    }
  return out;
}

/**
 * Whether `a` is a slip of `b`: one edit, in a word long enough that the two are hardly two words. Never a plural, a number or a word more. Two letters swapped and a doubled letter count from 3 and 4 letters;
 * a letter changed, added or dropped from 5 (`cart` is no slip of `card`).
 */
export function slip(a: string, b: string): boolean {
  if (!oneEdit(a, b) || a === `${b}s` || b === `${a}s`) return false;
  const x = a.split("-");
  const y = b.split("-");
  // a hyphen left out or added: one word of the two
  if (x.length !== y.length) return x.join("") === y.join("") && a.length >= 8;
  const i = x.findIndex((w, n) => w !== y[n]);
  const u = x[i]!;
  const v = y[i]!;
  if (/\d/.test(u + v)) return false;
  const shortest = Math.min(u.length, v.length);
  if (u.length === v.length) return [...u].sort().join("") === [...v].sort().join("") ? shortest >= 3 : shortest >= 5;
  const [long, short] = u.length > v.length ? [u, v] : [v, u];
  const doubled = [...long].some((c, n) => c === long[n + 1] && long.slice(0, n) + long.slice(n + 1) === short);
  return shortest >= (doubled ? 3 : 5);
}

interface Attribute {
  name: string;
  /** The value, only when it is written out. */
  value?: string;
  at: number;
}

/** The template languages' own comments, which the class reader does not know: Twig and Jinja, Razor, ERB, Blade and Handlebars (`{{-- --}}`, `{{!-- --}}`, `{{! }}`), Liquid. */
const TEMPLATE_COMMENT = /\{#\s[\s\S]*?#\}|@\*[\s\S]*?\*@|<%#[\s\S]*?%>|\{\{!?--[\s\S]*?--\}\}|\{\{![\s\S]*?\}\}|\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g;
/** Comments as spaces, their line ends kept. `//` only where code may start a comment. */
const COMMENT = new RegExp(`${TEMPLATE_COMMENT.source}|${/<!--[\s\S]*?(?:-->|$)|(?<![\w"'=.*:/\\-])\/\*[\s\S]*?\*\/|(?<![^\s;{}(),])\/\/[^\n]*/.source}`, "g");
const blank = (text: string, comments: RegExp): string => text.replace(comments, (c) => c.replace(/[^\n]/g, " "));

const TAG = /<[a-zA-Z][\w.:-]*/g;
const NAME = /[^\s"'`<>/={}]+/y;
const SPACE = /\s*/y;
const BARE = /[^\s"'`<>={}]+/y;
const LITERAL = /^\s*(?:"([\w-]*)"|'([\w-]*)'|`([\w-]*)`|(true|false|\d+))\s*$/;
const DATA = /^(:|v-bind:|x-bind:|\?|\[attr\.)?(data-[\w-]+)\]?$/i;

/** Where the bracket that opens at `from` closes, the strings inside passed over; -1: it does not. */
function closing(text: string, from: number): number {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i]!;
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i;
    else if (c === '"' || c === "`" || (c === "'" && !/\w/.test(text[i - 1]!))) {
      for (i++; i < text.length && text[i] !== c && (c === "`" || text[i] !== "\n"); i++) if (text[i] === "\\") i++;
    }
  }
  return -1;
}

/** The `data-` attributes of every tag of a text (comments already blank). */
export function eachAttribute(text: string, visit: (a: Attribute) => void, offset = 0): void {
  const tag = new RegExp(TAG);
  const at = (re: RegExp, i: number): string => {
    re.lastIndex = i;
    return re.exec(text)?.[0] ?? "";
  };
  /** An expression in braces may hold tags of its own (`icon={<i />}`). */
  const inside = (from: number, to: number): void => eachAttribute(text.slice(from + 1, to), visit, offset + from + 1);
  while (tag.exec(text) !== null) {
    let i = tag.lastIndex;
    for (;;) {
      i += at(SPACE, i).length;
      if (text[i] === "/") i++;
      else if (text[i] === "{") {
        const end = closing(text, i);
        if (end < 0) break;
        inside(i, end);
        i = end + 1;
      } else {
        const name = at(NAME, i);
        if (name === "") break;
        const start = i;
        i += name.length;
        const data = DATA.exec(name);
        // `data-x-${n}`, `data-x{{ n }}`: built
        const whole = /^(?:[\s=/>]|$)/.test(text.slice(i, i + 1)) && !name.endsWith("-");
        let value: string | undefined;
        let j = i + at(SPACE, i).length;
        if (text[j] === "=") {
          j += 1 + at(SPACE, j + 1).length;
          const q = text[j];
          if (q === '"' || q === "'") {
            const end = text.indexOf(q, j + 1);
            if (end < 0) break;
            value = text.slice(j + 1, end);
            i = end + 1;
          } else if (q === "{") {
            const end = closing(text, j);
            if (end < 0) break;
            const literal = LITERAL.exec(text.slice(j + 1, end));
            value = literal?.slice(1).find((x) => x !== undefined);
            if (literal === null) inside(j, end);
            i = end + 1;
          } else {
            const bare = at(BARE, j);
            value = bare.replace(/\/$/, "");
            i = j + bare.length;
          }
        }
        if (data !== null && whole) visit({ name: data[2]!.toLowerCase(), ...(data[1] === undefined && value !== undefined && /^[\w-]+$/.test(value) && { value }), at: offset + start });
      }
    }
    tag.lastIndex = Math.max(tag.lastIndex, i);
  }
}

export interface MarkupProblem {
  file: string;
  line: number;
  problem: string;
  fix: string;
  names: { name: string; line: number; fix: string }[];
}

/** `already`: names another message of this run names. Generated and prose files are read only for what the app selects. */
export function markupProblems(files: Iterable<{ file: string; text: string }>, known: MarkupNames, prefix: string, already: ReadonlySet<string>): MarkupProblem[] {
  if (prefix === "") return [];
  const lead = `${prefix}-`;
  const data = `data-${prefix}-`;
  const names = nameIn(lead);
  const selected = new Set<string>();
  const roots = new Set<string>();
  /** `name` or `attribute=value` the app's files select. */
  const attributes = new Set<string>();
  const selector = new RegExp(`\\.(${lead.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\w-]+)`, "g");
  type Use = { name: string; line: number; fix: string; own: () => boolean };
  const uses = new Map<string, Use[]>();
  const nearest = (all: Iterable<string>, ok: (x: string) => boolean): string[] => [...all].filter(ok).slice(0, 3);

  for (const { file, text } of files) {
    if (NOT_CODE.test(file) || !text.includes(lead)) continue;
    for (const m of text.matchAll(selector)) selected.add(m[1]!);
    for (const m of text.matchAll(SELECTED)) {
      const value = m[2] ?? m[3] ?? m[4];
      attributes.add(m[1]!);
      if (value !== undefined) attributes.add(`${m[1]!}=${value}`);
    }
    const sheet = /\.(?:css|scss|sass|less|styl)$/i.test(file);
    if (/&[-_]/.test(text)) for (const r of nestedRoots(text, lead)) roots.add(r);
    if (sheet || /\.min\.\w+$|(?:^|\/)(?:dist|build|out|\.next)\//.test(file)) continue;
    const code = blank(text, COMMENT);
    // the class reader passes over a script's comments itself, and knows the strings they stand in
    const classes = blank(text, TEMPLATE_COMMENT);
    const found: Use[] = [];
    /** The line of a place. */
    let line = 1;
    let counted = 0;
    const lineAt = (i: number): number => {
      if (i < counted) [line, counted] = [1, 0];
      for (; counted < i; counted++) if (code.charCodeAt(counted) === 10) line++;
      return line;
    };
    eachClassString(file, classes, (s) => {
      if (s.asks) return;
      for (const m of s.body.matchAll(names)) {
        const name = trimName(m[0]);
        const end = m.index + m[0].length;
        // built from parts: `x-${size}`, `"x-" + size`
        if (/[-_:]$/.test(name) || s.body.startsWith("${", end) || (end === s.body.length && /^\s*\+/.test(classes.slice(s.after, s.after + 8)))) continue;
        if (name.includes(":") || known.classes.has(name) || already.has(name)) continue;
        const real = nearest(known.near, (c) => slip(name, c));
        if (real.length > 0) found.push({ name, line: s.lineAt(s.start + m.index), fix: `write ${real.join(" or ")}`, own: () => selected.has(name) || [...roots].some((r) => name.startsWith(r)) });
      }
    });
    if (code.includes(data))
      eachAttribute(code, ({ name, value, at }) => {
        if (!name.startsWith(data)) return;
        if (!known.attributes.has(name)) {
          const real = nearest(known.attributes, (a) => slip(name.slice(data.length), a.slice(data.length)));
          if (real.length > 0) found.push({ name, line: lineAt(at), fix: `write ${real.join(" or ")}`, own: () => attributes.has(name) });
          return;
        }
        const values = known.values.get(name);
        if (value === undefined || values === undefined || values.has(value)) return;
        const onOff = [...values].every((v) => v === "true" || v === "false");
        if (onOff ? !slip(value, "false") : known.open.has(name) && !(value.length >= 4 && [...values].some((v) => oneEdit(value, v)))) return;
        const close = onOff ? "false" : [...values].find((v) => slip(value, v));
        const rest = values.size - LISTED;
        const takes = `${name} takes ${[...values].slice(0, LISTED).join(", ")}${rest > 0 ? ` and ${rest} more` : ""}`;
        found.push({ name: `${name}="${value}"`, line: lineAt(at), fix: close === undefined ? takes : `write ${name}="${close}"`, own: () => attributes.has(`${name}=${value}`) });
      });
    if (found.length > 0) uses.set(file, found.sort((a, b) => a.line - b.line));
  }

  return [...uses].flatMap(([file, all]) => {
    // the app's own selectors are known once every file is read
    const wrong = all.filter((x) => !x.own());
    if (wrong.length === 0) return [];
    const shown = wrong.slice(0, LISTED);
    const fixes = [...new Set(shown.map((x) => x.name))].map((n) => shown.find((x) => x.name === n)!);
    return [
      {
        file,
        line: wrong[0]!.line,
        problem: `names no theme has: ${shown.map((x) => `${x.name} (line ${x.line})`).join(", ")}${wrong.length > LISTED ? ` and ${wrong.length - LISTED} more` : ""}`,
        fix: `${fixes.map((x) => (fixes.length > 1 ? `${x.name}: ${x.fix}` : x.fix)).join("; ")}; if the name is your own, select it in a stylesheet of yours`,
        names: wrong.map(({ name, line, fix }) => ({ name, line, fix })),
      },
    ];
  });
}
