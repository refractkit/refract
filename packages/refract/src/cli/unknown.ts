// The names in an app's files that start as a utility of the theme does and are none (ADR 0007 decision 8). A false report is worse than a missed one, so only what has a fix that works is said:
// prefixes in the wrong order, a prefix or a token a family leaves out, a typo of a class, a step or a number that no token has, and a name built from parts. Judged once, against the classes of every theme of the run.
import type { UtilityFacts } from "../build.js";

/** How many names one message lists. */
const LISTED = 10;
export interface UnknownInput {
  themes: readonly { name: string; facts: UtilityFacts }[];
  written: { uses: readonly { name: string; file: string }[]; defined: ReadonlySet<string>; roots: ReadonlySet<string>; places: (file: string, name: string) => readonly Place[] };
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
  const check = judge(themes, new Set(written.uses.map((u) => u.name)));
  const files = new Map<string, UnknownFile["names"]>();
  for (const { name, file } of written.uses) {
    if (!name.startsWith(lead) || made.has(name) || own.has(name) || written.defined.has(name) || [...written.roots].some((r) => name.startsWith(r))) continue;
    const value = name.slice(lead.length);
    // judged first as if in a class position, the widest reading: the file is read again only for a name that could be reported
    if (check(value, { line: 0, inClass: true }) === undefined && check(value, { line: 0, built: true }) === undefined) continue;
    for (const place of written.places(file, name)) {
      const fix = check(value, place);
      if (fix === undefined) continue;
      let names = files.get(file);
      if (names === undefined) files.set(file, (names = []));
      names.push({ name, line: place.line, fix });
      break;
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

/** A place a file writes a name where a class could be written. */
export interface Place {
  line: number;
  /** In a `class`, a class-list call or `@apply`; else only in a string of code. */
  inClass?: boolean;
  /** The start of a name built from parts (`"x-p-" + size`). */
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

// ---- where a file writes a name

/**
 * A comment, or a string: the comments' markers inside a string open none. A quoted string ends on its line, but an attribute's value and a template literal go over several.
 */
const TOKEN = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<![:\\])\/\/[^\n]*|(?<==\s{0,8})(?:"[^"]*"|'[^']*')|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*`|@apply\s[^;{}\n]*/g;
/** The code before a string that makes it a class list. */
const CLASS_BEFORE = /(?:\bclass(?:Name)?\s*[=:]\s*|\bclass(?:Name)?\s*=\s*\{[^{}]*|\b(?:clsx|cn|cx|classnames|classNames|twMerge)\([^()]*|\bclassList\.(?:add|toggle|replace)\([^()]*)$/;
/** The same inside a string that holds markup. */
const CLASS_INSIDE = /\bclass(?:Name)?=\\?["'][^"'<>]*$/;
/** An attribute, a property or an import whose value is no class, whatever it looks like. */
const OTHER_BEFORE = /(?:(?:\b(?:id|name|key|href|src|for|htmlFor|type|role|title|alt|slot|is|testId|testid)|(?<![\w-])(?:data|aria)-[\w-]+)\s*[=:]\s*\{?\s*|\b(?:from|import)\s*\(?\s*|\b(?:require|getElementById|getByTestId|createElement|define)\(\s*)$/;
/** How much of the code before a string is read: the strings in it are emptied first, so their length does not count. */
const BACK = 2000;

/**
 * Where a file writes `name` as a class could be written: in a string of code, or after `@apply`. In a stylesheet only `@apply` counts. An attribute that takes no class (`id`, `data-…`) and an import are none.
 */
export function placesOf(file: string, text: string, lead: string, name: string): Place[] {
  const out: Place[] = [];
  const sheet = SHEET.test(file);
  const names = nameIn(lead);
  /** The code so far, with the strings emptied and the comments gone. */
  let before = "";
  let from = 0;
  let line = 1;
  let counted = 0;
  const lineAt = (i: number): number => {
    for (; counted < i; counted++) if (text.charCodeAt(counted) === 10) line++;
    return line;
  };
  for (const m of text.matchAll(TOKEN)) {
    before = (before + text.slice(from, m.index)).slice(-BACK);
    from = m.index + m[0].length;
    const apply = m[0].startsWith("@apply");
    const quote = m[0][0]!;
    if (!apply && quote !== '"' && quote !== "'" && quote !== "`") continue;
    const body = apply ? m[0].slice(6) : m[0].slice(1, -1);
    const start = m.index + (apply ? 6 : 1);
    const inClass = apply || CLASS_BEFORE.test(before);
    const other = !apply && OTHER_BEFORE.test(before);
    before += apply ? "@apply" : `${quote}${quote}`;
    if ((sheet && !apply) || other) continue;
    for (const x of body.matchAll(names)) {
      if (trimName(x[0]) !== name) continue;
      const rest = body.slice(x.index + x[0].length);
      // built from parts: `"x-p-" + size`, `x-p-${size}`
      const built = x[0].endsWith("-") && (rest.startsWith("${") || (rest === "" && /^\s*\+/.test(text.slice(from, from + 8))));
      const here = inClass || CLASS_INSIDE.test(body.slice(0, x.index));
      out.push({ line: lineAt(start + x.index), ...(here && { inClass: true }), ...(built && { built }) });
    }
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

/** The names one file writes, and the judgment of a name (bare, without the theme prefix) at a place: what to do about it, or nothing. */
export function judge(themes: readonly { name: string; facts: UtilityFacts }[], written: ReadonlySet<string>): (name: string, place: Place) => string | undefined {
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
  const write = (x: string): string => `write ${q(lead + x)}`;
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
      if (steps.length > 0) return `${steps.join(" and ")}${where(i)}`;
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
  return (name, place) => {
    const pres = name.split(":");
    const value = pres.pop()!;
    const head = [...heads].find((h) => value.startsWith(h));
    if (place.built === true) {
      // silent when a whole class with the same start is written somewhere, or kept
      if (lead === "" || !name.endsWith("-") || head === undefined || !pres.every((p) => single(p) !== undefined) || ![...bare].some((x) => x.startsWith(name))) return undefined;
      const stem = lead + name;
      if (kept.some((x) => x.startsWith(stem)) || [...written].some((x) => x.startsWith(stem) && bare.has(x.slice(lead.length)))) return undefined;
      return "a name built from parts is not found: write the names whole, or list them in utilities.keep";
    }
    const stack = stackOf(name);
    if (bare.has(name) || stack === name) return undefined;
    // another state or selector after a class (`x-p-lg:hover`) is that class
    if (pres.length > 0 && bare.has(name.slice(0, name.lastIndexOf(":")))) return undefined;
    const known = pres.every((p) => single(p) !== undefined);
    if (lead === "") {
      // beside any other library: only a typo of a token's name, of four letters or more
      if (place.inClass !== true || head === undefined || any(value)) return undefined;
      const at = pres.length > 0 ? `${pres.join(":")}:` : "";
      const w = value.slice(head.length);
      for (const [v, { entry }] of byValue) {
        const token = v.slice(head.length);
        if (entry.token !== undefined && v.startsWith(head) && /^[a-z]{4,}$/i.test(token) && oneEdit(w, token) && !apart(w, token) && bare.has(at + v) && typo(value, v)) return write(at + v);
      }
      return undefined;
    }
    if (stack !== undefined) return write(stack);
    const made = byValue.get(value);
    if (made !== undefined && bare.has(value) && pres.length > 0 && known) {
      const kinds = pres.map(kind).filter((k) => k !== undefined);
      const missing = pres.filter((p) => !listed.get(made.entry.family)!.has(p));
      // two prefixes of one kind never stack, and with all of them listed there is nothing to add
      if (new Set(pres).size < pres.length || new Set(kinds).size < kinds.length || missing.length === 0) return undefined;
      const f = made.entry.family;
      const adds = missing.map((p) => {
        const [key, word] = single(p)!;
        return `add ${q(key === "modes" ? (p.endsWith("=on") ? p.slice(0, -3) : p) : word)} to utilities.${f}.${key}`;
      });
      const whole = themes[made.theme]!.facts.settings === true ? "list the families in place of utilities: true, then " : "";
      return `${whole}${adds.join(" and ")}${where(made.theme)}`;
    }
    // a utility the catalogue knows is no typo
    if (!bare.has(value) && any(value)) return leftOut(value, pres);
    for (const x of bare) {
      const i = x.lastIndexOf(":");
      const v = x.slice(i + 1);
      const same = x.slice(0, i + 1) === name.slice(0, name.length - value.length);
      // a typo in the value, or (under a prefix that is none) in the prefixes
      if (known ? same && oneEdit(value, v) && !apart(value, v) && typo(value, v) : v === value && oneEdit(name, x)) return write(x);
    }
    if (place.inClass === true && known && head !== undefined && !bare.has(value)) {
      const rest = value.slice(head.length);
      if (STEP.test(rest) || NUMBER.test(rest)) return "no token or keyword has that name: write a class of the theme (refract check --list=utilities lists them)";
    }
    return undefined;
  };
}
