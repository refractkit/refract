// An app on 0.1's styled-components output (M2.3, ADR 0009 decision 5, ADR 0010 decision 3): each usage of 0.1's `theme`, recipes, `media`, `scheme`, colour functions, `GlobalStyle` and `styled.d.ts`, with the 0.2
// line that replaces it, its names computed from the written theme's maps. The scan reads a file here for the places (`styledFile`); the run with no scan lists the same words as one table (`styledTable`).
// The names are the styled module's (docs/adapters/styled-components/reference.md). The file is read as text, not parsed: what cannot be told is said to have no line.
import type { Stmt } from "./app-imports.js";
import { parseColour, toOklch } from "./colour.js";
import { byText } from "./path.js";
import type { AxisClass, Dict, ReportItem } from "./types.js";

/** Where the app imports the written output from: a css instance listed too means `theme.css` is linked and no `GlobalStyle` is rendered. */
export interface Modules {
  styled: string;
  css?: string;
  /** With more than one styled-components instance: each one's module, by the folder 0.1 wrote it to (absolute, `/`). */
  folders?: readonly { abs: string; styled: string; name: string }[];
}

export interface StyledFacts {
  modules: Modules;
  /** 0.2's token paths, as the trial build printed them. */
  tokens: readonly string[];
  /** The trial build's components and their parts. */
  components: Record<string, Record<string, string>>;
  /** The written theme. */
  raw: Dict;
  /** The 0.1 raw theme: which recipes it had. */
  old: unknown;
  axisClasses: readonly AxisClass[];
  /** The components and parts the drafted axis map guessed (`components.card`). */
  guessed?: readonly string[];
}

/** What the scan knows of one app file. */
export interface AppFile {
  stmts: readonly Stmt[];
  /** A JavaScript file: no `import type`. */
  js: boolean;
  /** The file has an import of 0.1's CSS, whose own item names `theme.css`. */
  linksCss: boolean;
  modules: Modules;
}

const obj = (v: unknown): Dict => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Dict) : {});
const words = (s: string): string[] => s.split(/[^a-zA-Z0-9]+/).filter(Boolean);
/** 0.1's identifiers (its `camelJoin`): `components`, `dropdownMenu`, `item` -> `componentsDropdownMenuItem`. */
const oldName = (segments: readonly string[]): string => {
  const w = segments.flatMap(words);
  const s = w.map((x, i) => (i === 0 ? x[0]!.toLowerCase() : x[0]!.toUpperCase()) + x.slice(1)).join("");
  return /^\d/.test(s) ? `_${s}` : s;
};
/** 0.2's export names: `dropdown-menu` -> `dropdownMenu`. */
const camel = (s: string): string => s.replace(/[-_]+([a-z0-9])/gi, (_, c: string) => c.toUpperCase()).replace(/^[A-Z]/, (c) => c.toLowerCase());
const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const sameName = (a: string, b: string): boolean => camel(a).toLowerCase() === camel(b).toLowerCase();
const IDENT = /^[A-Za-z_$][\w$]*$/;
const member = (k: string): string => (IDENT.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`);
const DOMAINS = "colors|typography|layout|effects|borders|animation|globals|breakpoints|containers|units";
const UNITLESS = /^(?:fontWeight|lineHeight|opacity|zIndex)$/;

/** The token a 0.1 theme key names (`colors`, `brandText` -> `vars.colors.brand.text`), and what a JS reader needs to know of it. */
interface Token {
  path: string;
  /** `.colors.brand.base`: what follows `vars` or `theme`. */
  access: string;
  /** A unitless number in 0.1's object, a string in 0.2's. */
  number: boolean;
}

function tokenMap(f: StyledFacts): Map<string, Token> {
  const paths = new Set(f.tokens);
  const out = new Map<string, Token>();
  for (const path of f.tokens) {
    const [domain, ...rest] = path.split(".");
    if (domain === undefined || rest.length === 0) continue;
    const group = [...paths].some((p) => p.startsWith(`${path}.`));
    let value: unknown = f.raw;
    for (const s of path.split(".")) value = obj(value)[s];
    if (typeof value === "object" && value !== null) value = obj(value)["base"];
    out.set(`${domain}.${oldName(rest)}`.toLowerCase(), { path, access: `.${domain}${rest.map(member).join("")}${group ? ".base" : ""}`, number: UNITLESS.test(rest[0]!) && typeof value === "number" });
  }
  return out;
}

/** The lightness (0-100) of a colour token at the defaults, when the theme writes it as a literal. */
function lightness(f: StyledFacts, path: string): number | undefined {
  let value: unknown = f.raw;
  for (const s of path.split(".")) value = obj(value)[s];
  if (typeof value === "object" && value !== null && !Array.isArray(value)) value = obj(value)["base"];
  const c = parseColour(value);
  return c === undefined ? undefined : toOklch(c.rgb).L;
}

// ---- recipes

/** The values of an axis as the theme writes them: a map of values, a list, or `{ values, part }`. */
const valuesOf = (axis: unknown): string[] => {
  const list = Array.isArray(axis) ? axis : Array.isArray(obj(axis)["values"]) ? (obj(axis)["values"] as unknown[]) : Object.keys(obj(axis)).filter((v) => !v.startsWith("$"));
  return list.map(String);
};

/** What a 0.1 recipe is in 0.2: a fragment (and, for a component, the component and its props), a preset, or nothing. */
export interface Recipe {
  /** The 0.1 export (`componentsButtonsPrimary`) and barrel address (`components.buttons.primary`). */
  old: string;
  address: readonly [string, string, string];
  /** The interpolation's expression: `buttonStyles.root({ kind: "soft" })`. */
  fragment?: string;
  /** What it imports. */
  needs?: string;
  component?: { name: string; props: string };
  why?: string;
  /** Where it came from a guess of the axis map: the guess's path. */
  guess?: string;
}

function recipeList(f: StyledFacts): Recipe[] {
  const out: Recipe[] = [];
  const old = obj(f.old);
  const written = obj(f.raw["components"]);
  for (const sub of ["colors", "typography", "layout", "effects", "borders", "animation", "components"]) {
    for (const [group, recipes] of Object.entries(obj(obj(old[sub])["recipes"]))) {
      const names = Object.entries(obj(recipes)).flatMap(([k, v]): [string, string, string?][] => [[k, k], ...Object.keys(obj(obj(v)["variants"])).map((x): [string, string, string] => [`${k}-${x}`, k, x])]);
      for (const [variant, base, delta] of names) {
        const address = [sub, group, variant] as const;
        const r: Recipe = { old: oldName(address), address };
        out.push(r);
        if (sub === "typography") {
          const hit = Object.keys(obj(obj(obj(f.raw["typography"])["mixins"])[group])).find((n) => sameName(n, variant));
          if (hit === undefined) r.why = "the written theme has no typography preset of that name";
          else Object.assign(r, { fragment: `mixins.typography(${JSON.stringify(`${group}.${hit}`)})`, needs: "mixins" });
        } else if (sub !== "components") r.why = `0.2 exports no styles for a ${sub} recipe (it is a mixin a part uses, in ${sub}.mixins): write its declarations with vars`;
        else {
          component(f, written, r, group, variant, base, delta);
          const guess = (f.guessed ?? []).find((g) => {
            const [top, name] = g.split(".");
            return top === "components" && name !== undefined && sameName(name, group);
          });
          if (guess !== undefined) r.guess = `components.${guess.split(".")[1]!}`;
        }
      }
    }
  }
  return out;
}

/** 0.1's recipe constants. */
export const recipeNames = (f: StyledFacts): string[] => recipeList(f).map((r) => r.old);

function component(f: StyledFacts, written: Dict, r: Recipe, group: string, variant: string, base: string, delta?: string): void {
  const grouped = f.axisClasses.find((g) => sameName(g.was?.component ?? g.component, group) && sameName(g.was?.recipe ?? g.recipe, variant));
  const key = grouped?.component ?? Object.keys(f.components).find((k) => sameName(k, group));
  if (key === undefined) return void (r.why = "the written theme has no component of that name");
  const parts = Object.keys(f.components[key] ?? {});
  const axes = obj(obj(written[key])["axes"]);
  // a recipe named as a root (root, base, the component's name) or the component's only one is its root
  const rooted = parts.includes("root") && (/^(?:root|base)$/.test(variant) || sameName(variant, group) || (parts.length === 1 && Object.keys(obj(obj(obj(obj(f.old)["components"])["recipes"])[group])).length === 1));
  let part = grouped?.part ?? parts.find((p) => sameName(p, variant)) ?? (rooted ? "root" : undefined);
  const prop: [string, string | true] | undefined = grouped === undefined ? undefined : [grouped.axis, grouped.value];
  /** The axis (and value) a name is: the one axis of the component that has it, or of several the one named after `head` (`cell-kind`), else the one that belongs to no single part. */
  const valueOf = (name: string, head?: string): [string, string] | undefined => {
    const hits = Object.entries(axes).flatMap(([axis, values]) => valuesOf(values).filter((v) => sameName(v, name)).map((v): [string, string] => [axis, v]));
    const named = hits.filter(([a]) => head !== undefined && a.startsWith(`${head}-`));
    const shared = hits.filter(([a]) => obj(axes[a])["$part"] === undefined && obj(axes[a])["part"] === undefined);
    return [hits, named, shared].find((x) => x.length === 1)?.[0];
  };
  /** An on/off axis of that name. */
  const onOff = (name: string): [string, true] | undefined => {
    const axis = Object.keys(axes).find((x) => sameName(x, name) && valuesOf(axes[x]).includes("true"));
    return axis === undefined ? undefined : [axis, true];
  };
  const props: [string, string | true][] = prop === undefined ? [] : [prop];
  if (part === undefined && prop === undefined) {
    const own = valueOf(variant) ?? onOff(variant);
    if (own !== undefined) {
      part = "root";
      props.push(own);
    } else {
      // two names in one (`count` with `variants.lg`, `item-flush`): the part or an axis value, then a value of another axis or an on/off one
      const pieces = variant.split("-");
      const splits: [string, string][] = [...(delta === undefined ? [] : [[base, delta] as [string, string]]), ...pieces.slice(1).map((_, k): [string, string] => [pieces.slice(0, k + 1).join("-"), pieces.slice(k + 1).join("-")])];
      for (const [head, tail] of splits) {
        const added = valueOf(tail, head) ?? onOff(tail);
        const from = valueOf(head);
        const at = parts.find((p) => sameName(p, head)) ?? (/^(?:root|base)$/.test(head) || sameName(head, group) || from !== undefined ? parts.find((p) => p === "root") : undefined);
        if (added === undefined || at === undefined || (from !== undefined && from[0] === added[0])) continue;
        part = at;
        props.push(...(from !== undefined && !parts.some((p) => sameName(p, head)) ? [from] : []), added);
        break;
      }
    }
  }
  if (part === undefined) return void (r.why = `the written component ${key} has no part and no axis value of that name`);
  const isOn = (v: string | true): boolean => v === true || v === "true";
  const given = props.length === 0 ? "" : `{ ${props.map(([a, v]) => `${IDENT.test(a) ? a : JSON.stringify(a)}: ${isOn(v) ? "true" : JSON.stringify(v)}`).join(", ")} }`;
  const styles = `${camel(key)}Styles`;
  r.fragment = `${styles}${member(camel(part))}(${given})`;
  r.needs = styles;
  const jsx = props.map(([a, v]) => (isOn(v) ? ` ${a}` : ` ${a}="${v}"`)).join("");
  const instance = obj(obj(obj(written[key])["parts"])[part])["instance"];
  if (typeof instance === "string") r.component = { name: upper(camel(instance)), props: ` instance="${camel(key)}.${camel(part)}"${jsx}` };
  else {
    const element = obj(parts.length === 1 && obj(written[key])["parts"] === undefined ? written[key] : obj(obj(written[key])["parts"])[part])["element"];
    r.component = { name: `${upper(camel(key))}${part === "root" ? "" : upper(camel(part))}`, props: `${jsx}\u0000${typeof element === "string" ? element : "div"}` };
  }
}

/** `<Button as="button" kind="soft">`: `as` only where the part's element is another. */
const rendered = (c: { name: string; props: string }, name: string, tag: string): string => {
  const [props = "", element] = c.props.split("\u0000");
  return `<${name}${element === undefined || element === tag ? "" : ` as="${tag}"`}${props}>`;
};

// ---- reading a file

/** The source with comments, string contents and template text blanked (same length), and each `${ }` of a template with whether its template has a tag. */
export function lex(text: string): { code: string; interps: { from: number; to: number; tagged: boolean }[] } {
  const code = text.split("");
  const interps: { from: number; to: number; tagged: boolean }[] = [];
  const blank = (from: number, to: number): void => {
    for (let i = from; i < to; i++) if (code[i] !== "\n") code[i] = " ";
  };
  const stack: ({ template: true; tagged: boolean } | { template: false; depth: number; from: number; tagged: boolean })[] = [];
  for (let i = 0; i < text.length; i++) {
    const top = stack[stack.length - 1];
    const c = text[i]!;
    if (top?.template === true) {
      if (c === "\\") blank(i, i++ + 2);
      else if (c === "`") stack.pop();
      else if (c === "$" && text[i + 1] === "{") stack.push({ template: false, depth: 0, from: ++i + 1, tagged: top.tagged });
      else blank(i, i + 1);
    } else if (c === "/" && text[i + 1] === "/") {
      const end = text.indexOf("\n", i);
      blank(i, end === -1 ? text.length : end);
      i = (end === -1 ? text.length : end) - 1;
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      blank(i, end === -1 ? text.length : end + 2);
      i = end === -1 ? text.length : end + 1;
    } else if (c === '"' || c === "'") {
      // a quote with no partner on its line is JSX text (an apostrophe)
      let k = i + 1;
      while (k < text.length && text[k] !== c && text[k] !== "\n") k += text[k] === "\\" ? 2 : 1;
      if (text[k] === c) {
        blank(i + 1, k);
        i = k;
      }
    } else if (c === "`") stack.push({ template: true, tagged: /[\w$)\]>]$/.test(text.slice(Math.max(0, i - 40), i).trimEnd()) && !/(?<![\w$.])(?:return|case|typeof|await|yield)\s*$/.test(text.slice(0, i)) });
    else if (top?.template === false) {
      if (c === "{") top.depth++;
      else if (c === "}") {
        if (top.depth === 0) {
          interps.push({ from: top.from, to: i, tagged: top.tagged });
          stack.pop();
        } else top.depth--;
      }
    }
  }
  return { code: code.join(""), interps };
}

