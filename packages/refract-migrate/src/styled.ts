// An app on 0.1's styled-components output (M2.3, ADR 0009 decision 5, ADR 0010 decision 3): each usage of 0.1's `theme`, recipes, `media`, `scheme`, colour functions, `GlobalStyle` and `styled.d.ts`, with the 0.2
// line that replaces it, its names computed from the written theme's maps. The scan reads a file here for the places (`styledFile`); the run with no scan lists the same words as one table (`styledTable`).
// The names are the styled module's (docs/adapters/styled-components/reference.md). The file is read as text, not parsed: what cannot be told is said to have no line.
import { parseColour, toOklch } from "./colour.js";
import { byText } from "./path.js";
import type { AxisClass, Dict, ReportItem } from "./types.js";

/** Where the app imports the written output from: a css instance listed too means `theme.css` is linked and no `GlobalStyle` is rendered. */
export interface Modules {
  styled: string;
  css?: string;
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
const same = (a: string, b: string): boolean => camel(a).toLowerCase() === camel(b).toLowerCase();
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
          const hit = Object.keys(obj(obj(obj(f.raw["typography"])["mixins"])[group])).find((n) => same(n, variant));
          if (hit === undefined) r.why = "the written theme has no typography preset of that name";
          else Object.assign(r, { fragment: `mixins.typography(${JSON.stringify(`${group}.${hit}`)})`, needs: "mixins" });
        } else if (sub !== "components") r.why = `0.2 exports no styles for a ${sub} recipe (it is a mixin a part uses, in ${sub}.mixins): write its declarations with vars`;
        else component(f, written, r, group, variant, base, delta);
      }
    }
  }
  return out;
}

