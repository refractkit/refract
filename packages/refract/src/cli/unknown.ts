// The names in an app's files that start as a utility of the theme does and are none (ADR 0007 decision 8). A false report is worse than a missed one, so only what has a fix that works is said:
// prefixes in the wrong order, a class of a family the theme doesn't list, a prefix or a token a family leaves out, a typo of a class, a step or a number that no token has, and a name built from parts. Judged once, against the classes of every theme of the run.
import type { UtilityFacts } from "../build.js";

/** How many names one message lists. */
const LISTED = 10;
/** A built theme: `file`, where its `utilities` go, as a message names it; `json`: a theme written as data; `none`: its own `utilities: null`. */
export interface JudgedTheme {
  name: string;
  facts: UtilityFacts;
  file?: string;
  json?: boolean;
  none?: boolean;
}
export interface UnknownInput {
  themes: readonly JudgedTheme[];
  written: { uses: readonly { name: string; file: string }[]; defined: ReadonlySet<string>; roots: ReadonlySet<string>; places: (file: string) => ReadonlyMap<string, readonly Place[]> };
  /** The classes of the themes that are no utility (components and their parts, as the manifests name them) and the classes in the themes' own files. */
  own: ReadonlySet<string>;
}
export interface UnknownFile {
  file: string;
  line: number;
  problem: string;
  fix: string;
  names: { name: string; line: number; fix: string; file?: string }[];
}
/** What to do about a name; `family`: the one its theme doesn't list. */
interface Said {
  fix: string;
  family?: string;
  theme?: JudgedTheme;
}

/** What to say of each file that writes such a name, the names in the order of their lines; then of each family that no theme lists, once for all files. */
export function unknownFiles({ themes, written, own }: UnknownInput): UnknownFile[] {
  const { lead } = themes[0]!.facts;
  if (lead === "" && !themes.some((t) => t.facts.used)) return [];
  const made = new Set(themes.flatMap((t) => [...t.facts.made]));
  /** The names written as classes: with all of them known, a fix covers those that need the same family. */
  const together = new Set<string>();
  const check = judge(themes, new Set(written.uses.map((u) => u.name)), written.defined, together);
  const roots = [...written.roots];
  /** What to say of a name, worked out once. */
  const said = new Map<string, Said | null>();

  const say = (name: string, built: boolean): Said | undefined => {
    const key = built ? `${name} +` : name;
    let fix = said.get(key);
    if (fix === undefined) said.set(key, (fix = check(name.slice(lead.length), built) ?? null));
    return fix ?? undefined;
  };
  /** The names of each file that something could be said of. */
  const suspects = new Map<string, string[]>();
  for (const { name, file } of written.uses) {
    if (!name.startsWith(lead) || made.has(name) || own.has(name) || written.defined.has(name) || roots.some((r) => name.startsWith(r))) continue;
    if (say(name, false) === undefined && say(name, true) === undefined) continue;
    let list = suspects.get(file);
    if (list === undefined) suspects.set(file, (list = []));
    list.push(name);
  }
  const files = new Map<string, UnknownFile["names"]>();
  const families = new Map<string, UnknownFile["names"]>();
  const themeOf = new Map<string, JudgedTheme | undefined>();
  // the file is read once more, whatever the number of its names
  const read = [...suspects].map(([file, list]) => [file, list, written.places(file)] as const);
  for (const [, list, places] of read) for (const name of list) if (places.get(name)?.some((p) => p.built !== true)) together.add(name.slice(lead.length));
  said.clear();
  for (const [file, list, places] of read) {
    for (const name of list) {
      for (const place of places.get(name) ?? []) {
        const x = say(name, place.built === true);
        if (x === undefined) continue;
        const [group, key] = x.family === undefined ? [files, file] : [families, x.family];
        if (x.family !== undefined) themeOf.set(key, x.theme);
        let names = group.get(key);
        if (names === undefined) group.set(key, (names = []));
        // of a family, a name's first place is enough
        if (x.family === undefined || !names.some((n) => n.name === name)) names.push({ name, line: place.line, fix: x.fix, ...(x.family !== undefined && { file }) });
        break;
      }
    }
  }
  const list = (names: UnknownFile["names"]): string => {
    const rest = names.length - LISTED;
    return `${names.slice(0, LISTED).map((x) => `${q(x.name)} (${x.file === undefined ? "line " : `${x.file}:`}${x.line})`).join(", ")}${rest > 0 ? ` and ${rest} more` : ""}`;
  };
  const inFiles = [...files].map(([file, names]) => {
    names.sort((a, b) => a.line - b.line || (a.name < b.name ? -1 : 1));
    const shown = names.slice(0, LISTED);
    const problem = `no utility class of this theme: ${list(names)}`;
    const fixes = [...new Set(shown.map((x) => x.fix))].map((fix) => `${shown.filter((x) => x.fix === fix).map((x) => x.name).join(", ")}: ${fix}`);
    return { file, line: names[0]!.line, problem, fix: names.length === 1 ? names[0]!.fix : fixes.join("; "), names };
  });
  const ofFamilies = [...families].sort(([a], [b]) => (a < b ? -1 : 1)).map(([family, names]) => {
    const [{ file, line, fix }] = names as [UnknownFile["names"][number]];
    return { file: file!, line, problem: `${themeOf.get(family)?.file === undefined ? "the theme's utilities" : `the utilities of ${themeOf.get(family)!.file}`} don't list the family ${family}, so ${names.length === 1 ? "this class does" : "these classes do"} nothing: ${list(names)}`, fix, names };
  });
  return [...inFiles, ...ofFamilies];
}