/** Where the lines of the last text asked for start: one file is asked about many times in a row. */
let lines: { text: string; starts: number[] } = { text: "", starts: [0] };
export const lineOf = (text: string, index: number): number => {
  if (lines.text !== text) {
    const starts = [0];
    for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) starts.push(i + 1);
    lines = { text, starts };
  }
  let from = 0;
  let to = lines.starts.length;
  while (to - from > 1) {
    const mid = (from + to) >> 1;
    if (lines.starts[mid]! <= index) from = mid;
    else to = mid;
  }
  return from + 1;
};

export interface StyledHit {
  /** The call-site row's id (`css-recipe`, `theme-media`, `theme-token`, ...). */
  id: string;
  line: number;
  snippet: string;
  now: string;
}

interface Edit {
  from: number;
  to: number;
  id: string;
  text?: string;
  /** Said when there is no line. */
  why?: string;
  note?: string;
}

/** The end of the bracket that opens at `open`. */
const closing = (code: string, open: number): number => {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if ("([{".includes(code[i]!)) depth++;
    else if (")]}".includes(code[i]!) && --depth === 0) return i;
  }
  return -1;
};
/** The argument ranges of a call, split at its top-level commas. */
function argRanges(code: string, open: number, close: number): [number, number][] {
  const out: [number, number][] = [];
  let depth = 0;
  let from = open + 1;
  for (let i = open + 1; i < close; i++) {
    if ("([{".includes(code[i]!)) depth++;
    else if (")]}".includes(code[i]!)) depth--;
    else if (code[i] === "," && depth === 0) {
      out.push([from, i]);
      from = i + 1;
    }
  }
  if (code.slice(from, close).trim() !== "") out.push([from, close]);
  return out;
}

const NONE_MODES = "0.2's theme has no `modes` object: vars follows the mode by itself, and a rule of your own for a mode goes in mode.theme.dark";

// ---- what a name in a file is

interface Bound {
  kind: "theme" | "domain" | "props" | "other";
  /** Of a theme: the imported literal object (else the provider's, typed by `default-theme`). */
  imported?: boolean;
  domain?: string;
}
interface Scope {
  from: number;
  to: number;
  binds: Map<string, Bound>;
}

/** The index of the bracket that `close` closes. */
const opening = (code: string, close: number): number => {
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    if (")]}".includes(code[i]!)) depth++;
    else if ("([{".includes(code[i]!) && --depth === 0) return i;
  }
  return -1;
};
/** The nearest bracket still open at `at`. */
const enclosing = (code: string, at: number): number => {
  let depth = 0;
  for (let i = at - 1; i >= 0; i--) {
    if (")]}".includes(code[i]!)) depth++;
    else if ("([{".includes(code[i]!) && depth-- === 0) return i;
  }
  return -1;
};
/** Where an arrow's expression body ends. */
function expressionEnd(code: string, from: number): number {
  let depth = 0;
  for (let i = from; i < code.length; i++) {
    const c = code[i]!;
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) {
      if (depth-- === 0) return i;
    } else if (depth === 0 && (c === "," || c === ";" || (c === "\n" && /^\s*(?:const|let|var|export|function|import)\b/.test(code.slice(i + 1, i + 40))))) return i;
  }
  return code.length;
}

