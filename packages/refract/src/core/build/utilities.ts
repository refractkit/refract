// Which utility classes print (ADR 0007 decision 8, ADR 0002 decision 13; M2.5.T4.S1): with a scan, those the scanned files use and those `utilities.keep` names; without one, all of them. A used class is one written as a class, or reached by a part's
// override. The model holds every class the lists make and the stacks `keep` names; a stack only a file writes joins the CSS alone, so the manifest, the types and the JSON never follow what an app wrote so far.
import { nearest } from "../schema/nearest.js";
import type { Stack } from "../model/utilities.js";
import { classPath } from "../names/utility.js";
import type { UtilityNameEntry } from "../names/utility.js";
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
  /** The literals after a word that only ever stands before one (`padding: 8`); undefined when it stands in any other way, or that isn't known. */
  literals?(word: string): Iterable<string> | undefined;
}
/** What the report of names that are no class needs of one built theme. */
export interface UtilityFacts extends Pick<ThemeUtilities, "lead" | "names" | "all" | "read" | "keep" | "settings" | "starter" | "own" | "parent" | "prefixes" | "members"> {
  /** The classes the theme makes, as printed. */
  readonly made: ReadonlySet<string>;
  /** Whether a file writes a class of the theme or imports its output. */
  readonly used: boolean;
}
/** The same as a build tells it: a theme without utilities has no names, and nothing to read a name with. */
export type ReportedFacts = Omit<UtilityFacts, "names" | "read"> & Partial<Pick<UtilityFacts, "names" | "read">>;
/** The theme's utilities as the adapters stage needs them. */
export interface ThemeUtilities {
  /** What a class starts with: the prefix and its dash, or nothing. */
  readonly lead: string;
  readonly overrides: Readonly<Record<string, OverrideFamily>>;
  readonly read: (name: string) => Stack | undefined;
  /** The classes the families list, and the classes every family could make of the theme's tokens. */
  readonly names: readonly UtilityNameEntry[];
  readonly all: () => readonly UtilityNameEntry[];
  /** The theme's `utilities` as merged. */
  readonly settings: unknown;
  /** The families `utilities: true` stands for, written out. */
  readonly starter: Readonly<Record<string, unknown>>;
  /** Of a child theme: what its own file writes; the rest of `settings` is its parent's. */
  readonly own?: unknown;
  /** And what its parent has. */
  readonly parent?: unknown;
  /** Every single prefix a family can list: as a class writes it, the key it is listed under, and as that list writes it. */
  readonly prefixes: () => readonly (readonly [prefix: string, key: string, word: string])[];
  /** A `data-`/`aria-` prefix that a state holds, and so is written by the state's name. */
  readonly members: Readonly<Record<string, string>>;
  /** The utility rules with these stacks among them. */
  readonly rules: (stacks: readonly Stack[]) => Rule[];
  /** The classes `keep` names, as printed, and the stacks among them; absent without `keep`. */
  readonly keep?: { readonly names: ReadonlySet<string>; readonly stacks: readonly Stack[] };
}
const stackName = (lead: string, s: Stack): string => `${lead}${s.prefix}:${s.entry.value}`;

/** `utilities.keep` read against the classes the theme makes (`made`: bare names, with one prefix or none; `mixins`: the mixins' among them), and what is wrong with the others. */
export function keepOf(keep: readonly string[], made: ReadonlySet<string>, lead: string, read: ThemeUtilities["read"], mixins: readonly string[]): { keep: NonNullable<ThemeUtilities["keep"]>; unknown: { index: number; problem: string; fix: string }[] } {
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
    // a mixin's path, or a group's (`colors.mixins.text`, `colors-text`): the classes it stands for
    const group = classPath(bare.replace(".mixins", ""));
    const under = mixins.filter((x) => x === group || x.startsWith(`${group}-`));
    const colon = bare.lastIndexOf(":") + 1;
    const value = nearest(bare.slice(colon), [...made].filter((x) => !x.includes(":")));
    const near = known(bare) ?? nearest(bare, [...made]) ?? (value && known(bare.slice(0, colon) + value));
    unknown.push({ index, problem: `${JSON.stringify(name)} is no class this theme makes`, fix: under.length > 0 ? `write ${under.map((x) => JSON.stringify(x)).join(", ")}, or remove it` : near === undefined ? "write a class the theme makes (refract check --list=utilities lists them), or remove it" : `write ${JSON.stringify(near)}, or remove it` });
  });
  return { keep: { names, stacks }, unknown };
}

/** The classes of the theme that the scanned files use (as printed), the stacks among them that are not in the model, and whether a file uses the theme: it writes a class (one of a utility, or of a component or a part: `parts`), or imports the output (an override's words alone are no sign). `families`: those whose override code the helpers carry: an override in the files names a class of it, one whose value the files don't show stands beside a class of its property, or `keep` names a class. */
export function usedClasses(u: ThemeUtilities, made: ReadonlySet<string>, text: ScanText, parts: readonly (readonly [string, string])[]): { names: Set<string>; stacks: Stack[]; families: string[]; found: boolean } {
  const names = new Set([...made].filter((name) => text.has(name)));
  const stacks: Stack[] = [];
  let found = text.imports === true || [...names].some((name) => text.classes.has(name)) || (u.lead !== "" && parts.some(([name]) => text.classes.has(u.lead + name))); // with no prefix `button` is any word
  for (const name of new Set([...text.classes, ...(text.themeClasses ?? [])])) {
    if (made.has(name) || !name.startsWith(u.lead) || !name.includes(":")) continue;
    const s = u.read(name.slice(u.lead.length));
    if (s === undefined || stackName(u.lead, s) !== name) continue;
    stacks.push(s);
    names.add(name);
    found ||= text.classes.has(name);
  }
  const families: string[] = [];
  const properties = new Map(u.names.map((e) => [e.value, e.property]));
  const propertiesOf = (list: Iterable<string>): Set<unknown> => new Set([...list].map((name) => properties.get(name.slice(u.lead.length).split(":").pop()!)));
  const written = propertiesOf(names);
  const kept = propertiesOf(u.keep?.names ?? []);
  for (const [family, f] of Object.entries(u.overrides)) {
    const o = overriddenClasses(f, text);
    for (const bare of o.classes) names.add(u.lead + bare);
    if (o.classes.size > 0 || Object.keys(f.properties).some((p) => kept.has(p) || (written.has(p) && o.properties.includes(p)))) families.push(family);
  }
  return { names, stacks, families, found };
}
