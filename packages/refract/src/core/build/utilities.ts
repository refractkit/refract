// Which utility classes print (ADR 0007 decision 8, ADR 0002 decision 13; M2.5.T4.S1): with a scan, those the scanned files use and those `utilities.keep` names; without one, all of them. A used class is one written as a class, or reached by a part's
// override. The model holds every class the lists make and the stacks `keep` names; a stack only a file writes joins the CSS alone, so the manifest, the types and the JSON never follow what an app wrote so far.
import { nearest } from "../schema/nearest.js";
import type { Stack } from "../model/utilities.js";
import type { UtilityNameEntry } from "../names/utility.js";
import { kebab } from "../names/kebab.js";
import type { Rule } from "../model/types.js";
import { overriddenClasses } from "./overrides.js";
import type { OverrideFamily } from "./overrides.js";

/** What the scanned files hold, for finding the utility classes they use: the CLI's scan makes it, and only for a theme with `utilities`. */
export interface ScanText {
  /** How many files were read. */
  files: number;
  /** Every text in the project's files that starts as a class of the prefix does (`acme-p-lg`, `acme-hover:p-lg`). */
  classes: ReadonlySet<string>;
  /** The same in the theme's own files: a class there prints, but does not say that the project uses the theme. */
  themeClasses?: ReadonlySet<string>;
  /** Whether a file imports the theme's output. */
  imports?: boolean;
  /** Whether a class name is written in the files, or can't be searched for. */
  has(className: string): boolean;
  /** Whether a text stands as a word of its own (`padding`, `lg`, `layout.spacing.md`) in a file that may write an override, or can't be searched for. */
  word(text: string): boolean;
  /** The names written where a utility class could stand, for the report of those that are none; absent: no report. */
  uses?: readonly { name: string; file: string }[];
  /** Where a file writes one of those names. */
  places?(file: string, name: string): readonly ClassUse[];
  /** The classes the files define in their own selectors: theirs, never reported. */
  defined?: ReadonlySet<string>;
}
/** A place a file writes a name, where a utility class could stand. */
export interface ClassUse {
  line: number;
  /** In a `class`, a class-list call or `@apply`; else only in a string of code. */
  inClass?: boolean;
  /** The start of a name built from parts (`"x-p-" + size`). */
  built?: boolean;
}
/** The theme's utilities as the adapters stage needs them. */
export interface ThemeUtilities {
  /** What a class starts with: the prefix and its dash, or nothing. */
  readonly lead: string;
  readonly overrides: Readonly<Record<string, OverrideFamily>>;
  readonly read: (name: string) => Stack | undefined;
  /** The classes the families list, the classes every family could make of the theme's tokens, the prefixes each family lists, and every single prefix the theme has. */
  readonly names: readonly UtilityNameEntry[];
  readonly all: () => readonly UtilityNameEntry[];
  readonly listed: ReadonlyMap<string, ReadonlySet<string>>;
  readonly conditions: ReadonlySet<string>;
  /** The utility rules with these stacks among them. */
  readonly rules: (stacks: readonly Stack[]) => Rule[];
  /** The classes `keep` names, as printed, and the stacks among them; absent without `keep`. */
  readonly keep?: { readonly names: ReadonlySet<string>; readonly stacks: readonly Stack[] };
}
const stackName = (lead: string, s: Stack): string => `${lead}${s.prefix}:${s.entry.value}`;

/** `utilities.keep` read against the classes the theme makes (`made`: bare names, with one prefix or none), and what is wrong with the others. */
export function keepOf(keep: readonly string[], made: ReadonlySet<string>, lead: string, read: ThemeUtilities["read"]): { keep: NonNullable<ThemeUtilities["keep"]>; unknown: { index: number; problem: string; fix: string }[] } {
  const names = new Set<string>();
  const stacks: Stack[] = [];
  const unknown: { index: number; problem: string; fix: string }[] = [];
  const known = (name: string): string | undefined => {
    const s = read(name);
    return made.has(name) ? name : s && stackName("", s);
  };
  keep.forEach((name, index) => {
    if (known(name) === name) {
      if (names.has(lead + name)) return;
      names.add(lead + name);
      if (!made.has(name)) stacks.push(read(name)!);
      return;
    }
    // the prefixes in another order, the theme prefix written too, or a typo: in the whole name, or after its prefixes
    const bare = lead !== "" && name.startsWith(lead) ? name.slice(lead.length) : name;
    const colon = bare.lastIndexOf(":") + 1;
    const value = nearest(bare.slice(colon), [...made].filter((x) => !x.includes(":")));
    const near = known(bare) ?? nearest(bare, [...made]) ?? (value && known(bare.slice(0, colon) + value));
    unknown.push({ index, problem: `${JSON.stringify(name)} is no class this theme makes`, fix: near === undefined ? "write a class of a listed family, under prefixes that family lists, or remove it" : `write ${JSON.stringify(near)}, or remove it` });
  });
  return { keep: { names, stacks }, unknown };
}

