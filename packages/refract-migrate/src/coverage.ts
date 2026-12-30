// The closing table of the report (step 223b, Q1237): for every R-IN-8 ability the input used, how many things were converted and what was cut or is not built yet. Nothing here is written by hand: the counts are the
// rewrite counters of the passes, counts of what the 0.1 theme and the written theme hold, and the items of the report; this file holds only which counter or path belongs to which ability (R-IN-8 lists them:
// "pseudo-elements, the responsive variant swap", structure, generator and unit options, globals, breakpoints, containers, modes, states, child themes, scopes, config and target options, utilities, adapter options).
import { byText, isObj } from "./path.js";
import type { ReportItem } from "./types.js";

export interface CoverageRow {
  ability: string;
  /** What is counted: each row names its own unit. */
  unit: string;
  /** What was done with the counted things (`converted`, `listed`, `renamed`). */
  verb: string;
  /** Things written in 0.2 (counted in the written theme or config, or by the pass that wrote them). */
  converted: number;
  /** 0.1 settings 0.2 has no form for, by their 0.2 path. */
  cut: string[];
  /** 0.1 keys migrate does not rewrite yet (copied as they were) and written config entries the build does not print yet, by path. */
  unbuilt: string[];
  /** A word that goes with the count. */
  note?: string;
}

export interface CoverageInput {
  /** The 0.1 theme and the written 0.2 theme. */
  old?: unknown;
  raw: Record<string, unknown>;
  rewrites: Readonly<Record<string, number>>;
  items: readonly ReportItem[];
  /** What the config side wrote: live adapter instances and scope entries, and those written commented out ("not supported yet"), by path. */
  config?: { instances: number; instancesNotYet: string[]; scopeEntries: number; scopeNotYet: string[]; adapterEntries: number };
  child?: boolean;
  /** The child theme files a v1 file's contexts were written to. */
  children?: number;
  /** What the scan listed (undefined: no scan), and the files with a 0.2 name. */
  scan?: { files: number; listed: number };
  renamed?: number;
}

/** How many times a key holds a thing, anywhere under a value: arrays count their entries, objects their keys. */
function countUnder(v: unknown, key: string, as: "entries" | "string"): number {
  let n = 0;
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!isObj(x)) return;
    for (const [k, y] of Object.entries(x)) {
      if (k === key) n += as === "string" ? (typeof y === "string" ? 1 : 0) : Array.isArray(y) ? y.length : isObj(y) ? Object.keys(y).length : 0;
      walk(y);
    }
  };
  walk(v);
  return n;
}
/** The count under the parts of the written theme a component or a global element is written in. */
const inRules = (raw: Record<string, unknown>, key: string): number => ["components", "globals"].reduce((n, d) => n + countUnder(raw[d], key, "entries"), 0);
const sum = (r: Readonly<Record<string, number>>, kinds: readonly string[]): number => kinds.reduce((n, k) => n + (r[k] ?? 0), 0);
const doneEntries = (items: readonly ReportItem[], path: RegExp): number => items.filter((i) => i.kind === "done" && path.test(i.path)).reduce((n, i) => n + i.entries.length, 0);

interface Ability {
  label: string;
  unit: string;
  /** The paths of the items that belong to it (the first ability whose path matches takes the item). */
  path: RegExp;
  converted(i: CoverageInput): number;
  /** The unmigrated paths this ability adds from what the config wrote commented out. */
  notYet?(i: CoverageInput): string[];
  note?(i: CoverageInput, converted: number): string | undefined;
}
const P = (s: string): RegExp => new RegExp(s);

/** The leaves of a `mixins` tree: an object with a property that is not an object (or an empty one) is one mixin. */
function mixinsIn(v: unknown): number {
  if (!isObj(v)) return 0;
  const vals = Object.values(v);
  if (vals.length === 0 || vals.some((x) => !isObj(x))) return 1;
  return vals.reduce<number>((n, x) => n + mixinsIn(x), 0);
}
const componentsAndMixins = (raw: Record<string, unknown>): number => (isObj(raw["components"]) ? Object.keys(raw["components"]).filter((k) => k !== "mixins").length : 0) + Object.values(raw).reduce<number>((n, v) => n + (isObj(v) && isObj(v["mixins"]) ? mixinsIn(v["mixins"]) : 0), 0);