interface Pattern {
  binds: Map<string, Bound>;
  /** Names taken from the theme in a way that is not followed, and where the pattern stands. */
  lost: string[];
  at?: [number, number];
}
/** A `{ … }` parameter pattern: `theme`, `theme: t`, `theme: { layout, colors: c }`. */
function pattern(code: string, from: number, to: number, domains: ReadonlySet<string>): Pattern {
  const out: Pattern = { binds: new Map(), lost: [] };
  for (const [a, b] of argRanges(code, from, to)) {
    const prop = code.slice(a, b).trim();
    const nested = /^theme\s*:\s*\{/.exec(prop);
    if (nested !== null) {
      const open = a + code.slice(a, b).indexOf("{");
      for (const [c, d] of argRanges(code, open, closing(code, open))) {
        const inner = code.slice(c, d).trim();
        const m = /^([\w$]+)(?:\s*:\s*([\w$]+))?$/.exec(inner);
        if (m !== null && domains.has(m[1]!)) out.binds.set(m[2] ?? m[1]!, { kind: "domain", domain: m[1]! });
        else {
          out.lost.push(...[...inner.replace(/=.*$/s, "").matchAll(/([\w$]+)(?!\s*:)(?![\w$])/g)].map((x) => x[1]!));
          out.at = [from, to + 1];
        }
      }
      continue;
    }
    const m = /^(\.\.\.)?([\w$]+)(?:\s*:\s*([\w$]+))?/.exec(prop);
    if (m === null) continue;
    const local = m[3] ?? m[2]!;
    out.binds.set(local, m[1] !== undefined ? { kind: "props" } : m[2] === "theme" ? { kind: "theme" } : { kind: "other" });
  }
  return out;
}

interface Functions {
  scopes: Scope[];
  /** The parameter lists: a name there is bound, not read. */
  heads: [number, number][];
  lost: { at: [number, number]; names: string[] }[];
}
function functions(code: string, domains: ReadonlySet<string>): Functions {
  const out: Functions = { scopes: [], heads: [], lost: [] };
  const add = (from: number, to: number, end: number, single?: string): void => {
    const binds = new Map<string, Bound>();
    const one = (a: number, b: number): void => {
      const lead = a + (code.slice(a, b).length - code.slice(a, b).trimStart().length);
      if (code[lead] === "{") {
        const close = closing(code, lead);
        const p = pattern(code, lead, close, domains);
        for (const [k, v] of p.binds) binds.set(k, v);
        if (p.at !== undefined) out.lost.push({ at: p.at, names: p.lost });
        return;
      }
      const name = /^(?:\.\.\.)?([\w$]+)/.exec(code.slice(lead, b))?.[1];
      if (name !== undefined) binds.set(name, { kind: name === "theme" ? "theme" : "props" });
    };
    if (single !== undefined) binds.set(single, { kind: single === "theme" ? "theme" : "props" });
    else for (const [a, b] of argRanges(code, from, to)) one(a, b);
    out.heads.push([from, to + 1]);
    out.scopes.push({ from, to: end, binds });
  };
  for (const m of code.matchAll(/=>/g)) {
    const before = code.slice(0, m.index).trimEnd();
    const typed = /\)\s*:\s*[\w$<>[\]| .&]+$/.exec(before);
    const close = before.endsWith(")") ? before.length - 1 : typed !== null ? typed.index : -1;
    let body = m.index! + 2;
    while (/\s/.test(code[body] ?? "")) body++;
    const end = code[body] === "{" ? closing(code, body) + 1 : expressionEnd(code, body);
    if (close !== -1) {
      const open = opening(code, close);
      if (open !== -1) add(open, close, end);
      continue;
    }
    const name = /(?<![\w$.])([\w$]+)$/.exec(before);
    if (name !== null) add(name.index, before.length - 1, end, name[1]!);
  }
  for (const m of code.matchAll(/(?<![\w$.])function\b\s*\*?\s*[\w$]*\s*(?:<[^>()]*>)?\s*\(/g)) {
    const open = m.index! + m[0].length - 1;
    const close = closing(code, open);
    const brace = close === -1 ? -1 : code.indexOf("{", close);
    if (brace !== -1) add(open, close, closing(code, brace) + 1);
  }
  return out;
}

const escapeName = (s: string): string => s.replace(/\$/g, "\\$");
/** Not a property of something else (a spread is not one). */
const START = String.raw`(?<![\w$])(?<![\w$)\]?]\.)`;
const alternatives = (names: readonly string[]): string => (names.length === 0 ? "(?!)" : [...new Set(names)].sort((a, b) => b.length - a.length).join("|"));
const KEYWORDS = /^(?:return|typeof|await|yield|of|in|case|new|void|delete|throw|else|do|instanceof|extends|satisfies|as|keyof|default)$/;

/** A token read: `recv.colors.brand`, or `layout.spacingSm` of a name the pattern took. */
interface Read {
  from: number;
  to: number;
  /** What stays of it in JavaScript: the receiver up to the domain, as written. */
  head: string;
  domain: string;
  written: string;
  imported: boolean;
  /** The imported name the receiver is, when it is one. */
  name?: string;
}

/** Every usage of 0.1's styled output in one app file, as the lines that replace it; a read with no line is listed. */
export function styledFile(text: string, app: AppFile, f: StyledFacts): StyledHit[] {
  const { code, interps } = lex(text);
  const stmts = app.stmts;
  const imports = stmts.filter((s) => s.kind === "import");
  if (stmts.length === 0 && !/\b(?:from\s*|require\(\s*)["']styled-components["']/.test(text) && !new RegExp(String.raw`\.theme\??\.(?:${DOMAINS}|media|scheme|modes|recipes)\b`).test(code)) return [];
  const tokens = tokenMap(f);
  const recipes = recipeList(f);
  const byName = new Map(recipes.map((r) => [r.old, r] as const));
  const domains = new Set([...tokens.values()].map((t) => t.path.split(".")[0]!));

  const bound = new Map(imports.flatMap((s) => s.old.map((o) => [o.local, o.name] as const)));
  const spaces = new Map(imports.flatMap((s) => (s.namespace === undefined ? [] : [[s.namespace.local, s.namespace.members] as const])));
  const localsOf = (name: string): string[] => [...bound].filter(([, v]) => v === name).map(([k]) => escapeName(k));
  /** `ns.member` where the member is 0.1's `name`. */
  const spaceRefs = (name: string): string[] =>
    [...spaces].flatMap(([ns, members]) => (members === undefined ? [String.raw`${escapeName(ns)}\??\.${name}`] : [...members].filter(([, v]) => v === name).map(([k]) => String.raw`${escapeName(ns)}\??\.${escapeName(k)}`)));
  const memberOf = (ns: string, member: string): string | undefined => (spaces.get(ns) === undefined ? member : spaces.get(ns)!.get(member));

  // ---- styled-components' own ways to the theme
  const fromSc = [...text.matchAll(/(?<![\w$.])import\s+(?:type\s+)?([^;'"]*?)\s*\bfrom\s*["']styled-components["']/g)].map((m) => m[1]!).join(",");
  const scName = (name: string): string => new RegExp(String.raw`(?<![\w$])${name}\s+as\s+([\w$]+)`).exec(fromSc)?.[1] ?? name;
  /** `useTheme` of another library (Emotion, MUI) gives that library's theme. */
  const otherHook = scName("useTheme") === "useTheme" && [...text.matchAll(/(?<![\w$.])import\s+([^;'"]*?)\s*\bfrom\s*["']([^"'\n]+)["']/g)].some((m) => m[2] !== "styled-components" && !/^[.@~#]\/|^\.\./.test(m[2]!) && /(?<![\w$])useTheme(?![\w$])(?!\s+as\b)/.test(m[1]!));
  const hook = String.raw`(?:${otherHook ? "$^" : escapeName(scName("useTheme"))}\(\s*\)|(?<![\w$])(?:React\.)?(?:useContext|use)\(\s*${escapeName(scName("ThemeContext"))}\s*\))`;

  const fns = functions(code, domains);
  const heads: [number, number][] = [...fns.heads];
  /** A theme imported from somewhere else is the app's own object, not 0.1's. */
  const foreign = !bound.has("theme") && /(?<![\w$.])import\s+(?:type\s+)?[^;'"]*?(?<![\w$])theme(?![\w$])(?!\s+as\b)[^;'"]*?\bfrom/.test(code);
  const interpAt = (at: number) => interps.filter((i) => at >= i.from && at < i.to).sort((a, b) => b.from - a.from)[0];

  const resolveName = (name: string, at: number): Bound | undefined => {
    let best: { from: number; bound: Bound } | undefined;
    for (const s of fns.scopes) {
      const b = at >= s.from && at < s.to ? s.binds.get(name) : undefined;
      if (b !== undefined && (best === undefined || s.from >= best.from)) best = { from: s.from, bound: b };
    }
    if (best !== undefined) return best.bound;
    if (bound.has(name)) return bound.get(name) === "theme" ? { kind: "theme", imported: true } : { kind: "other" };
    return name === "theme" && !foreign ? { kind: "theme" } : undefined;
  };
  /** What a receiver is, when it is the theme. */
  const root = (recv: string, at: number): { imported: boolean } | undefined => {
    if (/\($|\)$/.test(recv)) return { imported: false };
    const parts = recv.split(/\??\./);
    if (parts.length === 1) {
      const b = resolveName(recv, at);
      if (b?.kind !== "theme") return undefined;
      // beside a theme of the app's own, a bare `theme` is the provider's only as a prop of a template
      if (foreign && recv === "theme" && b.imported !== true && interpAt(at) === undefined) return undefined;
      return { imported: b.imported === true };
    }
    if (parts.length === 2 && spaces.has(parts[0]!)) return memberOf(parts[0]!, parts[1]!) === "theme" ? { imported: true } : undefined;
    return /^(?:mode|vars)$/.test(parts[0]!) || parts[parts.length - 1] !== "theme" ? undefined : { imported: false };
  };

  // ---- `const t = props.theme`, `const t = useTheme()`: another name of the theme, to the end of its block
  const aliases: string[] = [];
  const declared: [number, number][] = [];
  const alias = (name: string, from: number, b: Bound): void => {
    const open = enclosing(code, from);
    fns.scopes.push({ from, to: open === -1 ? code.length : closing(code, open), binds: new Map([[name, b]]) });
    aliases.push(escapeName(name));
  };
  for (const m of code.matchAll(/(?<![\w$.])(?:const|let|var)\s+([\w$]+)(?:\s*:[^=;\n]+)?\s*=\s*/g)) {
    const rest = code.slice(m.index! + m[0].length);
    const value = new RegExp(String.raw`^(${hook}|(?:[\w$]+\??\.)*[\w$]+)\s*(?=;|\n|$)`).exec(rest)?.[1];
    heads.push([m.index!, m.index! + m[0].length]);
    const own = value === undefined ? undefined : root(value, m.index! + m[0].length);
    if (own !== undefined) {
      alias(m[1]!, m.index!, { kind: "theme", imported: own.imported });
      declared.push([m.index! + m[0].length, m.index! + m[0].length + value!.length]);
    }
    else if (m[1] === "theme") alias(m[1]!, m.index!, { kind: "other" });
  }
  for (const m of code.matchAll(/(?<![\w$.])(?:const|let|var)\s*\{/g)) {
    const open = m.index! + m[0].length - 1;
    const close = closing(code, open);
    if (close !== -1 && /^\s*=\s*(?:this\.)?props\b/.test(code.slice(close + 1))) {
      for (const [k, v] of pattern(code, open, close, domains).binds) if (v.kind === "theme" || v.kind === "domain") alias(k, m.index!, v);
      heads.push([open, close + 1]);
    }
  }
  // the render prop of a theme consumer
  const consumer = new RegExp(String.raw`<(?:${escapeName(scName("ThemeContext"))}\.Consumer|${escapeName(scName("ThemeConsumer"))})\b[^>]*>\s*\{\s*\(?\s*([\w$]+)`, "g");
  for (const m of code.matchAll(consumer)) {
    const at = m.index! + m[0].length;
    for (const s of fns.scopes) if (s.from >= at - m[1]!.length - 1 && s.from <= at && s.binds.has(m[1]!)) s.binds.set(m[1]!, { kind: "theme" });
    aliases.push(escapeName(m[1]!));
  }

  // a render prop that takes the theme apart
  const apart = new RegExp(consumer.source.replace(String.raw`\(?\s*([\w$]+)`, String.raw`\(\s*\{`), "g");
  for (const m of code.matchAll(apart)) {
    const open = m.index! + m[0].length - 1;
    const close = closing(code, open);
    if (close !== -1) fns.lost.push({ at: [open, close + 1], names: [...code.slice(open + 1, close).matchAll(/([\w$]+)(?![\w$])(?!\s*:)/g)].map((x) => x[1]!) });
  }

  const named = (kind: Bound["kind"]): string[] => fns.scopes.flatMap((s) => [...s.binds].filter(([, b]) => b.kind === kind).map(([k]) => escapeName(k)));
  const themeNames = ["theme", ...localsOf("theme"), ...aliases, ...named("theme")];
  const domainNames = named("domain");
  /** Every way the theme object is written here. */
  const R = String.raw`${START}(?:${[...spaceRefs("theme"), hook].join("|")}|(?:[\w$]+\??\.)*?(?:${alternatives(themeNames)})(?![\w$]))`;

  const inHead = (at: number): boolean => heads.some(([a, b]) => at >= a && at < b);
  const KEY = String.raw`(\??\.[\w$]+|\[\s*(["'])[^"'\]]*\4\s*\]|\[[^\]\n]*\])?`;
  const reads: Read[] = [];
  for (const m of code.matchAll(new RegExp(String.raw`(${R})(\??\.(${DOMAINS}))(?![\w$])${KEY.replace("\\4", "\\5")}`, "g"))) {
    const own = root(text.slice(m.index!, m.index! + m[1]!.length), m.index!);
    if (own === undefined) continue;
    const head = text.slice(m.index!, m.index! + m[1]!.length + m[2]!.length);
    const to = m.index! + m[0].length;
    reads.push({ from: m.index!, to, head, domain: m[3]!, written: text.slice(m.index! + head.length, to), imported: own.imported, ...(own.imported && bound.get(m[1]!) === "theme" && { name: m[1]! }) });
  }
  if (domainNames.length > 0)
    for (const m of code.matchAll(new RegExp(String.raw`${START}(${alternatives(domainNames)})(?![\w$])${KEY.replace("\\4", "\\3")}`, "g"))) {
      const b = resolveName(m[1]!, m.index!);
      if (b?.kind !== "domain" || inHead(m.index!)) continue;
      const to = m.index! + m[0].length;
      reads.push({ from: m.index!, to, head: m[1]!, domain: b.domain!, written: text.slice(m.index! + m[1]!.length, to), imported: false });
    }

  const edits: Edit[] = [];
  const needs = new Set<string>();
  /** Reads that stay as they are written. */
  const same: [number, number][] = [...declared];
  let typed = false;
  let sheet = false;

  /** A name the module exports, as this file can import it: under another one where the file declares it itself. */
  const renamed = new Map<string, string>();
  const use = (name: string): string => {
    needs.add(name);
    if (!renamed.has(name)) renamed.set(name, new RegExp(String.raw`(?<![\w$.])(?:const|let|var|function|class|interface|type|enum)\s+${name}(?![\w$])`).test(code) ? `refract${upper(name)}` : name);
    return renamed.get(name)!;
  };

  /** Whether the text around an interpolation makes one word of it, or a string, a `url()` or a query, where CSS reads no `var()`: `${colour}80`, `-${space}`, `"${colour}"`, `@media (width >= ${size})`. */
  const glued = (i: { from: number; to: number }): boolean => {
    if (/[\w#%-]/.test(text[i.from - 3] ?? "") || /[\w%-]/.test(text[i.to + 1] ?? "")) return true;
    const before = text.slice(Math.max(0, i.from - 2002), i.from - 2).replace(/\$\{[^{}]*\}/g, "x").replace(/^[^]*`/, "");
    const row = before.slice(before.lastIndexOf("\n") + 1).replace(/\/\*.*?\*\//g, "");
    const quotes = (q: string): boolean => row.split(q).length % 2 === 0;
    return quotes('"') || quotes("'") || /url\([^)]*$/.test(row) || /@(?:media|container|supports|import)\b[^{;]*$/.test(before);
  };

  /** Whether a value standing at `from..to` is CSS text there, so that a `var(…)` does as well as the literal. */
  const inCss = (from: number, to: number): boolean => {
    const i = interpAt(from);
    if (i === undefined || !i.tagged || glued(i)) return false;
    const before = code.slice(i.from, from).trimEnd().replace(/=>$/, "");
    const after = code.slice(to, i.to).trimStart();
    return !/(?:[-+*/%(,[<>]|=)$/.test(before) && !/^(?:[-+*/%[<>]|\?(?![?.])|\.[\w$]+\s*\(|[=!]=)/.test(after);
  };

  const keyOf = (written: string): string | undefined => {
    const m = /^\??\.([\w$]+)$|^\[\s*(["'])(.*)\2\s*\]$/.exec(written);
    return m === null ? undefined : (m[1] ?? m[3]!);
  };
  const tokenOf = (r: Read): Token | undefined => {
    const key = keyOf(r.written);
    return key === undefined ? undefined : tokens.get(`${r.domain}.${key}`.toLowerCase());
  };
  /** The read in 0.2, or why it has no line. */
  const line = (r: Read, css: boolean): { text: string } | { why: string } => {
    if (r.written === "") return { why: `vars.${r.domain} and theme.${r.domain} are trees by the theme's own paths, not 0.1's flat keys: name each token` };
    if (keyOf(r.written) === undefined) return { why: "a name made at run time: 0.2's keys are the theme's own paths (colors.brand.text), so map your names to them" };
    const t = tokenOf(r);
    if (t === undefined && r.domain === "breakpoints") return { why: "0.2 has no breakpoint tokens: use media.up(name), down, only or between, or write the width" };
    if (t === undefined) return { why: "the written theme has no token of that name (0.1 generated tones and derived values that 0.2 prints only when written)" };
    if (css) return { text: `${use("vars")}${t.access}` };
    if (!r.imported) typed = true;
    else if (r.name === "theme") use("theme");
    // the head as written, with its own `?.`; the domain is part of it unless the name is the domain itself
    // through a namespace import, which goes: the module's own `theme`
    const via = /^([\w$]+)\??\.([\w$]+)/.exec(r.head);
    const head = via !== null && spaces.has(via[1]!) ? `${use("theme")}${r.head.slice(via[0].length)}` : r.name === "theme" ? r.head.replace(/^theme/, use("theme")) : r.head;
    const next = `${head}${t.access.slice(r.domain.length + 1)}`;
    return { text: t.number && !/(?:Number|String)\s*\($/.test(code.slice(0, r.from).trimEnd()) ? `Number(${next})` : next };
  };

  let missed = false;
  /** The text of `from..to` with every read inside it replaced (an argument of a colour function). */
  const translate = (from: number, to: number, css: boolean): string => {
    let out = "";
    let done = from;
    for (const r of reads.filter((x) => x.from >= from && x.to <= to).sort((a, b) => a.from - b.from)) {
      const next = line(r, css);
      if ("why" in next) {
        missed = true;
        continue;
      }
      out += text.slice(done, r.from) + next.text;
      done = r.to;
    }
    return out + text.slice(done, to);
  };

  const inStmt = (at: number): boolean => stmts.some((s) => at >= s.from && at < s.to);
  const covered = (at: number): boolean => edits.some((e) => at >= e.from && at < e.to) || inStmt(at);
  const add = (e: Edit): void => {
    if (!covered(e.from)) edits.push(e);
  };
  const each = (re: RegExp, fn: (m: RegExpMatchArray & { index: number }) => void): void => {
    for (const m of code.matchAll(re)) if (!covered(m.index!) && !inHead(m.index!)) fn(m as RegExpMatchArray & { index: number });
  };
  /** Whether `name` at `at` is still 0.1's import and not a parameter or a local of the same name. */
  const imported = (name: string, at: number): boolean => !fns.scopes.some((s) => at >= s.from && at < s.to && s.binds.has(name));
  /** A match of `ROOT.member` or of a name of 0.1's: whether it is one. */
  const ours = (written: string, member: string, at: number): boolean => {
    const via = new RegExp(String.raw`^([\s\S]+?)\??\.${member}$`).exec(written);
    if (via !== null && !(spaces.has(via[1]!) && memberOf(via[1]!, member) === member)) return root(via[1]!, at) !== undefined;
    return imported(written.split(/\??\./)[0]!, at);
  };
  /** `theme.member`, `ns.member` and the names imported as it. */
  const memberRe = (member: string): string => String.raw`${START}(?:(?:${R.slice(START.length)})\??\.${member}|${[...spaceRefs(member), alternatives(localsOf(member))].join("|")})(?![\w$])`;

  // ---- the colour functions of color-math (first: a call holds token reads)
  const FUNCTIONS = ["lighten", "darken", "alpha"];
  const math = FUNCTIONS.flatMap((n) => [...localsOf(n), ...spaceRefs(n)].map((l) => [l, n] as const));
  const colourCall = new RegExp(String.raw`${START}((?:${R.slice(START.length)})\??\.(?:lighten|darken|alpha)|(?:${alternatives(math.map(([l]) => l))})(?![\w$]))\s*\(`, "g");
  const fnOf = (callee: string): string => bound.get(callee) ?? callee.split(".").pop()!;
  const call = (m: RegExpMatchArray & { index: number }, css: boolean): string | undefined => {
    const open = m.index + m[0].length - 1;
    const close = closing(code, open);
    const args = close === -1 ? [] : argRanges(code, open, close);
    if (args.length < 2) return undefined;
    const fn = fnOf(m[1]!);
    const colour = expression(args[0]![0], args[0]![1], css);
    const amount = translate(args[1]![0], args[1]![1], false).trim();
    const n = /^\d+(?:\.\d+)?$/.test(amount) ? Number(amount) : undefined;
    if (fn === "alpha") return `${use("alpha")}(${colour}, ${n === undefined ? `(${amount}) / 100` : String(Number((n / 100).toFixed(4)))})`;
    // the share of white or black that gives the same lightness at the defaults
    const token = reads.find((r) => r.from >= args[0]![0] && r.to <= args[0]![1]);
    const t = token === undefined ? undefined : tokenOf(token);
    const literal = /^\s*(["'])([^"']*)\1\s*$/.exec(text.slice(args[0]![0], args[0]![1]))?.[2];
    const parsed = literal === undefined ? undefined : parseColour(literal);
    const L = parsed !== undefined ? toOklch(parsed.rgb).L : t === undefined ? undefined : lightness(f, t.path);
    const room = L === undefined ? 100 : fn === "lighten" ? 100 - L : L;
    const keep = n === undefined ? `(100 - (${amount})) + "%"` : `"${Math.max(0, Math.round(100 - (100 * n) / Math.max(room, n, 1)))}%"`;
    return `${use("mix")}(${colour}, "${fn === "lighten" ? "white" : "black"}", ${keep})`;
  };
  const expression = (from: number, to: number, css: boolean): string => {
    const nested = [...code.slice(0, to).matchAll(colourCall)].find((m) => m.index! >= from);
    if (nested === undefined) return translate(from, to, css).trim();
    const end = closing(code, nested.index! + nested[0].length - 1);
    const inner = call(nested as RegExpMatchArray & { index: number }, css);
    return inner === undefined || end === -1 ? translate(from, to, css).trim() : `${translate(from, nested.index!, css)}${inner}${translate(end + 1, to, css)}`.trim();
  };
  each(colourCall, (m) => {
    if (!ours(m[1]!, fnOf(m[1]!), m.index)) return;
    const end = closing(code, m.index + m[0].length - 1);
    missed = false;
    const before = new Set(needs);
    const next = call(m, interpAt(m.index)?.tagged === true);
    if (next === undefined || end === -1) return;
    if (missed) {
      for (const n of needs) if (!before.has(n)) needs.delete(n);
      return add({ from: m.index, to: end + 1, id: "color-math", why: "its colour is not one token of the written theme: write mix() or alpha() on the variable you mean" });
    }
    add({ from: m.index, to: end + 1, id: "color-math", text: next, note: fnOf(m[1]!) === "alpha" ? "alpha takes 0 to 1 where 0.1 took 0 to 100" : "not the same colour: mix() blends towards white or black in oklch, so the chroma falls with it, where 0.1 moved the lightness alone" });
  });
  for (const [local, name] of bound)
    if (/^(?:setL|rotateHue|complement|adjust|rgbToOklch|oklchToRgb|toHexColor|toOklchColor|convertHexToRGB|convertRgbToHex)$/.test(name))
      each(new RegExp(String.raw`${START}${escapeName(local)}(?![\w$])`, "g"), (m) => add({ from: m.index, to: m.index + local.length, id: "color-math", why: "the styled module has no such colour function (it has alpha and mix)" }));

  // ---- media
  const breakpoints = Object.entries(obj(f.raw["breakpoints"])).map(([k, v]) => [k, Number.parseFloat(String(v))] as const).sort((a, b) => a[1] - b[1]);
  const media = (kind: string, a: string, b?: string): { text?: string; why?: string } => {
    const k = breakpoints.findIndex(([n]) => n === a);
    const helper = (s: string): { text: string } => ({ text: `${use("media")}.${s}` });
    // 0.1's query of a width from 0, and of "below the next" at the last breakpoint, was none at all
    const bare = { text: "css" };
    if (k === -1) return { why: `the written theme has no breakpoint ${a}` };
    if (kind === "min") return helper(`up(${JSON.stringify(a)})`);
    if (kind === "exact") return helper(`only(${JSON.stringify(a)})`);
    if (kind === "max") return breakpoints[k + 1] === undefined ? bare : helper(`down(${JSON.stringify(breakpoints[k + 1]![0])})`);
    return b === undefined || !breakpoints.some(([n]) => n === b) ? { why: `the written theme has no breakpoint ${b ?? ""}` } : helper(`between(${JSON.stringify(a)}, ${JSON.stringify(b)})`);
  };
  /** `.query`: 0.1's string began with `@media`, 0.2's is the condition alone. */
  const query = (from: number, to: number, helper: string): void => {
    const i = interpAt(from);
    const note = "0.1's .query began with @media and 0.2's is the condition alone";
    if (i !== undefined && text.slice(i.from, i.to).trim() === text.slice(from, to)) return add({ from: i.from - 2, to: i.to + 1, id: "theme-media", text: `@media \${${helper}.query}`, note });
    const sum = `"@media " + ${helper}.query`;
    add({ from, to, id: "theme-media", text: /^\s*(?:\??\.|\[)/.test(code.slice(to)) ? `(${sum})` : sum, note });
  };
  const mediaRe = new RegExp(String.raw`(${memberRe("media")})(?:\??\.([\w$]+)\??\.(min|max|exact)(?![\w$])|\??\.(min|max|between|exact)\s*\()?`, "g");
  each(mediaRe, (m) => {
    if (!ours(m[1]!, "media", m.index)) return;
    let end = m.index + m[0].length;
    const q = (): RegExpExecArray | null => /^\??\.query(?![\w$])/.exec(code.slice(end));
    const said = (next: { text?: string; why?: string }): void => {
      const tail = q();
      if (tail === null) return add({ from: m.index, to: end, id: "theme-media", ...next, ...(next.text === "css" && { note: "0.1 printed no query there, so the block applies always" }) });
      if (next.text !== undefined && next.text !== "css") return query(m.index, end + tail[0].length, next.text);
      add({ from: m.index, to: end + tail[0].length, id: "theme-media", why: next.why ?? "0.1 had no query there" });
    };
    if (m[4] !== undefined) {
      const close = closing(code, end - 1);
      if (close === -1) return;
      const given = argRanges(code, end - 1, close).map(([a, b]) => text.slice(a, b).trim());
      end = close + 1;
      const names = given.map((x) => /^(["'])(.*)\1$/.exec(x)?.[2]);
      const count = m[4] === "between" ? 2 : 1;
      if (given.length > count) return add({ from: m.index, to: end, id: "theme-media", why: "0.2's media helpers take no orientation: write the query with css" });
      if (names.some((x) => x === undefined)) return add({ from: m.index, to: end, id: "theme-media", why: "the breakpoint is not written here as a name: media.up(name), down, only and between take one" });
      return said(media(m[4], names[0]!, names[1]));
    }
    if (m[2] === undefined) return add({ from: m.index, to: end, id: "theme-media", why: "0.2's media is not a map of breakpoints: call media.up(name), only, down or between" });
    said(media(m[3]!, m[2]));
  });

  // ---- scheme and modes
  each(new RegExp(String.raw`(${memberRe("scheme")})(?:\??\.(dark|light)(?![\w$]))?(\??\.query)?`, "g"), (m) => {
    if (!ours(m[1]!, "scheme", m.index)) return;
    add({ from: m.index, to: m.index + m[0].length, id: "theme-scheme", ...(m[2] !== undefined && m[3] === undefined ? { text: `${use("mode")}.theme.${m[2]}`, note: "it follows data-<prefix>-theme as well as the OS, and beats the plain declarations of a styled() template" } : { why: m[3] === undefined ? "0.2 has no scheme object: mode.theme.dark and mode.theme.light wrap a block" : "mode.theme.dark and mode.theme.light wrap a block; a mode tag has no .query" }) });
  });
  each(new RegExp(String.raw`(${R})\??\.modes(?![\w$])(?:\??\.[\w$]+|\[[^\]\n]*\])*`, "g"), (m) => {
    if (root(m[1]!, m.index) !== undefined) add({ from: m.index, to: m.index + m[0].length, id: "theme-modes", why: NONE_MODES });
  });

  // ---- recipes
  const byAddress = (path: string): Recipe | undefined => recipes.find((r) => r.address.join(".") === path);
  const exportLists = [...code.matchAll(/(?<![\w$.])export\s*(?:type\s*)?\{[^{}]*\}/g)].map((m) => [m.index!, m.index! + m[0].length] as const);
  const recipe = (from: number, to: number, r: Recipe | undefined): void => {
    if (r?.fragment === undefined) return add({ from, to, id: "css-recipe", why: r?.why ?? "it is not one recipe of the 0.1 theme: name each component's fragment" });
    const root = r.fragment.slice(0, r.fragment.indexOf(r.needs!) + r.needs!.length);
    const fragment = (): string => r.fragment!.replace(root, use(r.needs!));
    const guess = r.guess === undefined ? [] : [`from the guess at ${r.guess}: check it under "Guesses to review"`];
    const i = interpAt(from);
    const before = code.slice(i?.from ?? 0, from).trimEnd();
    if (i?.tagged !== true || /[(,[+]$/.test(before)) {
      // a value kept for later: a map, a list, a constant. An argument of a call or a sum wants styled-components' css result
      const open = enclosing(code, from);
      if (i?.tagged !== true && /(?:[:=[,{?]|=>)$/.test(code.slice(0, from).trimEnd()) && code[open] !== "(" && !/^\s*[+(.]/.test(code.slice(to)))
        return add({ from, to, id: "css-recipe", text: fragment(), note: ["a string: it works where a template's ${ } takes it later, not where css`` or a style object is wanted", ...guess].join("; ") });
      return add({ from, to, id: "css-recipe", why: `a fragment is a string for a template's \${ } alone: write it inside one (${r.fragment})` });
    }
    // a declaration that holds nothing but this recipe can be the component itself
    const only = r.component === undefined ? null : new RegExp(String.raw`(?<![\w$.])(?:const|let)\s+([\w$]+)\s*=\s*styled\.([a-z][a-z0-9]*)\x60\$\{\s*$`).exec(text.slice(0, from));
    const whole = only !== null && /^\s*\};?\s*\x60/.test(text.slice(to));
    const name = whole ? (new RegExp(String.raw`(?<![\w$.])(?:const|let|function|class)\s+${r.component!.name}(?![\w$])`).test(code) ? `Theme${r.component!.name}` : r.component!.name) : "";
    const notes = [...(whole ? [`or, as ${only![1]} holds nothing else, render ${rendered(r.component!, name, only![2]!)} where it stands, with import { ${name === r.component!.name ? name : `${r.component!.name} as ${name}`} }`] : []), ...guess];
    add({ from, to, id: "css-recipe", text: fragment(), ...(notes.length > 0 && { note: notes.join("; ") }) });
  };
  const exported = (at: number): boolean => exportLists.some(([a, b]) => at >= a && at < b);
  each(new RegExp(String.raw`(${memberRe("recipes")})((?:\??\.[\w$]+|\[\s*["'][^"'\]]*["']\s*\])*)`, "g"), (m) => {
    if (exported(m.index) || !ours(m[1]!, "recipes", m.index)) return;
    const written = text.slice(m.index + m[1]!.length, m.index + m[0].length);
    const path = [...written.matchAll(/\.([\w$]+)|\[\s*["']([^"'\]]*)["']\s*\]/g)].map((x) => x[1] ?? x[2]!);
    recipe(m.index, m.index + m[0].length, byAddress(path.join(".")));
  });
  const consts = [...bound].filter(([, v]) => byName.has(v)).map(([k]) => escapeName(k));
  const constRe = new RegExp(String.raw`${START}(?:(${alternatives([...spaces.keys()].map(escapeName))})\??\.([\w$]+)|(${alternatives(consts)})(?![\w$]))`, "g");
  each(constRe, (m) => {
    const r = byName.get(m[1] !== undefined ? (memberOf(m[1], m[2]!) ?? "") : bound.get(m[3]!)!);
    if (r !== undefined && !exported(m.index) && imported(m[1] ?? m[3]!, m.index)) recipe(m.index, m.index + m[0].length, r);
  });
  // the class names a `within` recipe followed
  each(new RegExp(String.raw`${START}(?:${[...spaceRefs("classNames"), alternatives(localsOf("classNames"))].join("|")})\.components\.([\w$]+)\.([\w$]+)`, "g"), (m) => {
    const r = byAddress(`components.${m[1]!}.${m[2]!}`);
    const key = Object.keys(f.components).find((k) => sameName(k, m[1]!));
    const cls = key === undefined ? undefined : Object.entries(f.components[key]!).find(([p]) => sameName(p, m[2]!))?.[1];
    add({ from: m.index, to: m.index + m[0].length, id: "class-names", ...(cls === undefined ? { why: `no part has that class (${r?.why ?? "see the component's fragments"})` } : { text: JSON.stringify(cls) }) });
  });

  // ---- names taken apart from the theme: not followed, and what they name is listed where it is read
  const lost: string[] = [];
  for (const m of code.matchAll(/(?<![\w$.])(?:const|let|var)\s*\{/g)) {
    const open = m.index! + m[0].length - 1;
    const close = closing(code, open);
    const value = close === -1 ? null : new RegExp(String.raw`^(?:\s*:[^=;]+)?\s*=\s*(${R})((?:\??\.(?:${DOMAINS})(?![\w$])(?:\??\.[\w$]+)*)?)(?![\w$.(])`).exec(code.slice(close + 1));
    if (value === null || root(value[1]!, close) === undefined) continue;
    heads.push([open, close + 1]);
    lost.push(...[...code.slice(open + 1, close).matchAll(/([\w$]+)(?![\w$])(?!\s*:)/g)].map((x) => x[1]!));
    add({ from: m.index!, to: close + 1 + value[0].length, id: "theme-token", why: "names taken from the theme: 0.2's theme is keyed by the theme's own paths, so write each access in full" });
  }
  for (const l of fns.lost) {
    lost.push(...l.names);
    add({ from: l.at[0], to: l.at[1], id: "theme-token", why: "names taken from the theme in a way that is not followed: write each access in full" });
  }

  // ---- the theme's tokens
  for (const r of [...reads].sort((a, b) => a.from - b.from)) {
    if (covered(r.from)) continue;
    const next = line(r, inCss(r.from, r.to));
    if ("why" in next) {
      // a group kept under a name of the app's: what is read from that name later is listed
      const kept = /(?<![\w$.])(?:const|let|var)\s+([\w$]+)\s*=\s*$/.exec(code.slice(0, r.from))?.[1];
      if (kept !== undefined) lost.push(kept);
      add({ from: r.from, to: r.to, id: "theme-token", why: next.why });
    } else if (next.text !== text.slice(r.from, r.to)) add({ from: r.from, to: r.to, id: "theme-token", text: next.text });
    else same.push([r.from, r.to]);
  }

  // ---- GlobalStyle, ThemeProvider, the types
  for (const global of [...localsOf("GlobalStyle"), ...spaceRefs("GlobalStyle")]) {
    each(new RegExp(String.raw`<${global}\s*/>`, "g"), (m) => {
      if (app.modules.css === undefined) {
        // `<R.GlobalStyle />` of a namespace import, which goes
        if (m[0].includes(".")) return add({ from: m.index, to: m.index + m[0].length, id: "global-style", text: `<${use("GlobalStyle")} />` });
        return void same.push([m.index, m.index + m[0].length]);
      }
      sheet = true;
      add({ from: m.index, to: m.index + m[0].length, id: "global-style", text: "", note: "the css adapter's theme.css holds what GlobalStyle held" });
    });
  }
  for (const l of [...themeNames, ...spaceRefs("theme")])
    each(new RegExp(String.raw`(?<=<ThemeProvider\b[^>]*?\s)theme\s*=\s*\{\s*${l}\s*\}`, "g"), (m) => {
      const value = /\{\s*([\s\S]*?)\s*\}$/.exec(m[0])![1]!;
      if (root(value, m.index + m[0].length - 1)?.imported !== true) return;
      typed = true;
      add({ from: m.index, to: m.index + m[0].length, id: "theme-provider", text: `theme={${use("providerTheme")}}` });
    });
  each(/(?<![\w$.])declare\s+module\s+(["'])[^"'\n]*\1\s*\{[^{}]*interface\s+DefaultTheme/g, (m) => {
    if (!text.slice(m.index, m.index + m[0].length).includes("styled-components")) return;
    typed = true;
    let end = m.index + m[0].length;
    const open = code.indexOf("{", m.index);
    if (open !== -1 && closing(code, open) !== -1) end = closing(code, open) + 1;
    add({ from: m.index, to: end, id: "styled-types", why: `delete this augmentation: import type {} from "${app.modules.styled}/default-theme" types props.theme` });
  });

  // ---- the net: a read of one of these names that no line says
  const unread = new Map<number, Set<string>>();
  const prose = (from: number, to: number): boolean => {
    if (interpAt(from) !== undefined) return false;
    const before = /([\w$]+)[ \t]+$/.exec(code.slice(Math.max(0, from - 40), from))?.[1];
    const after = /^[ \t]+([A-Za-z_$][\w$]*)/.exec(code.slice(to, to + 40))?.[1];
    return (before !== undefined && !KEYWORDS.test(before) && !/^(?:const|let|var|export|type)$/.test(before)) || (after !== undefined && !KEYWORDS.test(after));
  };
  const net = (re: RegExp, is: (written: string, at: number) => boolean): void => {
    for (const m of code.matchAll(re)) {
      const from = m.index!;
      const to = from + m[0].length;
      if (covered(from) || inHead(from) || same.some(([a, b]) => from >= a && from < b)) continue;
      const before = code.slice(0, from).trimEnd().slice(-1);
      // a key of an object or a type, an attribute's name, a word of JSX text
      if (/^\??\s*:(?!:)/.test(code.slice(to).trimStart()) && /[{,;(]|^$/.test(before)) continue;
      // JSX text that is one word: `>theme</`
      if (/(?<!=)>\s*$/.test(code.slice(0, from)) && /^\s*<\//.test(code.slice(to))) continue;
      if (/^\s*=(?![=>])/.test(code.slice(to)) || /<\/?$/.test(before) && !/^[A-Z]/.test(m[0]) || prose(from, to)) continue;
      if (!is(text.slice(from, to), from)) continue;
      // the whole of the read, as written
      const whole = m[0] + (/^(?:\??\.[\w$]+|\[[^\]\n]*\])*/.exec(text.slice(to))?.[0] ?? "");
      const line = lineOf(text, from);
      unread.set(line, (unread.get(line) ?? new Set()).add(whole.replace(/\s+/g, " ")));
    }
  };
  net(new RegExp(String.raw`(${R})`, "g"), (written, at) => root(written, at) !== undefined);
  if (domainNames.length > 0) net(new RegExp(String.raw`${START}(?:${alternatives(domainNames)})(?![\w$])`, "g"), (name, at) => resolveName(name, at)?.kind === "domain");
  const others = [...bound].filter(([, v]) => v !== "theme" && !(v === "GlobalStyle" && app.modules.css === undefined)).map(([k]) => k);
  const unfollowed = stmts.flatMap((s) => [...(s.unfollowed ?? []), ...s.made]);
  for (const name of new Set([...others, ...lost, ...unfollowed]))
    net(new RegExp(String.raw`${START}${escapeName(name)}(?![\w$])`, "g"), (_, at) => imported(name, at));
  for (const [ns, members] of spaces) net(new RegExp(String.raw`${START}${escapeName(ns)}(?![\w$])(?:\??\.[\w$]+)?`, "g"), (written) => members === undefined || !/\./.test(written) || members.has(written.split(".").pop()!));

  // ---- what the file imports now
  /** Whether the imported `local` is still read once the lines are in. */
  const still = (local: string): boolean =>
    [...code.matchAll(new RegExp(String.raw`${START}${escapeName(local)}(?![\w$])`, "g"))].some((m) => {
      const at = m.index!;
      if (inStmt(at) || inHead(at) || !imported(local, at)) return false;
      if (/^\s*:/.test(code.slice(at + local.length)) && /[{,]$/.test(code.slice(0, at).trimEnd())) return false;
      const e = edits.find((x) => at >= x.from && at < x.to);
      return e === undefined || e.text === undefined || new RegExp(String.raw`(?<![\w$.])${escapeName(local)}(?![\w$])(?!\s*=(?!=))`).test(e.text);
    });
  const specifiers: [string, string][] = [];
  for (const [local, name] of bound) if ((name === "theme" || (name === "GlobalStyle" && app.modules.css === undefined)) && still(local)) specifiers.push([name, local]);
  for (const n of needs) if (!specifiers.some(([name, local]) => name === n && local === renamed.get(n))) specifiers.push([n, renamed.get(n)!]);
  const list = [...new Set(specifiers.sort((a, b) => byText(a[0], b[0])).map(([n, local]) => (n === local ? n : `${n} as ${local}`)))];
  const css = app.modules.css;
  const statements = [
    ...(list.length === 0 ? [] : [`import { ${list.join(", ")} } from "${app.modules.styled}";`]),
    ...(edits.some((e) => e.text === "css") && !/(?<![\w$.])import\s[^;'"]*(?<![\w$])css(?![\w$])[^;'"]*from\s*["']styled-components["']/.test(text) ? ['import { css } from "styled-components";'] : []),
    ...(typed && !app.js ? [`import type {} from "${app.modules.styled}/default-theme";`] : []),
    ...(sheet && css !== undefined && !app.linksCss && !text.includes(`"${css}"`) ? [`import "${css}";`] : []),
  ];

  const snippet = (at: number): string => {
    const from = text.lastIndexOf("\n", at - 1) + 1;
    const end = text.indexOf("\n", at);
    const line = text.slice(from, end === -1 ? text.length : end).trim();
    return line.length > 120 ? `${line.slice(0, 117)}...` : line;
  };
  const hit = (id: string, at: number, now: string): StyledHit => ({ id, line: lineOf(text, at), snippet: snippet(at), now });
  const out: StyledHit[] = [];
  let first = true;
  for (const s of stmts) {
    if (s.unfollowed !== undefined) {
      out.push(hit("not-converted", s.at, `\`${s.unfollowed.join("`, `")}\` from "${s.spec}", a path that could not be followed to a file: if it re-exports 0.1's, what is read from it is not converted`));
      continue;
    }
    const through = s.through === undefined ? "" : `"${s.spec}"`;
    if (s.made.length > 0) out.push(hit("not-converted", s.at, `read through ${through}, not converted: \`${s.made.join("`, `")}\` ${s.made.length === 1 ? "is" : "are"} made from 0.1's names there`));
    const space = s.namespace;
    const uses = space?.members === undefined ? [] : [...code.matchAll(new RegExp(String.raw`${START}${escapeName(space.local)}(?![\w$])`, "g"))].filter((m) => !inStmt(m.index!));
    const ownUses = uses.some((m) => !covered(m.index!));
    if (s.old.length === 0 && (space === undefined || (space.members !== undefined && !uses.some((m) => covered(m.index!))))) continue;
    if (s.kind === "export") {
      const rest = s.keep.length > 0 ? `write \`export { ${s.keep.join(", ")} } from "${s.spec}";\` in place of this re-export` : "delete this re-export";
      out.push(hit("import-styled", s.at, `${rest} (a file that reads 0.1's names through this one is told to import them from "${app.modules.styled}")`));
      continue;
    }
    const clause = [...(s.keepDefault === undefined ? [] : [s.keepDefault]), ...(ownUses ? [`* as ${space!.local}`] : []), ...(s.keep.length === 0 ? [] : [`{ ${s.keep.join(", ")} }`])].join(", ");
    const lines = [...(first ? statements : []), ...(s.through !== undefined && clause !== "" ? [`import ${clause} from "${s.spec}";`] : [])];
    first = false;
    const note = `${through === "" ? "" : ` (0.1's names were read through ${through})`}${s.require === true ? " (CommonJS: 0.2's module is an ES module, so load it as your bundler or Node lets this file do it)" : ""}`;
    out.push(hit("import-styled", s.at, lines.length > 0 ? `write \`${lines.join(" ")}\` in place of this import${note}` : `delete this import${statements.length > 0 ? ": the one on the first such line holds its names" : ""}${note}`));
  }
  if (first && statements.length > 0) out.push({ id: "import-add", line: 1, snippet: snippet(0), now: `add \`${statements.join(" ")}\` to the file's imports` });
  const onLine = new Map<number, typeof edits>();
  for (const e of edits) onLine.set(lineOf(text, e.from), [...(onLine.get(lineOf(text, e.from)) ?? []), e]);
  for (const e of edits.sort((a, b) => a.from - b.from)) {
    const old = text.slice(e.from, e.to);
    const before = text.slice(text.lastIndexOf("\n", e.from - 1) + 1, e.from);
    const nth = before.split(old).length - 1;
    const twice = onLine.get(lineOf(text, e.from))!.some((x) => x.text !== e.text && text.slice(x.from, x.to) === old);
    const shown = old.replace(/\s+/g, " ").replace(/`/g, "'");
    out.push(hit(e.id, e.from, e.text === undefined ? `no 0.2 line for \`${shown}\`: ${e.why}` : e.text === "" ? `delete \`${shown}\` (${e.note})` : `write \`${e.text}\` in place of \`${shown}\`${twice ? ` (the ${["first", "second", "third", "fourth"][nth] ?? `${nth + 1}th`} on the line)` : ""}${e.note === undefined ? "" : ` (${e.note})`}`));
  }
  for (const [line, names] of [...unread].sort((a, b) => a[0] - b[0])) {
    const at = text.split("\n").slice(0, line - 1).join("\n").length + (line === 1 ? 0 : 1);
    out.push(hit("not-converted", at, `read here, not converted: \`${[...names].join("`, `").replace(/`{2,}/g, "`")}\``));
  }
  return out;
}

/** The same lines for the whole theme, listed where nothing was scanned: what an app can have written, with the names this theme makes. With `said` (the rows the scan's places hold), only what no place says, in general words. */
export function styledTable(f: StyledFacts, said?: ReadonlySet<string>): ReportItem {
  const tokens = [...tokenMap(f)];
  const recipes = recipeList(f);
  const s = f.modules.styled;
  const breakpoints = Object.entries(obj(f.raw["breakpoints"])).sort((a, b) => Number.parseFloat(String(a[1])) - Number.parseFloat(String(b[1]))).map(([k]) => k);
  const some = tokens.slice(0, 20).map(([, t]) => {
    const domain = t.path.split(".")[0]!;
    const name = oldName(t.path.split(".").slice(1));
    return `theme.${domain}.${name}: in a template \${vars${t.access}}, in JavaScript theme${t.access}${t.number ? " (a string: Number(…) where a number is needed)" : ""}`;
  });
  const media = breakpoints.flatMap((b, k) => [
    `media.${b}.min, media.min("${b}") → media.up("${b}")`,
    `media.${b}.max, media.max("${b}") → ${breakpoints[k + 1] === undefined ? "css (0.1 printed no query there)" : `media.down("${breakpoints[k + 1]!}")`}`,
    `media.${b}.exact, media.exact("${b}") → media.only("${b}")`,
  ]);
  const entries = [
    `import theme, recipes, media, GlobalStyle and the types from "${s}": one module in place of 0.1's files`,
    ...some,
    ...(tokens.length > some.length ? [`and ${tokens.length - some.length} more tokens (--scan writes the line of each place)`] : []),
    `props.theme.… → give ThemeProvider the providerTheme of "${s}", and import type {} from "${s}/default-theme"; props.theme then has 0.2's paths, and props.theme.vars the variables`,
    ...recipes.map((r) => `${r.old} → ${r.fragment === undefined ? `no line: ${r.why}` : `\${${r.fragment}}${r.component === undefined ? "" : `, or ${rendered(r.component, r.component.name, "div")}`}`}`),
    ...media,
    ...(breakpoints.length > 1 ? ['media.between("a", "b") → media.between("a", "b"); an orientation option → no line'] : []),
    "scheme.dark → mode.theme.dark; scheme.light → mode.theme.light",
    "theme.modes.<mode>.… → no line: vars follows the mode",
    'alpha(c, 50) → alpha(c, 0.5): 0 to 1, where 0.1 took 0 to 100',
    'lighten(c, 10) → mix(c, "white", "90%"), darken(c, 10) → mix(c, "black", "90%"): not the same colour (mix() blends in oklch and the chroma falls, where 0.1 moved the lightness alone)',
    "setL, rotateHue, complement, adjust and the colour converters of color-math → no line",
    f.modules.css === undefined ? `<GlobalStyle /> → render it once at the app's root, from "${s}": without it the theme has no tokens (0.1 needed it only for globals)` : `<GlobalStyle /> → delete it, and import "${f.modules.css}"; once at the app's root: the css adapter is listed too`,
    `styled.d.ts → delete it, and import type {} from "${s}/default-theme"`,
  ];
  if (said !== undefined) {
    const general: [string, string][] = [
      ["import-styled", entries[0]!],
      ["theme-token", "theme.<domain>.<key>: in a template ${vars.…}, in JavaScript theme.… by the theme's own path"],
      ["theme-provider", `props.theme.… → give ThemeProvider the providerTheme of "${s}", and import type {} from "${s}/default-theme" (TypeScript)`],
      ["css-recipe", "a component recipe → ${<component>Styles.root()} in your template"],
      ["theme-media", 'media.md.min → media.up("md")'],
      ["theme-scheme", "scheme.dark → mode.theme.dark"],
      ["theme-modes", "theme.modes.<mode>.… → no line: vars follows the mode"],
      ["color-math", "lighten and darken → mix(), alpha(c, 50) → alpha(c, 0.5)"],
      ["global-style", f.modules.css === undefined ? `<GlobalStyle /> → render it once at the app's root, from "${s}"` : `<GlobalStyle /> → delete it, and import "${f.modules.css}"`],
      ["styled-types", `styled.d.ts → delete it (TypeScript: import type {} from "${s}/default-theme")`],
    ];
    return { kind: "call-site", path: "styled.usages", source: {}, what: "what 0.1's styled-components output gave an app and no place below covers, in case the scan did not read it", fix: "if the app has one, write the 0.2 line (a run with no --scan lists each with this theme's names)", entries: general.filter(([id]) => !said.has(id)).map(([, words]) => words) };
  }
  return { kind: "call-site", path: "styled.usages", source: {}, what: "what 0.1's styled-components output gave an app, and the 0.2 line of each (the names are this theme's)", fix: "write the 0.2 line where the 0.1 one stands (--scan names the places)", entries };
}