/** Where a file writes a name as a class: its line, and whether it is the start of a name built from parts (`"x-p-" + size`). */
export interface Place {
  line: number;
  built?: boolean;
}

/** Files whose names are not read for this: prose and data. */
export const NOT_CODE = /\.(?:md|mdx|txt|svg|json|jsonc|ya?ml|toml|snap)$/i;
const SHEET = /\.(?:css|scss|sass|less|styl)$/i;
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A name that stands alone between spaces or quotes and starts with `lead`. The literal comes first, so a file is searched for it and not tried at every character. */
export const nameIn = (lead: string): RegExp => {
  const start = lead === "" ? "(?<![^\\s\"'`])" : `${escape(lead)}(?<![^\\s"'\`]${escape(lead)})`;
  return new RegExp(`${start}[^\\s"'\`<>{}(),;\\\\$]+(?=$|[\\s"'\`;]|\\$\\{)`, "g");
};
export const trimName = (s: string): string => s.replace(/[.:]+$/, "");

// ---- where a file writes a class

/**
 * A comment, or a string: the comments' markers inside a string open none. A quoted string ends on its line, but an attribute's value and a template literal go over several. A `'` after a letter is an
 * apostrophe of a text, not the start of a string.
 */
const TOKEN = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<![:\\])\/\/[^\n]*|(?<==\s{0,8})(?:"[^"]*"|'[^']*')|"(?:\\.|[^"\\\n])*"|(?<![\p{L}\p{N}])'(?:\\.|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*`|@apply\s[^;{}\n]*/gu;
/** The code before a value that makes it a class: a `class` or `className` attribute or property (`:class`, `class:list`, `[class]`, `[ngClass]` too). */
const ATTRIBUTE = /(?:(?<![\w$-])class(?:Name)?(?::list)?|\[(?:class|ngClass)\])\s*(?:\+?=|:)\s*$/;
/** The code before a `(` that makes its arguments classes. */
const CALL = /(?:(?<![\w$.])(?:clsx|cn|cx|classnames|classNames|twMerge|twJoin|cva|tv)|\bclassList\.(?:add|remove|toggle|replace|contains))\s*$/;
/** A `class` attribute of a tag written inside a string. */
const MARKUP = /<[a-zA-Z][^<>]*?(?<![\w-])class(?:Name)?=\\?["']([^"'<>\\]*)/g;
/** How much of the code before a string or a bracket is read. */
const BACK = 80;

/** One string a file writes as classes. `unit`: the attribute, or the whole expression or call it stands in. `alone`: it is the whole value of its attribute. `asks`: a call that only reads or drops classes (`classList.contains`). */
export interface ClassString {
  body: string;
  /** Where the body starts, and where the code goes on after the string. */
  start: number;
  after: number;
  unit: number;
  alone: boolean;
  asks: boolean;
  lineAt: (i: number) => number;
}

/**
 * The names a file writes as classes, each with its first place (and the first as the start of a built name): in a `class` or `className` attribute or its expression, in a class-list call (nested
 * calls and objects too) and after `@apply`. A string anywhere else, and the text of a page, are none. One pass over the file, with the brackets counted; no parser.
 */
export function classPlaces(file: string, text: string, lead: string): Map<string, Place[]> {
  const out = new Map<string, Place[]>();
  const names = nameIn(lead);
  eachClassString(file, text, ({ body, start, after, lineAt }) => {
    for (const x of body.matchAll(names)) {
      const name = trimName(x[0]);
      const end = x.index + x[0].length;
      // built from parts: `"x-p-" + size`, `x-p-${size}`
      const built = x[0].endsWith("-") && (body.startsWith("${", end) || (end === body.length && /^\s*\+/.test(text.slice(after, after + 8))));
      let places = out.get(name);
      if (places === undefined) out.set(name, (places = []));
      if (!places.some((p) => (p.built === true) === built)) places.push({ line: lineAt(start + x.index), ...(built && { built }) });
    }
  });
  return out;
}

/** Each string a file writes as classes, in order: what `classPlaces` reads the names from. */
export function eachClassString(file: string, text: string, visit: (s: ClassString) => void): void {
  const sheet = SHEET.test(file);
  /** For each open bracket, whether what stands in it is a class, the outermost such bracket it is in, and whether that call only asks. */
  const open: { bracket: string; classes: boolean; unit: number; asks: boolean }[] = [];
  let units = 0;
  /** The end of the code so far, with the strings emptied and the comments gone. */
  let before = "";
  let from = 0;
  let line = 1;
  let counted = 0;
  const lineAt = (i: number): number => {
    for (; counted < i; counted++) if (text.charCodeAt(counted) === 10) line++;
    return line;
  };
  const code = (to: number): void => {
    const piece = before + text.slice(from, to);
    for (let i = before.length; i < piece.length; i++) {
      const c = piece[i]!;
      if (c === "(" || c === "{" || c === "[") {
        const context = piece.slice(Math.max(0, i - BACK), i);
        const outer = open[open.length - 1];
        if (outer?.classes === true) open.push({ ...outer, bracket: c });
        else open.push({ bracket: c, classes: ATTRIBUTE.test(context) || (c === "(" && CALL.test(context)), unit: ++units, asks: /\bclassList\.(?:contains|remove|replace)\s*$/.test(context) });
      } else if (c === ")" || c === "}" || c === "]") {
        const bracket = c === ")" ? "(" : c === "}" ? "{" : "[";
        let n = open.length - 1;
        while (n >= 0 && open[n]!.bracket !== bracket) n--;
        if (n >= 0) open.length = n;
      }
    }
    before = piece.slice(-BACK);
  };
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index;
    const apply = m[0].startsWith("@apply");
    const quote = m[0][0]!;
    code(at);
    from = at + m[0].length;
    if (!apply && quote !== '"' && quote !== "'" && quote !== "`") continue;
    const inside = open[open.length - 1];
    const classes = apply || (!sheet && (inside?.classes === true || ATTRIBUTE.test(before)));
    const value = !apply && ATTRIBUTE.test(before.replace(/\{\s*$/, "")) && !/^\s*(?:[+?]|&&|\|\|)/.test(text.slice(from, from + 8));
    before = (before + (apply ? "@apply" : `${quote}${quote}`)).slice(-BACK);
    if (classes) visit({ body: apply ? m[0].slice(6) : m[0].slice(1, -1), start: at + (apply ? 6 : 1), after: from, unit: inside?.classes === true ? inside.unit : ++units, alone: value, asks: inside?.asks === true, lineAt });
    else if (!sheet && m[0].includes("class"))
      for (const tag of m[0].matchAll(MARKUP)) {
        const end = tag.index + tag[0].length;
        visit({ body: tag[1]!, start: at + end - tag[1]!.length, after: from, unit: ++units, alone: /^\\?["']/.test(m[0].slice(end)) && end < m[0].length - 1, asks: false, lineAt });
      }
  }
}

/** The classes a stylesheet nests under with `&-` or `&_`: every name that starts as one is the file's own. */
export function nestedRoots(text: string, lead: string): string[] {
  const out = new Set<string>();
  const stack: string[][] = [];
  const cls = new RegExp(`\\.(${escape(lead)}[\\w-]+)`, "g");
  let from = 0;
  for (const m of text.matchAll(/[{};]/g)) {
    const head = text.slice(from, m.index);
    from = m.index + 1;
    if (m[0] === "}") stack.pop();
    else if (m[0] === "{") {
      if (/&[-_]/.test(head)) for (const c of stack.flat()) out.add(c);
      stack.push([...head.matchAll(cls)].map((x) => x[1]!));
    }
  }
  return [...out];
}

// ---- the judgment

/** Whether one edit (a character added, dropped, changed, or two swapped) turns `a` into `b`. */
export function oneEdit(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
const STEP = /^(?:\d*x*[sl]|sm|md|lg|m)$/;
const NUMBER = /^\d+(?:\.\d+)?(?:\/\d+)?$/;
/** Two values that differ in a number, or in the step of a scale, are two values, not a typo; so are a value and its negative. */
const apart = (a: string, b: string): boolean => {
  if (a.startsWith("-") !== b.startsWith("-")) return true;
  const x = a.split("-");
  const y = b.split("-");
  const step = (p: string): boolean => p === "none" || STEP.test(p);
  return x.length === y.length && x.some((p, i) => p !== y[i] && (NUMBER.test(p) || NUMBER.test(y[i]!) || (step(p) && step(y[i]!))));
};

type Entry = UtilityFacts["names"][number];
const q = (s: string): string => JSON.stringify(s);
/** What a name of one property starts with: `p-`, `-mt-`, `bg-`. */
export const headOf = (e: Entry): string | undefined => {
  const h = `${e.negative === true ? "-" : ""}${e.short ?? e.property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}-`;
  return e.value.startsWith(h) ? h : undefined;
};
const covers = (entry: string, path: string): boolean => `.${path}.`.includes(`.${entry}.`);

/** A scale's steps from small to large (`xs sm md lg xl 2xl`), the rest by name after them. */
const stepRank = (v: string): number => {
  const i = ["3xs", "2xs", "xxs", "xs", "sm", "md", "lg", "xl", "xxl"].indexOf(v);
  const n = /^(\d+)xl$/.exec(v);
  return i >= 0 ? i : n === null ? 100 : 10 + Number(n[1]);
};
export const byStep = (a: string, b: string): number => stepRank(a) - stepRank(b) || a.localeCompare(b, "en", { numeric: true });
/** By the last part of each, the step of a scale: `p-sm` before `p-md`. */
const bySize = (a: string, b: string): number => byStep(a.slice(a.lastIndexOf("-") + 1), b.slice(b.lastIndexOf("-") + 1));

/** A value as a theme file writes it. */
const source = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(source).join(", ")}]`;
  if (typeof v !== "object" || v === null) return JSON.stringify(v);
  const entries = Object.entries(v).map(([k, x]) => `${k}: ${source(x)}`);
  return entries.length === 0 ? "{}" : `{ ${entries.join(", ")} }`;
};
/** The same in a JSON file. */
const data = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(data).join(", ")}]`;
  if (typeof v !== "object" || v === null) return JSON.stringify(v);
  const entries = Object.entries(v).map(([k, x]) => `${q(k)}: ${data(x)}`);
  return entries.length === 0 ? "{}" : `{ ${entries.join(", ")} }`;
};
type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);
/** A family's settings, `include` as `{ properties, tokens }`. */
const familyOf = (v: unknown): Dict => (isDict(v) ? { ...v, ...(Array.isArray(v["include"]) && { include: { tokens: v["include"] } }) } : {});
/** What a child writes over `parent` to have `want`: what differs, and `null` for what goes. */
const over = (parent: unknown, want: Dict): Dict => {
  const p = isDict(parent) ? parent : {};
  const out: Dict = {};
  for (const [k, v] of Object.entries(want)) if (JSON.stringify(p[k]) !== JSON.stringify(v)) out[k] = isDict(v) && isDict(p[k]) ? over(p[k], v) : v;
  for (const [k, v] of Object.entries(p)) if (v !== null && !(k in want)) out[k] = null;
  return out;
};
/** What a name needs of a family's lists: words added, or taken out (`exclude`). */
interface Need {
  theme: number;
  family: string;
  /** The theme doesn't list the family. */
  absent?: true;
  lists: { path: readonly string[]; word: string; out?: true }[];
}
/** `"a"`, `"a" or "b"`, `"a", "b" or "c"`. */
const either = (words: readonly string[]): string => (words.length === 1 ? words[0]! : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]!}`);

/** The judgment of a name (bare, without the theme prefix) that a file writes as a class: what to do about it, or nothing. */
// `together`: the names the files write as classes, once they are known: what several of them need of one family is one fix
export function judge(themes: readonly JudgedTheme[], written: ReadonlySet<string>, defined: ReadonlySet<string>, together: ReadonlySet<string>): (name: string, built: boolean) => Said | undefined {
  const lead = themes[0]!.facts.lead;
  const bare = new Set(themes.flatMap((t) => [...t.facts.made].map((x) => x.slice(lead.length))));
  const kept = themes.flatMap((t) => [...(t.facts.keep?.names ?? [])]);
  /** A value the themes make → its entry and theme; the prefixes each family lists, read off the classes. */
  const byValue = new Map<string, { entry: Entry; theme: number }>();
  const listed = new Map<string, Set<string>>();
  const heads = new Set<string>();
  themes.forEach((t, theme) => {
    for (const e of t.facts.names) {
      if (!byValue.has(e.value)) byValue.set(e.value, { entry: e, theme });
      const h = headOf(e);
      if (h !== undefined) heads.add(h);
      if (!listed.has(e.family)) listed.set(e.family, new Set());
    }
    for (const x of t.facts.made) {
      const parts = x.slice(t.facts.lead.length).split(":");
      const e = byValue.get(parts.pop()!);
      if (e !== undefined) for (const p of parts) listed.get(e.entry.family)!.add(p);
    }
  });
  /** The classes of the mixins the themes list: what is made and is no family's. */
  const mixins = [...bare].filter((x) => !x.includes(":") && !byValue.has(x));
  let prefixes: Map<string, readonly [key: string, word: string]> | undefined;
  const all = new Map<number, Map<string, Entry>>();
  const every = (i: number): Map<string, Entry> => all.get(i) ?? all.set(i, new Map(themes[i]!.facts.all().map((e) => [e.value, e]))).get(i)!;
  const any = (value: string): boolean => themes.some((_, i) => every(i).has(value));
  const single = (p: string): readonly [string, string] | undefined => {
    prefixes ??= new Map(themes.flatMap((t) => t.facts.prefixes().map(([pre, key, word]) => [pre, [key, word]] as const)));
    const known = prefixes.get(p);
    if (known !== undefined) return known;
    // an attribute form is listed as it is written, unless a state holds it
    const attr = /^(group-)?((?:data|aria)-[a-z0-9-]+(?:=[\w-]+)?)$/.exec(p);
    return attr === null || (attr[2]!.startsWith("aria-") && attr[2]!.endsWith("=true")) || themes.some((t) => t.facts.members[attr[2]!] !== undefined) ? undefined : ["states", p];
  };
  /** Which prefixes can't stand in one class with another of their kind. */
  const kind = (p: string): string | undefined => {
    const [key, word] = single(p)!;
    if (key === "at") return "at";
    if (key === "containers") return word.split("/")[0]!;
    if (key === "modes") return `mode ${word.split("=")[0]!}`;
    return word === "rtl" || word === "ltr" ? "dir" : undefined;
  };
  const where = (i: number): string => (themes.length > 1 ? ` in the theme ${themes[i]!.name}` : "");
  /** The classes a typo may be of, up to three. */
  const write = (...x: string[]): string => `write ${either(x.slice(0, 3).map((n) => q(lead + n)))}`;
  const classes = [...bare].map((x) => {
    const i = x.lastIndexOf(":");
    return { x, pre: x.slice(0, i + 1), v: x.slice(i + 1) };
  });
  const stackOf = (name: string): string | undefined => {
    for (const t of themes) {
      const s = t.facts.read(name);
      if (s !== undefined) return `${s.prefix}:${s.entry.value}`;
    }
    return undefined;
  };
  /** What a class of a listed family needs, whose token or property the family's `include` or `exclude` leaves out. */
  const leftOut = (value: string, pres: readonly string[]): Need | undefined => {
    for (const [theme, t] of themes.entries()) {
      const e = every(theme).get(value);
      if (e === undefined || e.token === undefined || !listed.has(e.family) || !pres.every((p) => listed.get(e.family)!.has(p))) continue;
      const written = (t.facts.settings as Dict)[e.family];
      if (!isDict(written)) continue;
      const f = familyOf(written) as { include?: { properties?: readonly string[]; tokens?: unknown }; exclude?: readonly string[] };
      const lists: Need["lists"] = (f.exclude ?? []).filter((x) => covers(x, e.token!)).map((word) => ({ path: ["exclude"], word, out: true }));
      const { properties, tokens } = f.include ?? {};
      if (properties !== undefined && !properties.some((p) => p === e.short || p === e.property)) lists.push({ path: ["include", "properties"], word: e.short === undefined || e.short.includes("-") ? e.property : e.short });
      if (Array.isArray(tokens) && !(tokens as string[]).some((x) => covers(x, e.token!))) lists.push({ path: ["include", "tokens"], word: e.token });
      if (lists.length > 0) return { theme, family: e.family, lists };
    }
    return undefined;
  };
  /** The words a family's lists miss for these prefixes; undefined: they can't stand in one class, or one is no prefix. */
  const wordsFor = (pres: readonly string[], has: (p: string) => boolean): Need["lists"] | undefined => {
    if (!pres.every((p) => single(p) !== undefined)) return undefined;
    const kinds = pres.map(kind).filter((k) => k !== undefined);
    // two prefixes of one kind never stack
    if (new Set(pres).size < pres.length || new Set(kinds).size < kinds.length) return undefined;
    return pres.filter((p) => !has(p)).map((p) => {
      const [key, word] = single(p)!;
      return { path: [key], word: key === "modes" && p.endsWith("=on") ? p.slice(0, -3) : key === "modes" ? p : word };
    });
  };
  /** The families a theme lists. */
  const listsOf = (theme: number): Dict => {
    const { settings, starter } = themes[theme]!.facts;
    return (settings === true ? starter : settings) as Dict;
  };
  /**
   * What a class of a family the theme doesn't list needs: the family, with its prefixes. A single word (`acme-flex`, `acme-hidden`) is as likely a class of the app's own, so only a name of two words or more, or one
   * with a prefix, is said (`acme-w-full`, `acme-items-center`, `acme-md:flex`).
   */
  const absent = (value: string, pres: readonly string[]): Need | undefined => {
    const lists = wordsFor(pres, () => false);
    if (lists === undefined || (pres.length === 0 && !value.includes("-"))) return undefined;
    for (const theme of themes.keys()) {
      const family = every(theme).get(value)?.family;
      if (family === undefined || (listsOf(theme)[family] ?? undefined) !== undefined) continue;
      return { theme, family, absent: true, lists };
    }
    return undefined;
  };
  /** What a class needs whose family doesn't list its prefixes. */
  const unlisted = (value: string, pres: readonly string[]): Need | undefined => {
    const made = byValue.get(value);
    if (made === undefined) return undefined;
    const lists = wordsFor(pres, (p) => listed.get(made.entry.family)!.has(p));
    // with all of them listed there is nothing to add
    return lists === undefined || lists.length === 0 ? undefined : { theme: made.theme, family: made.entry.family, lists };
  };
  const needOf = (name: string): Need | undefined => {
    const pres = name.split(":");
    const value = pres.pop()!;
    if (stackOf(name) !== undefined || bare.has(name)) return undefined;
    return bare.has(value) ? unlisted(value, pres) : any(value) ? (leftOut(value, pres) ?? absent(value, pres)) : undefined;
  };
  /** What every written name needs, worked out once they are known. */
  let needs: Need[] | undefined;
  /** A family's settings with what `need` and the other written names add to its lists. */
  const wanted = (need: Need): { want: Dict; lists: Need["lists"] } => {
    if (together.size > 0) needs ??= [...together].flatMap((x) => needOf(x) ?? []);
    const { theme, family } = need;
    const lists = [...(needs ?? []), need]
      .filter((n) => n.theme === theme && n.family === family)
      .flatMap((n) => n.lists)
      .filter((x, i, all) => all.findIndex((y) => y.word === x.word && y.path.join() === x.path.join()) === i);
    const want: Dict = structuredClone(familyOf(listsOf(theme)[family]));
    for (const { path, word, out } of lists) {
      let at = want;
      for (const k of path.slice(0, -1)) at = (at[k] ??= {}) as Dict;
      const k = path[path.length - 1]!;
      const list = (at[k] ?? []) as string[];
      at[k] = out ? list.filter((x) => x !== word) : [...list, word];
      if ((at[k] as string[]).length === 0) delete at[k];
    }
    return { want, lists };
  };
  /** The one fix for what every written name needs of the family: words for the theme's own lists; where a list is the parent's or none is written, the whole value, since a child's list replaces its parent's. */
  const fixOf = (need: Need): string => {
    const { theme, family: f } = need;
    const { starter, own, parent, settings } = themes[theme]!.facts;
    const { want, lists } = wanted(need);
    const child = own !== undefined;
    const mine = child ? own : settings;
    const at = `utilities.${f}`;
    const end = where(theme);
    const theirs = (parent === true ? starter : (parent ?? {})) as Dict;
    // what the child's `true` turned off, and the parent has as wanted
    const back = (key: string): string => `remove ${key}: true, so the parent theme's holds${end}`;
    const valueOf = (n: Need): unknown => {
      const w = wanted(n);
      return w.lists.length === 0 ? true : w.want;
    };
    // every family the names need and no list has: one value for `utilities` is right for all their messages
    const more = need.absent ? Object.fromEntries([...(needs ?? []), need].filter((n) => n.absent && n.theme === theme).sort((a, b) => (a.family < b.family ? -1 : 1)).map((n) => [n.family, valueOf(n)])) : { [f]: want };
    if (mine === true) {
      const all = { ...listsOf(theme), ...more };
      const value = child ? over(Object.fromEntries(Object.entries(theirs).map(([k, v]) => [k, isDict(v) ? familyOf(v) : v])), all) : all;
      return Object.keys(value).length === 0 ? back("utilities") : `write utilities: ${source(value)} in place of utilities: true${end}`;
    }
    const some = isDict(mine) && Object.keys(mine).length > 0;
    if (need.absent) return `${some ? `add ${f}: ${source(more[f])} to utilities` : `write utilities: ${source(more)}`}${end}`;
    const writes = isDict(mine) ? mine[f] : undefined;
    const has = (path: readonly string[]): boolean => path.reduce<unknown>((o, k) => (isDict(o) ? o[k] : undefined), familyOf(writes)) !== undefined;
    if (writes !== true && (!child || lists.every((x) => has(x.path)))) {
      const listAt = (path: readonly string[]): string => `${at}.${path[1] === "tokens" && isDict(writes) && Array.isArray(writes["include"]) ? "include" : path.join(".")}`;
      return `${lists.map((x) => (x.out ? `remove ${q(x.word)} from ${listAt(x.path)}` : `add ${q(x.word)} to ${listAt(x.path)}`)).join(" and ")}${end}`;
    }
    const whole = source(child ? over(familyOf(theirs[f]), want) : want);
    if (writes === true && whole === "{}") return back(at);
    if (writes === true) return `write ${at} as ${whole} in place of true${end}`;
    return some ? `write ${at} as ${whole}${end}` : `write utilities: { ${f}: ${whole} }${end}`;
  };
  /** The same for the families no list has: one value for `utilities` that is right for every message, as the theme's file is written. */
  const familyFix = (need: Need): string => {
    const { facts, json, none } = themes[need.theme]!;
    const { starter, own, parent, settings } = facts;
    const more: Dict = {};
    wanted(need); // works out what the other names need
    for (const n of [...(needs ?? []), need].filter((x) => x.absent && x.theme === need.theme).sort((a, b) => (a.family < b.family ? -1 : 1))) {
      const { want, lists } = wanted(n);
      more[n.family] = lists.length === 0 ? true : want;
    }
    const text = json === true ? data : source;
    const key = (k: string): string => (json === true ? q(k) : k);
    const mine = own ?? settings;
    if (mine === true || none === true) {
      const all = { ...listsOf(need.theme), ...more };
      const theirs = (parent === true ? starter : (parent ?? {})) as Dict;
      const value = own === undefined ? all : over(Object.fromEntries(Object.entries(theirs).map(([k, v]) => [k, isDict(v) ? familyOf(v) : v])), all);
      return `write ${key("utilities")}: ${text(value)} in place of ${key("utilities")}: ${none === true ? "null" : "true"}${where(need.theme)}`;
    }
    const some = isDict(mine) && Object.keys(mine).length > 0;
    return `${some ? `add ${key(need.family)}: ${text(more[need.family])} to utilities` : `write ${key("utilities")}: ${text(more)}`}${where(need.theme)}`;
  };
  /** What a name of any property starts with, in the themes or not: a name that starts as one is no typo of another property's. */
  let shorts: string[] | undefined;
  const startOf = (value: string): string | undefined => {
    shorts ??= [...new Set(themes.flatMap((_, i) => [...every(i).values()].flatMap((e) => headOf(e) ?? [])))].sort((a, b) => b.length - a.length);
    return shorts.find((h) => value.startsWith(h));
  };
  /** `x` is a typo of a class `v`: not of one that is a property's bare short (`gap-x`), nor of another property's. */
  // nor the writing of a BEM modifier (`text--lg`); a negative is a typo only under a head a negative has
  const typo = (x: string, v: string): boolean => !heads.has(`${v}-`) && !/.(?:--|__)/.test(x) && (x.startsWith("-") ? startOf(x) : (startOf(x) ?? startOf(v))) === startOf(v);
  const fixFor = (name: string, built: boolean): string | Need | undefined => {
    const pres = name.split(":");
    const value = pres.pop()!;
    const head = [...heads].find((h) => value.startsWith(h));
    if (built) {
      // silent when a whole class with the same start is written somewhere, kept, or defined by the files
      if (lead === "" || !name.endsWith("-") || (head === undefined && !mixins.some((m) => m.startsWith(name))) || !pres.every((p) => single(p) !== undefined)) return undefined;
      const example = classes
        .filter((c) => c.x.startsWith(name))
        .map((c) => c.x)
        .sort(bySize)[0];
      const stem = lead + name;
      if (example === undefined || kept.some((x) => x.startsWith(stem)) || [...written].some((x) => x.startsWith(stem) && bare.has(x.slice(lead.length))) || [...defined].some((x) => x.startsWith(stem))) return undefined;
      return `a name built from parts is not found: write the names whole, or list them in utilities.keep without the theme prefix, as ${q(example)}`;
    }
    const stack = stackOf(name);
    if (bare.has(name) || stack === name) return undefined;
    // another state or selector after a class (`x-p-lg:hover`) is that class
    if (pres.length > 0 && bare.has(name.slice(0, name.lastIndexOf(":")))) return undefined;
    const known = pres.every((p) => single(p) !== undefined);
    if (known && pres.length > 0 && mixins.includes(value)) return `a mixin class takes no prefix: write ${q(lead + value)}, or put the condition in the mixin`;
    const lower = name.toLowerCase();
    if (lead === "") {
      // beside any other library: only a typo of a token's name, of four letters or more
      if (head === undefined || any(value)) return undefined;
      const at = name.slice(0, name.length - value.length);
      const w = value.slice(head.length);
      const found: string[] = [];
      for (const [v, { entry }] of byValue) {
        const token = v.slice(head.length);
        if (entry.token !== undefined && v.startsWith(head) && /^[a-z]{4,}$/i.test(token) && oneEdit(w, token) && !apart(w, token) && bare.has(at + v) && typo(value, v)) found.push(at + v);
      }
      if (found.length === 0) return undefined;
      return found.includes(lower) ? write(lower) : write(...found.sort(bySize));
    }
    // a capital letter typed in a class
    if (bare.has(lower)) return write(lower);
    if (stack !== undefined) return write(stack);
    // a class of the theme under prefixes its family leaves out, or one its lists leave out; any other utility the catalogue knows is no typo
    if (bare.has(value) ? known && pres.length > 0 : any(value)) return needOf(name);
    // a spacing class with no step
    const steps = known ? classes.filter(({ x, v }) => x.startsWith(`${name}-`) && byValue.get(v)?.entry.family === "spacing" && byValue.get(v)!.entry.token !== undefined && headOf(byValue.get(v)!.entry) === `${value}-`).map((c) => c.x).sort(bySize) : [];
    if (steps.length > 0) {
      const md = Math.max(steps.indexOf(`${name}-md`), 1);
      return `${write(...steps.slice(md - 1))}: a spacing class names its size`;
    }
    const under = name.slice(0, name.length - value.length);
    // a typo in the value, or (under a prefix that is none) in the prefixes
    const found = classes.filter(({ x, pre, v }) => (known ? pre === under && oneEdit(value, v) && !apart(value, v) && typo(value, v) : v === value && oneEdit(name, x))).map((c) => c.x);
    if (found.length > 0) return write(...found.sort(bySize));
    const group = value.slice(0, value.lastIndexOf("-") + 1);
    const start = head ?? (group !== "" && mixins.some((m) => m.startsWith(group)) ? group : undefined);
    if (known && start !== undefined && !bare.has(value)) {
      const rest = value.slice(start.length);
      if (STEP.test(rest) || NUMBER.test(rest)) return `no ${head === undefined ? "listed mixin" : "token or keyword"} has that name: write a class of the theme (refract check --list=utilities lists them)`;
    }
    return undefined;
  };
  return (name, built) => {
    const x = fixFor(name, built);
    if (x === undefined) return undefined;
    return typeof x === "string" ? { fix: x } : x.absent ? { fix: familyFix(x), family: `${x.family}${where(x.theme)}`, theme: themes[x.theme]! } : { fix: fixOf(x) };
  };
}