/** In the order the report prints them. Every count is of what was written (the written theme, or the pass's own counter of what it wrote). */
const ABILITIES: readonly Ability[] = [
  { label: "states", unit: "state blocks written in components and globals", path: P(String.raw`^components\..*\bstates\b`), converted: (i) => inRules(i.raw, "states") },
  { label: "pseudo-elements", unit: "pseudo-element blocks written", path: P(String.raw`^components\..*\bpseudo\b`), converted: (i) => inRules(i.raw, "pseudo") },
  { label: "responsive variant swap", unit: "swaps rewritten", path: P(String.raw`^components\..*\bswap\b`), converted: (i) => sum(i.rewrites, ["swap"]) },
  { label: "structures", unit: "structure settings written", path: P(String.raw`^(?:layout\.(?:columns|container|stacks|grids)|columns|container|stacks|grids)(?:[.\[]|$)`), converted: (i) => sum(i.rewrites, ["structure-ref", "structure-when", "structure-container"]) },
  { label: "generators", unit: "palette ladders (steps), scale ramps, ratios and harmonies written (scale variants are not counted)", path: P(String.raw`^[A-Za-z]+\.[^.]+\.responsive(?:[.\[]|$)`), converted: (i) => sum(i.rewrites, ["ladder", "ramp", "harmony", "ratio", "algorithm", "lightness-range"]) },
  { label: "units", unit: "slots with a unit written", path: P(String.raw`^units(?:[.\[]|$)|\.unit$`), converted: (i) => countUnder(i.raw, "unit", "string") },
  { label: "globals", unit: "global entries written", path: P(String.raw`^globals(?:[.\[]|$)`), converted: (i) => (isObj(i.raw["globals"]) && !i.items.some((x) => x.kind === "unmigrated" && x.path === "globals") ? Object.keys(i.raw["globals"] as object).length : 0) },
  { label: "breakpoints", unit: "breakpoint rewrites", path: P(String.raw`^(?:breakpoints|queryUnit|media)(?:[.\[]|$)`), converted: (i) => sum(i.rewrites, ["breakpoints"]) },
  { label: "containers", unit: "container rewrites", path: P(String.raw`^containers?(?:[.\[]|$)`), converted: (i) => sum(i.rewrites, ["container"]) },
  { label: "modes", unit: "mode blocks written", path: P(String.raw`^modes(?:[.\[]|$)`), converted: (i) => sum(i.rewrites, ["mode", "modes"]) },
  { label: "child themes", unit: "extends and external keys written, and the child theme files a v1 file's contexts were written to", path: P(String.raw`^(?:extends|external)(?:[.\[]|$)`), converted: (i) => sum(i.rewrites, ["extends", "external"]) + (i.child === true ? 1 : 0) + (i.children ?? 0) },
  { label: "scopes", unit: "brand and island entries written in the config", path: P(String.raw`^(?:scope|brands|themes)(?:[.\[]|$)`), converted: (i) => i.config?.scopeEntries ?? 0, notYet: (i) => i.config?.scopeNotYet ?? [] },
  { label: "config options", unit: "config keys written into the theme or the config", path: P(String.raw`^(?:config(?!\.adapters)|scripts|rootSize|types)(?:[.\[]|$)`), converted: (i) => doneEntries(i.items, /^config$/) },
  { label: "utilities", unit: "utility families written", path: P(String.raw`^utilities(?:[.\[]|$)`), converted: (i) => sum(i.rewrites, ["utilities"]), note: (_i, n) => (n > 0 ? "an app build prints only the classes its files write in the new spelling: change the markup (migrate-classes.json, with --scan) or the class is gone; names built at run time go to utilities.keep" : undefined) },
  { label: "adapter instances", unit: "instances written live in the config (an instance written commented out is not built yet)", path: P(String.raw`^config\.adapters\[\d+\]$`), converted: (i) => i.config?.instances ?? 0, notYet: (i) => i.config?.instancesNotYet ?? [] },
  { label: "adapter options", unit: "option lines migrated into live instances", path: P(String.raw`^config\.adapters(?:[.\[]|$)`), converted: (i) => i.config?.adapterEntries ?? 0 },
  { label: "components and mixins", unit: "components, and mixins under the subsystems, written", path: P(String.raw`^components\.mixins(?:[.\[]|$)`), converted: (i) => componentsAndMixins(i.raw) },
];
/** The row for the 0.1 keys no ability above names (the tokens and components left to later releases). */
export const OTHER = "other 0.1 keys";

/** The rows of what the input used, in a fixed order, then the row of everything else, then the call sites and the files. */
export function coverage(i: CoverageInput): CoverageRow[] {
  const rows: CoverageRow[] = ABILITIES.map((a) => {
    const converted = a.converted(i);
    return { ability: a.label, unit: a.unit, verb: "converted", converted, cut: [], unbuilt: [...(a.notYet?.(i) ?? [])], ...(a.note?.(i, converted) !== undefined && { note: a.note(i, converted)! }) };
  });
  const other: CoverageRow = { ability: OTHER, unit: "0.1 keys", verb: "converted", converted: 0, cut: [], unbuilt: [] };
  for (const it of i.items) {
    if (it.kind !== "dropped" && it.kind !== "unmigrated") continue;
    const k = ABILITIES.findIndex((a) => a.path.test(it.path));
    const row = k === -1 ? other : rows[k]!;
    (it.kind === "dropped" ? row.cut : row.unbuilt).push(it.path);
  }
  const out = [...rows, other].filter((r) => r.converted > 0 || r.cut.length > 0 || r.unbuilt.length > 0).map((r) => ({ ...r, cut: [...new Set(r.cut)].sort(byText), unbuilt: [...new Set(r.unbuilt)].sort(byText) }));
  if (i.scan !== undefined) out.push({ ability: "call sites", unit: `call sites listed under Call sites (matches, classes and variables) in ${i.scan.files} scanned ${i.scan.files === 1 ? "file" : "files"}, each with its 0.2 replacement: no file is edited`, verb: "listed", converted: i.scan.listed, cut: [], unbuilt: [] });
  if ((i.renamed ?? 0) > 0) out.push({ ability: "files", unit: "0.1 files whose name or folder changes, listed under Renames (a file with no 0.2 file, and a file that keeps its name, are not counted)", verb: "renamed", converted: i.renamed!, cut: [], unbuilt: [] });
  return out;
}