function component(f: StyledFacts, written: Dict, r: Recipe, group: string, variant: string, base: string, delta?: string): void {
  const grouped = f.axisClasses.find((g) => same(g.was?.component ?? g.component, group) && same(g.was?.recipe ?? g.recipe, variant));
  const key = grouped?.component ?? Object.keys(f.components).find((k) => same(k, group));
  if (key === undefined) return void (r.why = "the written theme has no component of that name");
  const parts = Object.keys(f.components[key] ?? {});
  const axes = obj(obj(written[key])["axes"]);
  // a recipe named as a root (root, base, the component's name) or the component's only one is its root
  const rooted = parts.includes("root") && (/^(?:root|base)$/.test(variant) || same(variant, group) || (parts.length === 1 && Object.keys(obj(obj(obj(obj(f.old)["components"])["recipes"])[group])).length === 1));
  let part = grouped?.part ?? parts.find((p) => same(p, variant)) ?? (rooted ? "root" : undefined);
  const prop: [string, string | true] | undefined = grouped === undefined ? undefined : [grouped.axis, grouped.value];
  /** The axis (and value) a name is: the one axis of the component that has it, or of several the one named after `head` (`cell-kind`), else the one that belongs to no single part. */
  const valueOf = (name: string, head?: string): [string, string] | undefined => {
    const hits = Object.entries(axes).flatMap(([axis, values]) => valuesOf(values).filter((v) => same(v, name)).map((v): [string, string] => [axis, v]));
    const named = hits.filter(([a]) => head !== undefined && a.startsWith(`${head}-`));
    const shared = hits.filter(([a]) => obj(axes[a])["$part"] === undefined && obj(axes[a])["part"] === undefined);
    return [hits, named, shared].find((x) => x.length === 1)?.[0];
  };
  /** An on/off axis of that name. */
  const onOff = (name: string): [string, true] | undefined => {
    const axis = Object.keys(axes).find((x) => same(x, name) && valuesOf(axes[x]).includes("true"));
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
        const at = parts.find((p) => same(p, head)) ?? (/^(?:root|base)$/.test(head) || same(head, group) || from !== undefined ? parts.find((p) => p === "root") : undefined);
        if (added === undefined || at === undefined || (from !== undefined && from[0] === added[0])) continue;
        part = at;
        props.push(...(from !== undefined && !parts.some((p) => same(p, head)) ? [from] : []), added);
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
function lex(text: string): { code: string; interps: { from: number; to: number; tagged: boolean }[] } {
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

interface Import {
  from: number;
  to: number;
  line: number;
  names: { imported: string; local: string }[];
  namespace?: string;
}

/** The import statements that name one of 0.1's styled modules (the lines the scan's import rows found). */
function oldImports(text: string, lines: ReadonlySet<number>): Import[] {
  const out: Import[] = [];
  for (const m of text.matchAll(/(?<![\w$.])import\s+(?:type\s+)?([^;'"()]*?)\s*\bfrom\s*(["'])[^"'\n]+\2;?/g)) {
    const at = m.index! + m[0].lastIndexOf("from");
    if (!lines.has(lineOf(text, at))) continue;
    const clause = m[1]!;
    const braces = /\{([^}]*)\}/.exec(clause);
    const names = (braces?.[1] ?? "").split(",").flatMap((x) => {
      const n = /^\s*(?:type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?\s*$/.exec(x);
      return n === null ? [] : [{ imported: n[1]!, local: n[2] ?? n[1]! }];
    });
    const namespace = /\*\s*as\s+([\w$]+)/.exec(clause)?.[1];
    out.push({ from: m.index!, to: m.index! + m[0].length, line: lineOf(text, at), names, ...(namespace !== undefined && { namespace }) });
  }
  return out;
}

const lineOf = (text: string, index: number): number => {
  let n = 1;
  for (let i = text.indexOf("\n"); i !== -1 && i < index; i = text.indexOf("\n", i + 1)) n++;
  return n;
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

/** Every usage of 0.1's styled output in one app file, as the lines that replace it. `importLines`: the lines of the imports the scan resolved into 0.1's styled output. */
export function styledFile(text: string, importLines: ReadonlySet<number>, f: StyledFacts): StyledHit[] {
  const { code, interps } = lex(text);
  const imports = oldImports(text, importLines);
  const bound = new Map(imports.flatMap((i) => i.names.map((n) => [n.local, n.imported] as const)));
  const spaces = imports.flatMap((i) => (i.namespace === undefined ? [] : [i.namespace]));
  const localsOf = (imported: string): string[] => [...bound].filter(([, v]) => v === imported).map(([k]) => k);
  const hooks = [...code.matchAll(/(?<![\w$.])(?:const|let)\s+([\w$]+)\s*=\s*useTheme\(\s*\)/g)].map((m) => m[1]!);
  // a file with nothing of 0.1's styled output, no styled-components and no theme prop reads no styled theme
  if (imports.length === 0 && !/\bfrom\s*["']styled-components["']/.test(text) && !new RegExp(String.raw`\.theme\??\.(?:${DOMAINS}|media|scheme|modes|recipes)\b`).test(code)) return [];
  const tokens = tokenMap(f);
  const recipes = recipeList(f);
  const edits: Edit[] = [];
  const needs = new Set<string>();
  let typed = false;
  let sheet = false;

  /** A name the module exports, as this file can import it: under another one where the file declares it itself. */
  const aliases = new Map<string, string>();
  const use = (name: string): string => {
    needs.add(name);
    if (!aliases.has(name)) aliases.set(name, new RegExp(String.raw`(?<![\w$.])(?:const|let|var|function|class|interface|type|enum)\s+${name}(?![\w$])`).test(code) ? `refract${upper(name)}` : name);
    return aliases.get(name)!;
  };

  const interpAt = (at: number) => interps.filter((i) => at >= i.from && at < i.to).sort((a, b) => b.from - a.from)[0];
  /** Whether a value standing at `from..to` is CSS text there, so that a `var(…)` does as well as the literal. */
  const inCss = (from: number, to: number): boolean => {
    const i = interpAt(from);
    if (i === undefined || !i.tagged) return false;
    const before = code.slice(i.from, from).trimEnd();
    const after = code.slice(to, i.to).trimStart();
    return !/(?:[-+*/%(,[]|(?<!=)=)$/.test(before.replace(/=>$/, "")) && !/^(?:[-+*/%[]|\.[\w$]+\s*\(|[=!<>]=)/.test(after);
  };

  /** The receivers of the 0.1 theme object: the import, a prop, `useTheme()`'s result. */
  const receiver = String.raw`(?<![\w$.])((?:[\w$]+\??\.)*?(?:theme${[...localsOf("theme"), ...hooks].map((x) => `|${x.replace(/\$/g, "\\$")}`).join("")})|useTheme\(\s*\))`;
  const isImport = (recv: string, at: number): boolean => {
    const [head, ...rest] = recv.split(/\??\./);
    if (rest.length > 0) return rest.length === 1 && spaces.includes(head!);
    if (bound.get(recv) !== "theme") return false;
    const i = interpAt(at);
    return i === undefined || !new RegExp(String.raw`\{[^}]*(?<![\w$])${recv}(?![\w$])[^}]*\}[^=]*=>`).test(code.slice(i.from, at));
  };
  /** A theme imported from somewhere else is the app's own object, not 0.1's. */
  const foreign = /(?<![\w$.])import\s+(?:type\s+)?[^;'"]*?(?<![\w$])theme(?![\w$])[^;'"]*?\bfrom/.test(code) && !bound.has("theme");
  const ours = (recv: string, at: number): boolean => {
    if (recv.includes("vars")) return false;
    if (recv !== "theme" || !foreign) return true;
    const i = interpAt(at);
    return i !== undefined && /\{[^}]*(?<![\w$])theme(?![\w$])[^}]*\}[^=]*=>/.test(code.slice(i.from, at));
  };

  /** The text of `from..to` with every usage inside it replaced (an argument of a colour function). */
  const translate = (from: number, to: number, css: boolean): string => {
    const re = new RegExp(String.raw`${receiver}\??\.(${DOMAINS})(\??\.[\w$]+|\[\s*(["'])[^"'\]]*\4\s*\])`, "g");
    let out = "";
    let done = from;
    for (const m of text.slice(0, to).matchAll(re)) {
      if (m.index! < from) continue;
      const t = tokens.get(`${m[2]!}.${m[3]!.replace(/^\??\.|^\[\s*["']|["']\s*\]$/g, "")}`.toLowerCase());
      if (t === undefined) continue;
      out += text.slice(done, m.index) + (css ? `${use("vars")}${t.access}` : `${isImport(m[1]!, m.index!) ? m[1]! : ((typed = true), m[1]!)}${t.access}`);
      done = m.index! + m[0].length;
    }
    return out + text.slice(done, to);
  };

  const covered = (at: number): boolean => edits.some((e) => at >= e.from && at < e.to) || imports.some((i) => at >= i.from && at < i.to);
  const add = (e: Edit): void => {
    if (!covered(e.from)) edits.push(e);
  };
  const each = (re: RegExp, fn: (m: RegExpMatchArray & { index: number }) => void): void => {
    for (const m of code.matchAll(re)) if (!covered(m.index!)) fn(m as RegExpMatchArray & { index: number });
  };

  // ---- the colour functions of color-math (first: a call holds token reads)
  const math = ["lighten", "darken", "alpha"].flatMap((n) => localsOf(n).map((l) => [l, n] as const));
  const colourCall = new RegExp(String.raw`(?<![\w$.])((?:[\w$]+\??\.)*?theme\??\.(?:lighten|darken|alpha)|(?:${[...math.map(([l]) => l), "$^"].join("|")}))\s*\(`, "g");
  const call = (m: RegExpMatchArray & { index: number }, css: boolean): string | undefined => {
    const open = m.index + m[0].length - 1;
    const close = closing(code, open);
    const args = close === -1 ? [] : argRanges(code, open, close);
    if (args.length < 2) return undefined;
    const fn = math.find(([l]) => l === m[1])?.[1] ?? m[1]!.split(".").pop()!;
    const colour = expression(args[0]![0], args[0]![1], css);
    const amount = text.slice(args[1]![0], args[1]![1]).trim();
    const n = /^\d+(?:\.\d+)?$/.test(amount) ? Number(amount) : undefined;
    if (fn === "alpha") return `${use("alpha")}(${colour}, ${n === undefined ? `(${amount}) / 100` : String(Number((n / 100).toFixed(4)))})`;
    // the share of white or black that gives the same lightness at the defaults
    const read = new RegExp(String.raw`(${DOMAINS})(?:\??\.([\w$]+)|\[\s*["']([^"']*)["']\s*\])\s*$`).exec(text.slice(args[0]![0], args[0]![1]));
    const t = read === null ? undefined : tokens.get(`${read[1]!}.${read[2] ?? read[3]!}`.toLowerCase());
    const literal = /^\s*(["'])([^"']*)\1\s*$/.exec(text.slice(args[0]![0], args[0]![1]))?.[2];
    const parsed = literal === undefined ? undefined : parseColour(literal);
    const L = parsed !== undefined ? toOklch(parsed.rgb).L : t === undefined ? undefined : lightness(f, t.path);
    const room = L === undefined ? 100 : fn === "lighten" ? 100 - L : L;
    const keep = n === undefined ? `\`\${100 - (${amount})}%\`` : `"${Math.max(0, Math.round(100 - (100 * n) / Math.max(room, n, 1)))}%"`;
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
    const end = closing(code, m.index + m[0].length - 1);
    const i = interpAt(m.index);
    const next = i !== undefined && i.tagged ? call(m, true) : call(m, false);
    if (next !== undefined && end !== -1) add({ from: m.index, to: end + 1, id: "color-math", text: next, note: m[0].includes("alpha") ? "alpha takes 0 to 1 where 0.1 took 0 to 100" : "not the same colour: mix() blends towards white or black in oklch, so the chroma falls with it, where 0.1 moved the lightness alone" });
  });
  for (const i of imports) for (const n of i.names) if (/^(?:setL|rotateHue|complement|adjust|rgbToOklch|oklchToRgb|toHexColor|toOklchColor|convertHexToRGB|convertRgbToHex)$/.test(n.imported)) each(new RegExp(String.raw`(?<![\w$.])${n.local}\s*\(`, "g"), (m) => add({ from: m.index, to: m.index + n.local.length, id: "color-math", why: "the styled module has no such colour function (it has alpha and mix)" }));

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
  const owner = (imported: string): string => String.raw`(?<![\w$.])(?:(?:[\w$]+\??\.)*?theme\??\.|(?:${[...spaces, "$^"].join("|")})\.${localsOf(imported).length > 0 ? `|(?=(?:${localsOf(imported).join("|")})(?![\\w$]))` : ""})`;
  const mediaRe = new RegExp(String.raw`${owner("media")}(?:${["media", ...localsOf("media")].join("|")})(?![\w$])(?:\??\.([\w$]+)\??\.(min|max|exact)(?![\w$])|\??\.(min|max|between|exact)\s*\()?`, "g");
  /** `theme.…` of an object the app imports from somewhere else. */
  const elsewhere = (m: RegExpMatchArray & { index: number }): boolean => foreign && m[0].startsWith("theme") && !ours("theme", m.index);
  each(mediaRe, (m) => {
    if (elsewhere(m)) return;
    let end = m.index + m[0].length;
    if (m[3] !== undefined) {
      const close = closing(code, end - 1);
      if (close === -1) return;
      const given = argRanges(code, end - 1, close).map(([a, b]) => text.slice(a, b).trim());
      end = close + 1;
      const names = given.map((x) => /^(["'])(.*)\1$/.exec(x)?.[2]);
      const count = m[3] === "between" ? 2 : 1;
      if (given.length > count) return add({ from: m.index, to: end, id: "theme-media", why: "0.2's media helpers take no orientation: write the query with css" });
      if (names.some((x) => x === undefined)) return add({ from: m.index, to: end, id: "theme-media", why: "the breakpoint is not written here as a name: media.up(name), down, only and between take one" });
      return add({ from: m.index, to: end, id: "theme-media", ...media(m[3], names[0]!, names[1]) });
    }
    if (m[1] === undefined) return add({ from: m.index, to: end, id: "theme-media", why: "0.2's media is not a map of breakpoints: call media.up(name), only, down or between" });
    const query = /^\??\.query(?![\w$])/.exec(code.slice(end));
    const next = media(m[2]!, m[1]);
    if (query !== null) return add({ from: m.index, to: end + query[0].length, id: "theme-media", ...(next.text !== undefined && next.text !== "css" ? { text: `${next.text}.query`, note: "0.2's .query is the condition alone, with no @media in front" } : { why: next.why ?? "0.1 had no query there" }) });
    add({ from: m.index, to: end, id: "theme-media", ...next, ...(next.text === "css" && { note: "0.1 printed no query there, so the block applies always" }) });
  });

  // ---- scheme and modes
  const schemeRe = new RegExp(String.raw`${owner("scheme")}(?:${["scheme", ...localsOf("scheme")].join("|")})(?![\w$])(?:\??\.(dark|light)(?![\w$]))?(\??\.query)?`, "g");
  each(schemeRe, (m) => elsewhere(m) || add({ from: m.index, to: m.index + m[0].length, id: "theme-scheme", ...(m[1] !== undefined && m[2] === undefined ? { text: `${use("mode")}.theme.${m[1]}`, note: "it follows data-<prefix>-theme as well as the OS, and beats the plain declarations of a styled() template" } : { why: "mode.theme.dark and mode.theme.light wrap a block; a mode tag has no .query" }) }));
  each(new RegExp(String.raw`${receiver}\??\.modes(?![\w$])(?:\??\.[\w$]+|\[[^\]\n]*\])*`, "g"), (m) => {
    if (ours(m[1]!, m.index)) add({ from: m.index, to: m.index + m[0].length, id: "theme-modes", why: NONE_MODES });
  });

  // ---- recipes
  const byName = new Map(recipes.map((r) => [r.old, r] as const));
  const byAddress = (path: string): Recipe | undefined => recipes.find((r) => r.address.join(".") === path);
  const recipe = (from: number, to: number, r: Recipe | undefined): void => {
    if (r?.fragment === undefined) return add({ from, to, id: "css-recipe", why: r?.why ?? "it is not one recipe of the 0.1 theme: name each component's fragment" });
    const i = interpAt(from);
    const value = i?.tagged === true && !/[(,[+]$/.test(code.slice(i.from, from).trimEnd());
    if (!value) return add({ from, to, id: "css-recipe", why: `a fragment is a string for a template's \${ } alone: write it inside one (${r.fragment})` });
    const root = r.fragment.slice(0, r.fragment.indexOf(r.needs!) + r.needs!.length);
    // a declaration that holds nothing but this recipe can be the component itself
    const only = r.component === undefined ? null : new RegExp(String.raw`(?<![\w$.])(?:const|let)\s+([\w$]+)\s*=\s*styled\.([a-z][a-z0-9]*)\x60\$\{\s*$`).exec(text.slice(0, from));
    const whole = only !== null && /^\s*\};?\s*\x60/.test(text.slice(to));
    const name = whole ? (new RegExp(String.raw`(?<![\w$.])(?:const|let|function|class)\s+${r.component!.name}(?![\w$])`).test(code) ? `Theme${r.component!.name}` : r.component!.name) : "";
    add({ from, to, id: "css-recipe", text: r.fragment.replace(root, use(r.needs!)), ...(whole && { note: `or, as ${only![1]} holds nothing else, render ${rendered(r.component!, name, only![2]!)} where it stands, with import { ${name === r.component!.name ? name : `${r.component!.name} as ${name}`} }` }) });
  };
  const barrel = String.raw`(?:(?:[\w$]+\??\.)*?theme\??\.recipes|(?:${[...spaces.map((s) => `${s}\\.recipes`), ...localsOf("recipes"), "$^"].join("|")}))`;
  each(new RegExp(String.raw`(?<![\w$.])${barrel}(?![\w$])((?:\??\.[\w$]+|\[\s*["'][^"'\]]*["']\s*\])*)`, "g"), (m) => {
    const written = text.slice(m.index + m[0].length - m[1]!.length, m.index + m[0].length);
    const path = [...written.matchAll(/\.([\w$]+)|\[\s*["']([^"'\]]*)["']\s*\]/g)].map((x) => x[1] ?? x[2]!);
    recipe(m.index, m.index + m[0].length, byAddress(path.join(".")));
  });
  const consts = [...bound].filter(([, v]) => byName.has(v)).map(([k]) => k);
  const constRe = new RegExp(String.raw`(?<![\w$.])(?:(?:${[...spaces, "$^"].join("|")})\.([\w$]+)|(${[...consts, "$^"].join("|")})(?![\w$]))`, "g");
  each(constRe, (m) => {
    const r = byName.get(m[1] ?? bound.get(m[2]!)!);
    if (r !== undefined) recipe(m.index, m.index + m[0].length, r);
  });
  // the class names a `within` recipe followed
  for (const l of localsOf("classNames"))
    each(new RegExp(String.raw`(?<![\w$.])${l}\.components\.([\w$]+)\.([\w$]+)`, "g"), (m) => {
      const r = byAddress(`components.${m[1]!}.${m[2]!}`);
      const key = Object.keys(f.components).find((k) => same(k, m[1]!));
      const cls = key === undefined ? undefined : Object.entries(f.components[key]!).find(([p]) => same(p, m[2]!))?.[1];
      add({ from: m.index, to: m.index + m[0].length, id: "class-names", ...(cls === undefined ? { why: `no part has that class (${r?.why ?? "see the component's fragments"})` } : { text: JSON.stringify(cls) }) });
    });

  // ---- the theme's tokens
  each(new RegExp(String.raw`${receiver}\??\.(${DOMAINS})(?![\w$])(\??\.[\w$]+|\[\s*(["'])[^"'\]]*\4\s*\]|\[[^\]\n]*\])?`, "g"), (m) => {
    if (!ours(m[1]!, m.index)) return;
    const end = m.index + m[0].length;
    const written = text.slice(end - (m[3]?.length ?? 0), end);
    const key = written === "" ? undefined : /^\??\.([\w$]+)$|^\[\s*(["'])(.*)\2\s*\]$/.exec(written);
    const imported = isImport(m[1]!, m.index);
    if (key === undefined || key === null) {
      return add({ from: m.index, to: end, id: "theme-token", why: written === "" ? `vars.${m[2]!} and theme.${m[2]!} are trees by the theme's own paths, not 0.1's flat keys: name each token` : "a name made at run time: 0.2's keys are the theme's own paths (colors.brand.text), so map your names to them" });
    }
    const t = tokens.get(`${m[2]!}.${key[1] ?? key[3]!}`.toLowerCase());
    if (t === undefined) return add({ from: m.index, to: end, id: "theme-token", why: "the written theme has no token of that name (0.1 generated tones and derived values that 0.2 prints only when written)" });
    const css = inCss(m.index, end);
    if (css) return add({ from: m.index, to: end, id: "theme-token", text: `${use("vars")}${t.access}` });
    if (!imported) typed = true;
    const recv = imported && m[1] === "theme" ? use("theme") : m[1]!;
    const next = `${recv}${t.access}`;
    const whole = t.number && !/(?:Number|String)\s*\($/.test(code.slice(0, m.index).trimEnd()) && interpAt(m.index)?.tagged !== true ? `Number(${next})` : next;
    // a read whose line does not change needs none
    if (whole !== text.slice(m.index, end)) add({ from: m.index, to: end, id: "theme-token", text: whole });
  });
  // the theme taken apart, or passed on whole
  each(new RegExp(String.raw`(?<![\w$.])(?:const|let)\s*\{[^}=]*\}\s*=\s*(?:(?:[\w$]+\.)?theme|useTheme\(\s*\))(?![\w$.])`, "g"), (m) => (foreign && /=\s*theme$/.test(m[0])) || add({ from: m.index, to: m.index + m[0].length, id: "theme-token", why: "0.2's theme is keyed by the theme's own paths, so names taken apart from it change: write each access in full" }));

  // ---- GlobalStyle, ThemeProvider, the types
  const global = localsOf("GlobalStyle")[0];
  if (global !== undefined) {
    const jsx = new RegExp(String.raw`<${global}\s*/>`, "g");
    if (f.modules.css !== undefined) each(jsx, (m) => {
      sheet = true;
      add({ from: m.index, to: m.index + m[0].length, id: "global-style", text: "", note: "the css adapter's theme.css holds what GlobalStyle held" });
    });
  }
  for (const l of localsOf("theme"))
    each(new RegExp(String.raw`(?<=<ThemeProvider\b[^>]*?\s)theme\s*=\s*\{\s*${l}\s*\}`, "g"), (m) => {
      typed = true;
      add({ from: m.index, to: m.index + m[0].length, id: "theme-provider", text: `theme={${use("providerTheme")}}` });
    });
  each(/(?<![\w$.])declare\s+module\s+(["'])[^"'\n]*\1\s*\{[^{}]*interface\s+DefaultTheme/g, (m) => {
    if (!text.slice(m.index, m.index + m[0].length).includes("styled-components")) return;
    typed = true;
    add({ from: m.index, to: m.index + m[0].length, id: "styled-types", why: `delete this augmentation: import type {} from "${f.modules.styled}/default-theme" types props.theme` });
  });

  // ---- what the file imports now
  // a name is still needed where it stays as written (also where there is no line for it) or where a new line writes it
  const still = (local: string): boolean => [...code.matchAll(new RegExp(String.raw`(?<![\w$.])${local.replace(/\$/g, "\\$")}(?![\w$:])`, "g"))].some((m) => !covered(m.index!) || edits.some((e) => m.index! >= e.from && m.index! < e.to && (e.text === undefined || new RegExp(String.raw`(?<![\w$.])${local}(?![\w$])`).test(e.text))));
  const named = new Map<string, string>();
  for (const [local, imported] of bound) {
    if (!(imported === "theme" || (imported === "GlobalStyle" && f.modules.css === undefined))) continue;
    if (still(local)) named.set(imported, local);
  }
  for (const n of needs) named.set(n, aliases.get(n)!);
  const specifiers = [...named].sort((a, b) => byText(a[0], b[0])).map(([n, local]) => (n === local ? n : `${n} as ${local}`));
  const statements = [
    ...(specifiers.length === 0 ? [] : [`import { ${specifiers.join(", ")} } from "${f.modules.styled}";`]),
    ...(edits.some((e) => e.text === "css") && !/(?<![\w$.])import\s[^;'"]*(?<![\w$])css(?![\w$])[^;'"]*from\s*["']styled-components["']/.test(text) ? ['import { css } from "styled-components";'] : []),
    ...(typed ? [`import type {} from "${f.modules.styled}/default-theme";`] : []),
    ...(sheet && f.modules.css !== undefined ? [`import "${f.modules.css}";`] : []),
  ];

  const snippet = (at: number): string => {
    const from = text.lastIndexOf("\n", at - 1) + 1;
    const end = text.indexOf("\n", at);
    const line = text.slice(from, end === -1 ? text.length : end).trim();
    return line.length > 120 ? `${line.slice(0, 117)}...` : line;
  };
  const hit = (id: string, at: number, now: string): StyledHit => ({ id, line: lineOf(text, at), snippet: snippet(at), now });
  const out: StyledHit[] = [];
  if (imports.length > 0)
    imports.forEach((i, k) => out.push(hit("import-styled", i.from + text.slice(i.from, i.to).lastIndexOf("from"), k === 0 && statements.length > 0 ? `write \`${statements.join(" ")}\` in place of this import` : `delete this import${statements.length > 0 ? ": the one on the first such line holds its names" : ""}`)));
  else if (statements.length > 0) out.push({ id: "import-add", line: 1, snippet: snippet(0), now: `add \`${statements.join(" ")}\` to the file's imports` });
  for (const e of edits.sort((a, b) => a.from - b.from)) {
    const old = text.slice(e.from, e.to);
    const line = text.slice(text.lastIndexOf("\n", e.from - 1) + 1, e.from);
    const nth = line.split(old).length - 1;
    const same = edits.filter((x) => x.text !== e.text && lineOf(text, x.from) === lineOf(text, e.from) && text.slice(x.from, x.to) === old).length > 0;
    const shown = old.replace(/\s+/g, " ").replace(/`/g, "'");
    out.push(hit(e.id, e.from, e.text === undefined ? `no 0.2 line for \`${shown}\`: ${e.why}` : e.text === "" ? `delete \`${shown}\` (${e.note})` : `write \`${e.text}\` in place of \`${shown}\`${same ? ` (the ${["first", "second", "third", "fourth"][nth] ?? `${nth + 1}th`} on the line)` : ""}${e.note === undefined ? "" : ` (${e.note})`}`));
  }
  return out;
}

/** The same lines for the whole theme, listed where nothing was scanned or besides the scan: what an app can have written, with the names this theme makes. */
export function styledTable(f: StyledFacts): ReportItem {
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
  return { kind: "call-site", path: "styled.usages", source: {}, what: "what 0.1's styled-components output gave an app, and the 0.2 line of each (the names are this theme's)", fix: "write the 0.2 line where the 0.1 one stands (--scan names the places)", entries };
}