/** The classes of the theme that the scanned files use (as printed), the stacks among them that are not in the model, and whether a file uses the theme: it writes a class, or imports the output (an override's words alone are no sign). */
export function usedClasses(u: ThemeUtilities, made: ReadonlySet<string>, text: ScanText): { names: Set<string>; stacks: Stack[]; found: boolean } {
  const names = new Set([...made].filter((name) => text.has(name)));
  const stacks: Stack[] = [];
  let found = text.imports === true || [...names].some((name) => text.classes.has(name));
  for (const name of new Set([...text.classes, ...(text.themeClasses ?? [])])) {
    if (made.has(name) || !name.startsWith(u.lead) || !name.includes(":")) continue;
    const s = u.read(name.slice(u.lead.length));
    if (s === undefined || stackName(u.lead, s) !== name) continue;
    stacks.push(s);
    names.add(name);
    found ||= text.classes.has(name);
  }
  for (const bare of overriddenClasses(u.overrides, (x) => text.word(x))) names.add(u.lead + bare);
  return { names, stacks, found };
}

// ---- a name that starts as a utility of the theme does and is none. A false report is worse than a missed one: what is not clearly meant as a utility is left alone.

/** Whether one edit (a character added, dropped, changed, or two swapped) turns `a` into `b`. */
function oneEdit(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
/** Two names that differ in the step of a scale (`xl` and `xs`, `600` and `500`) are two values, not a typo. */
const STEP = /^(?:\d*x[sl]|sm|md|lg|\d+)$/;
const stepApart = (a: string, b: string): boolean => {
  const x = a.split("-");
  const y = b.split("-");
  return x.length === y.length && x.every((p, i) => p === y[i] || (STEP.test(p) && STEP.test(y[i]!)));
};
const typoOf = (name: string, among: Iterable<string>): string | undefined => {
  for (const x of among) if (oneEdit(name, x) && !stepApart(name, x)) return x;
  return undefined;
};
/** The key of a family's settings a prefix is listed under. */
const keyOf = (pre: string, breakpoints: ReadonlySet<string>): [key: string, value: string] =>
  pre.startsWith("@") ? ["containers", pre.slice(1)] : breakpoints.has(pre) ? ["at", pre] : /^(?:reduced-motion|forced-colors|more-contrast|print|rtl|ltr)$/.test(pre) ? ["env", pre] : ["states", pre];

/** One name of a file that is no class, with what to do about it. */
export interface UnknownClass {
  name: string;
  file: string;
  line: number;
  fix: string;
}
/**
 * The names the files write that start as a utility of the theme does and are none, each once a file, with its first line. `own`: the classes the theme has beside the utilities (components and their parts).
 * With no theme prefix only a typo in a class position is reported, and only when the files use the theme.
 */
export function unknownClasses(u: ThemeUtilities, made: ReadonlySet<string>, text: ScanText, own: ReadonlySet<string>, modes: ReadonlySet<string>, breakpoints: ReadonlySet<string>, used: boolean): UnknownClass[] {
  const { lead } = u;
  if (text.uses === undefined || (lead === "" && !used)) return [];
  const bare = new Set([...made].map((x) => x.slice(lead.length)));
  const byValue = new Map(u.names.map((e) => [e.value, e]));
  // what a name of a listed family starts with: `p-`, `-mt-`, `bg-`
  const heads = new Set(u.names.flatMap((e) => { const h = `${e.negative ? "-" : ""}${e.short ?? kebab(e.property)}-`; return e.value.startsWith(h) ? [h] : []; }));
  const headed = (value: string): boolean => [...heads].some((h) => value.startsWith(h));
  const condition = (p: string): boolean => u.conditions.has(p) || modes.has(p) || /^(?:group-)?(?:data|aria)-[\w-]+(?:=[\w-]+)?$/.test(p);
  let all: Map<string, UtilityNameEntry> | undefined;
  const write = (x: string): string => `write ${JSON.stringify(lead + x)}`;
  const judge = (name: string, use: ClassUse): string | undefined => {
    const pres = name.split(":");
    const value = pres.pop()!;
    if (use.built === true) {
      if (lead === "" || !name.endsWith("-") || !headed(value) || !pres.every(condition) || ![...bare].some((x) => x.startsWith(name))) return undefined;
      if ([...(u.keep?.names ?? [])].some((x) => x.startsWith(lead + name))) return undefined;
      return "a name built from parts is not found: write the names whole, or list them in utilities.keep";
    }
    if (bare.has(name) || u.read(name) !== undefined && `${u.read(name)!.prefix}:${value}` === name) return undefined;
    // another state or selector after a class (`x-p-lg:hover`) is that class
    if (pres.length > 0 && bare.has(name.slice(0, name.lastIndexOf(":")))) return undefined;
    const entry = byValue.get(value);
    const starts = headed(value) || (pres.length > 0 && entry !== undefined);
    if (!starts && !(pres.length > 0 && pres.every(condition))) return undefined;
    const near = (): string | undefined => {
      const whole = typoOf(name, bare);
      if (whole !== undefined) return whole;
      if (entry === undefined) return undefined;
      // a typo in one prefix
      for (const [i, p] of pres.entries()) {
        if (condition(p)) continue;
        const q = typoOf(p, u.listed.get(entry.family) ?? []);
        const fixed = q !== undefined ? [...pres.slice(0, i), q, ...pres.slice(i + 1), value].join(":") : undefined;
        if (fixed !== undefined && (bare.has(fixed) || u.read(fixed) !== undefined)) return fixed;
      }
      return undefined;
    };
    if (lead === "") {
      const x = use.inClass === true ? near() : undefined;
      return x === undefined ? undefined : write(x);
    }
    const stack = u.read(name);
    if (stack !== undefined) return write(`${stack.prefix}:${value}`);
    if (entry !== undefined && pres.length > 0 && pres.every(condition) && new Set(pres).size === pres.length) {
      const missing = pres.filter((p) => !u.listed.get(entry.family)!.has(p));
      // all listed and still no class: two values of one condition
      if (missing.length === 0) return undefined;
      const adds = missing.map((p) => {
        const [key, v] = modes.has(p) ? ["modes", p] : keyOf(p, breakpoints);
        return `${JSON.stringify(v)} to utilities.${entry.family}.${key}`;
      });
      return `add ${adds.join(" and ")}`;
    }
    const typo = near();
    if (typo !== undefined) return write(typo);
    if (!pres.every(condition) || !headed(value)) return undefined;
    const could = (all ??= new Map(u.all().map((e) => [e.value, e]))).get(value);
    if (could !== undefined && u.listed.has(could.family)) return `list ${JSON.stringify(could.token ?? could.keyword)} in utilities.${could.family}: its include or exclude leaves it out`;
    // no token and no keyword of that name: only a class position says it is meant as a class
    return use.inClass === true ? "no token or keyword has that name: write a class of the theme (refract check --list=utilities lists them)" : undefined;
  };
  const out: UnknownClass[] = [];
  for (const { name, file } of text.uses) {
    if (!name.startsWith(lead) || made.has(name) || own.has(name) || text.defined?.has(name) === true || text.themeClasses?.has(name) === true) continue;
    const value = name.slice(lead.length);
    // a part or an element of a component (`x-card-title`, `x-card__title`); only a name built from parts may start as one
    const part = [...own].some((c) => name.startsWith(c) && /^[-_]/.test(name.slice(c.length)));
    // judged first as if in a class position, the widest reading: the file is read again only for a name that could be reported
    if (judge(value, { line: 0, inClass: true }) === undefined && judge(value, { line: 0, built: true }) === undefined) continue;
    for (const use of text.places?.(file, name) ?? []) {
      if (part && use.built !== true) continue;
      const fix = judge(value, use);
      if (fix === undefined) continue;
      out.push({ name, file, line: use.line, fix });
      break;
    }
  }
  return out;
}
