// The names in an app's files that start as a utility of the theme does and are none (ADR 0007 decision 8). A false report is worse than a missed one, so only what has a fix that works is said:
// prefixes in the wrong order, a prefix or a token a family leaves out, a typo of a class, a step or a number that no token has, and a name built from parts. Judged once, against the classes of every theme of the run.
import type { UtilityFacts } from "../build.js";

/** How many names one message lists. */
const LISTED = 10;
export interface UnknownInput {
  themes: readonly { name: string; facts: UtilityFacts }[];
  written: { uses: readonly { name: string; file: string }[]; defined: ReadonlySet<string>; roots: ReadonlySet<string>; places: (file: string) => ReadonlyMap<string, readonly Place[]> };
  /** The classes of the themes that are no utility (components and their parts, as the manifests name them) and the classes in the themes' own files. */
  own: ReadonlySet<string>;
}
export interface UnknownFile {
  file: string;
  line: number;
  problem: string;
  fix: string;
  names: { name: string; line: number; fix: string }[];
}

/** What to say of each file that writes such a name, the names in the order of their lines. */
export function unknownFiles({ themes, written, own }: UnknownInput): UnknownFile[] {
  const { lead } = themes[0]!.facts;
  if (lead === "" && !themes.some((t) => t.facts.used)) return [];
  const made = new Set(themes.flatMap((t) => [...t.facts.made]));
  const check = judge(themes, new Set(written.uses.map((u) => u.name)), written.defined);
  const roots = [...written.roots];
  /** What to say of a name, worked out once. */
  const said = new Map<string, string | null>();
  const say = (name: string, built: boolean): string | undefined => {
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
  for (const [file, list] of suspects) {
    // the file is read once more, whatever the number of its names
    const places = written.places(file);
    for (const name of list) {
      for (const place of places.get(name) ?? []) {
        const fix = say(name, place.built === true);
        if (fix === undefined) continue;
        let names = files.get(file);
        if (names === undefined) files.set(file, (names = []));
        names.push({ name, line: place.line, fix });
        break;
      }
    }
  }
  return [...files].map(([file, names]) => {
    names.sort((a, b) => a.line - b.line || (a.name < b.name ? -1 : 1));
    const shown = names.slice(0, LISTED);
    const rest = names.length - shown.length;
    const problem = `no utility class of this theme: ${shown.map((x) => `${q(x.name)} (line ${x.line})`).join(", ")}${rest > 0 ? ` and ${rest} more` : ""}`;
    return { file, line: names[0]!.line, problem, fix: shown.map((x) => (names.length === 1 ? x.fix : `${x.name}: ${x.fix}`)).join("; "), names };
  });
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

/**
 * The names a file writes as classes, each with its first place (and the first as the start of a built name): in a `class` or `className` attribute or its expression, in a class-list call (nested
 * calls and objects too) and after `@apply`. A string anywhere else, and the text of a page, are none. One pass over the file, with the brackets counted; no parser.
 */
export function classPlaces(file: string, text: string, lead: string): Map<string, Place[]> {
  const out = new Map<string, Place[]>();
  const sheet = SHEET.test(file);
  const names = nameIn(lead);
  /** For each open bracket, whether what stands in it is a class. */
  const open: { bracket: string; classes: boolean }[] = [];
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
        open.push({ bracket: c, classes: open[open.length - 1]?.classes === true || ATTRIBUTE.test(context) || (c === "(" && CALL.test(context)) });
      } else if (c === ")" || c === "}" || c === "]") {
        const bracket = c === ")" ? "(" : c === "}" ? "{" : "[";
        let n = open.length - 1;
        while (n >= 0 && open[n]!.bracket !== bracket) n--;
        if (n >= 0) open.length = n;
      }
    }
    before = piece.slice(-BACK);
  };
  const find = (body: string, start: number, after: number): void => {
    for (const x of body.matchAll(names)) {
      const name = trimName(x[0]);
      const end = x.index + x[0].length;
      // built from parts: `"x-p-" + size`, `x-p-${size}`
      const built = x[0].endsWith("-") && (body.startsWith("${", end) || (end === body.length && /^\s*\+/.test(text.slice(after, after + 8))));
      let places = out.get(name);
      if (places === undefined) out.set(name, (places = []));
      if (!places.some((p) => (p.built === true) === built)) places.push({ line: lineAt(start + x.index), ...(built && { built }) });
    }
  };
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index;
    const apply = m[0].startsWith("@apply");
    const quote = m[0][0]!;
    code(at);
    from = at + m[0].length;
    if (!apply && quote !== '"' && quote !== "'" && quote !== "`") continue;
    const classes = apply || (!sheet && (open[open.length - 1]?.classes === true || ATTRIBUTE.test(before)));
    before = (before + (apply ? "@apply" : `${quote}${quote}`)).slice(-BACK);
    if (classes) find(apply ? m[0].slice(6) : m[0].slice(1, -1), at + (apply ? 6 : 1), from);
    else if (!sheet && m[0].includes("class")) for (const tag of m[0].matchAll(MARKUP)) find(tag[1]!, at + tag.index + tag[0].length - tag[1]!.length, from);
  }
  return out;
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
function oneEdit(a: string, b: string): boolean {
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
type Settings = { include?: unknown; exclude?: unknown };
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
/** Whether a list of a family (`states`, `include.properties`) is the parent theme's: `own` is what a child writes, undefined for a theme with no parent. */
const isParents = (own: unknown, ...path: readonly string[]): boolean => own !== undefined && own !== true && path.reduce<unknown>((o, k) => (typeof o === "object" && o !== null ? (o as Record<string, unknown>)[k] : undefined), own) === undefined;
/** `"a"`, `"a" or "b"`, `"a", "b" or "c"`. */
const either = (words: readonly string[]): string => (words.length === 1 ? words[0]! : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]!}`);

/** The judgment of a name (bare, without the theme prefix) that a file writes as a class: what to do about it, or nothing. */
export function judge(themes: readonly { name: string; facts: UtilityFacts }[], written: ReadonlySet<string>, defined: ReadonlySet<string>): (name: string, built: boolean) => string | undefined {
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
  /** A token a family's `include` or `exclude` leaves out. */
  const leftOut = (value: string, pres: readonly string[]): string | undefined => {
    for (const [i, t] of themes.entries()) {
      const e = every(i).get(value);
      if (e === undefined || !listed.has(e.family) || !pres.every((p) => listed.get(e.family)!.has(p))) continue;
      const settings = t.facts.settings;
      if (typeof settings !== "object" || settings === null) continue;
      const f = (settings as Record<string, Settings | true>)[e.family];
      if (typeof f !== "object" || e.token === undefined) continue;
      const at = `utilities.${e.family}`;
      const inc = Array.isArray(f.include) ? { tokens: f.include as unknown } : ((f.include ?? {}) as { properties?: readonly string[]; tokens?: unknown });
      const out = ((f.exclude ?? []) as string[]).filter((x) => covers(x, e.token!));
      const steps: string[] = [];
      if (out.length > 0) steps.push(`remove ${out.map(q).join(" and ")} from ${at}.exclude`);
      if (inc.properties !== undefined && !inc.properties.some((p) => p === e.short || p === e.property)) steps.push(`add ${q(e.short ?? e.property)} to ${at}.include.properties`);
      if (Array.isArray(inc.tokens) && !(inc.tokens as string[]).some((x) => covers(x, e.token!))) steps.push(`add ${q(e.token)} to ${at}.include${Array.isArray(f.include) ? "" : ".tokens"}`);
      const theirs = ["include", "exclude"].every((k) => isParents(t.facts.own, e.family, k));
      if (steps.length > 0) return `${steps.join(" and ")}${where(i)}${theirs ? "; the list is the parent theme's and yours replaces it, so write all of it" : ""}`;
    }
    return undefined;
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
  return (name, built) => {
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
    const made = byValue.get(value);
    if (made !== undefined && bare.has(value) && pres.length > 0 && known) {
      const kinds = pres.map(kind).filter((k) => k !== undefined);
      const missing = pres.filter((p) => !listed.get(made.entry.family)!.has(p));
      // two prefixes of one kind never stack, and with all of them listed there is nothing to add
      if (new Set(pres).size < pres.length || new Set(kinds).size < kinds.length || missing.length === 0) return undefined;
      const f = made.entry.family;
      const adds: Record<string, string[]> = {};
      for (const p of missing) {
        const [key, word] = single(p)!;
        (adds[key] ??= []).push(key === "modes" ? (p.endsWith("=on") ? p.slice(0, -3) : p) : word);
      }
      const { starter, own, settings: written } = themes[made.theme]!.facts;
      const settings = (written === true ? starter : written) as Record<string, unknown>;
      const family: Record<string, unknown> = settings[f] === true ? {} : { ...(settings[f] as Record<string, unknown>) };
      const inherited = Object.keys(adds).every((k) => isParents(own, f, k));
      if (written === true || inherited) {
        for (const [key, words] of Object.entries(adds)) family[key] = [...((family[key] as string[] | undefined) ?? []), ...words];
        // over a parent's families the one is enough, and in it the lists that change, whole: a child's list replaces its parent's
        if (inherited) return `write utilities: ${source({ [f]: Object.fromEntries(Object.keys(adds).map((k) => [k, family[k]])) })}${where(made.theme)}`;
        return `write utilities: ${source({ ...starter, [f]: family })} in place of utilities: true${where(made.theme)}`;
      }
      if (settings[f] === true) return `write utilities.${f} as ${source(adds)} in place of true${where(made.theme)}`;
      return `${Object.entries(adds)
        .flatMap(([key, words]) => words.map((word) => `add ${q(word)} to utilities.${f}.${key}`))
        .join(" and ")}${where(made.theme)}`;
    }
    // a utility the catalogue knows is no typo
    if (!bare.has(value) && any(value)) return leftOut(value, pres);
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
}
