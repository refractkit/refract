// `migrate(raw01, options)`: the pure half of `refract migrate` (step 215a, Q1178). It reads a 0.1 raw theme as plain data, runs the passes in order and returns the 0.2 raw theme with the report
// (ADR 0009 decision 5: a one-shot data transform, not syntax-preserving). It touches no file: the CLI loads, checks and writes.
import { componentsOf, draftAxes } from "./axes.js";
import { deriveAxes } from "./parent-axes.js";
import { followRenames, renameReservedComponents } from "./output-names.js";
import { mergeChild } from "./merge-child.js";
import { componentClasses, listMixins, mixinMoves, recipeClasses } from "./passes/mixin-classes.js";
import { fixedContainer } from "./passes/breakpoints.js";
import { keywordClash, settleNames, tellClasses } from "./passes/utilities.js";
import { PASSES } from "./passes/index.js";
import { clone, formatPath, isObj } from "./path.js";
import { orderItems, renderReport } from "./report.js";
import type { AxisClass, AxisMap, ColourChange, Ctx, Dict, Dropped, Pass, ReportItem, Segment, UtilityNames, WinnerPlan } from "./types.js";
import type { Locator, Message } from "@refractkit/core/build";

export const DEFAULT_DELTA_E = 2;

export interface MigrateOptions {
  /** The 0.1 theme's file, as the author named it (the report says it). */
  file?: string;
  axes?: AxisMap;
  /** The colour-change threshold (default 2.0). */
  deltaE?: number;
  /** `shadesFollowModes: true` in the 0.1 build config (read by the loader from a config export). */
  shadesFollowModes?: boolean;
  /** Where the assumption came from: a config export, or the flag (default: the flag). */
  shadesSource?: "config" | "flag";
  /** Write every 0.1 named tone, read by something or not (`--keep-tones`). */
  keepTones?: boolean;
  /** The input is the merged patches of an `extendTheme(parent, ...)` call: the migrated theme is a child, written with `extends`. */
  child?: boolean;
  /** The places a patch put a value over a null an earlier patch wrote. */
  readded?: string[][];
  /** A child's parent as 0.1 data, for the list of the classes 0.1 printed for the child. */
  below?: Dict;
  /** A child's parent migrated in memory: its axis map and its 0.1 theme. */
  parentAxes?: AxisMap;
  parentOld?: Dict;
  /** The parent of a child, a loaded 0.2 theme: the child's axes (and the entries a removed axis value leaves behind) are read from it. */
  parent?: Dict;
  /** Where the 0.1 theme's paths are in its file (`parseJson(text).locate`): an item then says the line. A TS input has none. */
  locate?: Locator;
}

export interface MigrateResult {
  /** The 0.2 raw theme, `format: 2` first. */
  raw: Dict;
  /** The axis map the run used: the given one, else the drafted one (whose guesses are among the items). */
  axes: AxisMap;
  /** The Markdown report (without the check's items: the CLI adds those and renders again with `renderReport`). */
  report: string;
  items: ReportItem[];
  messages: Message[];
  /** What the report is made from, for a caller that adds items and renders again. */
  colours: ColourChange[];
  rewrites: Record<string, number>;
  /** The 0.1 named tones nothing reads, by palette. */
  dropped: Dropped[];
  /** What the report says of the shades: whether they follow a mode's seed, and why that was assumed. */
  shades: string;
  /** The 0.1 path (as core writes paths) a 0.2 path was written from, for a source line. */
  sourceOf(path02: string): string;
  /** What `keep` names need from the utilities pass. */
  utilityNames: UtilityNames;
  /** The recipe classes that are values of a grouped axis: the classes map names their attributes. */
  axisClasses: AxisClass[];
  /** What the winner comparison reads of each component. */
  winners: WinnerPlan[];
  /** The line that leads a theme with utilities. */
  headline?: string;
  /** A child's theme over its parent, for reading class names (absent for a root theme). */
  merged?: Dict;
  /** The 0.1 colour utility classes read the dropped tones. */
  tonesReadByUtilities?: boolean;
}

/** The input is not a 0.1 theme (not an object, or it has a `format`): the CLI says it as a usage error. */
export class MigrateUsageError extends Error {
  constructor(
    message: string,
    readonly fix: string,
  ) {
    super(message);
    this.name = "MigrateUsageError";
  }
}

/** A view of the theme a pass may read and not change (a write through it throws). */
function readOnly(v: unknown): unknown {
  if (typeof v !== "object" || v === null) return v;
  return new Proxy(v, {
    get: (t, k, r) => readOnly(Reflect.get(t, k, r)),
    set: () => {
      throw new Error("ctx.tree is read only: edit through ctx.edit");
    },
    defineProperty: () => {
      throw new Error("ctx.tree is read only: edit through ctx.edit");
    },
    deleteProperty: () => {
      throw new Error("ctx.tree is read only: edit through ctx.edit");
    },
  });
}
const key = (path: readonly string[]): string => JSON.stringify(path);
const norm = (path: readonly Segment[]): string[] => path.map(String);
/** `colors.brand["2xl"]` minus its last segment; undefined for a path of one segment. */
const LAST = /(?:\.[A-Za-z0-9_-]+|\[(?:\d+|"(?:[^"\\]|\\.)*")\])$/;

/** Runs `passes` over a 0.1 theme. Exported for tests; `migrate` runs the package's own list. */
export function migrateWith(passes: readonly Pass[], raw01: unknown, options: MigrateOptions = {}): MigrateResult {
  if (!isObj(raw01)) throw new MigrateUsageError("the 0.1 theme must be an object of its subsystems", "pass the raw theme itself (colors, typography, layout, ...), not an array or a value");
  if (Object.prototype.hasOwnProperty.call(raw01, "format")) throw new MigrateUsageError("this theme has a format key: it is not a 0.1 theme", "refract migrate reads 0.1 themes, which have no format; a 0.2 theme needs no migration");
  const old = raw01;
  for (let i = 1; i < passes.length; i++) if (passes[i - 1]!.finishing === true && passes[i]!.finishing !== true) throw new Error(`the pass ${passes[i]!.name} runs after the finishing pass ${passes[i - 1]!.name}: a finishing pass comes last`);
  const next: Dict = {};
  const items: ReportItem[] = [];
  const colours: ColourChange[] = [];
  const rewrites: Record<string, number> = {};
  const dropped: Dropped[] = [];
  const claimed = new Set<string>();
  const below = new Set<string>();
  const owned = new Set<string>();
  const ownedBelow = new Set<string>();
  /** 0.2 path (formatted) -> the 0.1 path (formatted) it was written from. */
  const origin = new Map<string, string>();
  const deltaE = options.deltaE ?? DEFAULT_DELTA_E;

  /** The 0.1 path a 0.2 path comes from: the nearest written path at or above it, its rest appended; the path itself when nothing was written there. */
  const sourceOf = (path02: string): string => {
    for (let p = path02; ; ) {
      const o = origin.get(p);
      if (o !== undefined) return o + path02.slice(p.length);
      const m = LAST.exec(p);
      if (m === null) return path02;
      p = p.slice(0, m.index);
    }
  };
  const line = (path01: string): number | undefined => (options.locate === undefined ? undefined : options.locate(path01, "key")?.line);

  // the axis map: a component the given map lists is taken as written, one it leaves out is drafted and each guess is a report item (Q1201)
  const derivedAll = options.child === true && options.parent !== undefined ? deriveAxes(old, options.parent, options.parentAxes, options.parentOld) : { map: {}, added: [] };
  const derived = derivedAll.map;
  for (const x of derivedAll.added)
    items.push({ kind: "check", path: `components.${x.component}.axes.${x.axis}`, source: {}, what: `the variant ${x.value} is a new value of the parent's axis ${x.axis} (${x.why === "sibling" ? "a sibling variant of the same recipe is on it" : `it is the one axis of ${x.component} with several values`})`, fix: `check that ${x.axis} is the axis ${x.value} belongs to; write another axis if it is not`, entries: [] });
  const draft = draftAxes(old, { ...(options.file !== undefined && { file: options.file }), ...(options.locate !== undefined && { locate: options.locate }), skip: new Set([...Object.keys(options.axes ?? {}), ...Object.keys(derived)]) });
  items.push(...draft.items);
  const axes: AxisMap = {};
  for (const name of componentsOf(old).keys()) {
    const entry = options.axes?.[name] ?? derived[name] ?? draft.map[name];
    if (entry !== undefined) axes[name] = entry;
  }
  for (const [name, entry] of Object.entries(options.axes ?? {})) if (!(name in axes)) axes[name] = entry;

  const winners: WinnerPlan[] = [];
  const utilityNames: UtilityNames = { states: {}, breakpoints: [], containers: {}, old: [], classes: 0, bases: {}, keywords: {}, recipes: [], excluded: {}, mapped: 0, lost: {}, exact: true };
  const axisClasses: AxisClass[] = [];
  const ctx: Ctx = {
    old,
    ...(options.file !== undefined && { file: options.file }),
    axes,
    deltaE,
    shadesFollowModes: options.shadesFollowModes === true,
    keepTones: options.keepTones === true,
    child: options.child === true,
    utilityNames,
    axisClasses,
    ...(options.readded !== undefined && { readded: options.readded }),
    ...(options.child === true && options.parent !== undefined && { parent: options.parent }),
    set(path, value, from01) {
      if (running?.finishing === true) throw new Error(`the finishing pass ${running.name} called ctx.set: it may only edit what the other passes wrote`);
      const p = norm(path);
      if (p.length === 0) throw new Error("a pass wrote a path of no segments");
      const shown = formatPath(p);
      let clash = owned.has(key(p)) || ownedBelow.has(key(p));
      for (let i = 1; i < p.length && !clash; i++) clash = owned.has(key(p.slice(0, i)));
      if (clash) throw new Error(`two passes wrote the 0.2 path ${shown}: a pass must claim what it takes, and write each path once`);
      let at = next;
      for (let i = 0; i < p.length - 1; i++) {
        const k = p[i]!;
        const have = Object.prototype.hasOwnProperty.call(at, k) ? at[k] : undefined;
        if (have === undefined) {
          const fresh: Dict = {};
          Object.defineProperty(at, k, { value: fresh, enumerable: true, writable: true, configurable: true });
          at = fresh;
        } else if (isObj(have)) at = have;
        else throw new Error(`a pass wrote ${shown} below ${formatPath(p.slice(0, i + 1))}, which holds a value that is not an object`);
      }
      Object.defineProperty(at, p[p.length - 1]!, { value, enumerable: true, writable: true, configurable: true });
      owned.add(key(p));
      for (let i = 1; i < p.length; i++) ownedBelow.add(key(p.slice(0, i)));
      origin.set(shown, from01 === undefined ? shown : formatPath(norm(from01)));
    },
    claim(path) {
      let p = norm(path);
      if (p.length === 0) throw new Error("a pass claimed a path of no segments");
      // under an array the whole array is claimed: its elements are copied with it, never one by one
      let cur: unknown = old;
      for (let i = 0; i < p.length; i++) {
        if (!isObj(cur) && !Array.isArray(cur)) break;
        cur = (cur as Record<string, unknown>)[p[i]!];
        if (Array.isArray(cur) && i < p.length - 1) {
          p = p.slice(0, i + 1);
          break;
        }
      }
      claimed.add(key(p));
      for (let i = 1; i < p.length; i++) below.add(key(p.slice(0, i)));
    },
    claimed(path) {
      const p = norm(path);
      for (let i = 1; i <= p.length; i++) if (claimed.has(key(p.slice(0, i)))) return true;
      return false;
    },
    claimedBelow: (path) => below.has(key(norm(path))),
    item(i) {
      const path = typeof i.path === "string" ? i.path : formatPath(norm(i.path));
      const from = i.from === undefined ? sourceOf(path) : formatPath(norm(i.from));
      // an item under a value a pass restructured: the nearest 0.1 path that exists gives the line
      let ln = line(from);
      for (let up = from; ln === undefined; ) {
        const m = LAST.exec(up);
        if (m === null) break;
        up = up.slice(0, m.index);
        ln = line(up);
      }
      items.push({ kind: i.kind, path, source: { ...(options.file !== undefined && { file: options.file }), ...(ln !== undefined && { line: ln }) }, what: i.what, fix: i.fix, entries: [...(i.entries ?? [])] });
    },
    rewrite(kind, n = 1) {
      rewrites[kind] = (rewrites[kind] ?? 0) + n;
    },
    plan(p) {
      winners.push(p);
    },
    colour(row) {
      if (row.deltaE > deltaE) colours.push(row);
    },
    drop(row) {
      dropped.push(row);
    },
    tree: readOnly(next) as Dict,
    edit(path, value) {
      if (running?.finishing !== true) throw new Error(`the pass ${running?.name ?? "?"} called ctx.edit, which only a finishing pass may`);
      const p = norm(path);
      if (p.length === 0) throw new Error("a pass edited a path of no segments");
      let held = false;
      for (let i = 1; i <= p.length && !held; i++) held = owned.has(key(p.slice(0, i)));
      if (!held) throw new Error(`a pass edited the 0.2 path ${formatPath(p)}, which no pass wrote`);
      let at: unknown = next;
      for (let i = 0; i < p.length - 1; i++) {
        at = (at as Record<string, unknown>)[p[i]!];
        if (typeof at !== "object" || at === null) throw new Error(`a pass edited ${formatPath(p)}, which is not there`);
      }
      if (!Object.prototype.hasOwnProperty.call(at, p[p.length - 1]!)) throw new Error(`a pass edited ${formatPath(p)}, which is not there: edit replaces a value, it never adds a key`);
      Object.defineProperty(at, p[p.length - 1]!, { value, enumerable: true, writable: true, configurable: true });
    },
  };
  let running: Pass | undefined;
  for (const pass of passes) {
    running = pass;
    pass.run(ctx);
  }
  running = undefined;

  // the written theme says its grammar first, then keeps the order the author's file had; what a pass added that 0.1 did not have follows
  const ordered: Dict = {};
  const put = (k: string, v: unknown): void => void Object.defineProperty(ordered, k, { value: v, enumerable: true, writable: true, configurable: true });
  put("format", 2);
  for (const k of Object.keys(old)) if (Object.prototype.hasOwnProperty.call(next, k)) put(k, next[k]);
  for (const k of Object.keys(next)) if (!Object.prototype.hasOwnProperty.call(ordered, k)) put(k, next[k]);
  // inside a subsystem the same: the tokens a pass rewrote and the ones copied come in the author's order
  for (const k of Object.keys(ordered)) {
    const was = old[k];
    const now = ordered[k];
    if (!isObj(was) || !isObj(now)) continue;
    const sorted: Dict = {};
    for (const j of Object.keys(was)) if (Object.prototype.hasOwnProperty.call(now, j)) Object.defineProperty(sorted, j, { value: now[j], enumerable: true, writable: true, configurable: true });
    for (const j of Object.keys(now)) if (!Object.prototype.hasOwnProperty.call(sorted, j)) Object.defineProperty(sorted, j, { value: now[j], enumerable: true, writable: true, configurable: true });
    put(k, sorted);
  }

  // a component or part named like a name the SCSS or styled-components output spells itself is renamed, with a report line (step 104). It runs after the passes because the part names are theirs to make (an axis, a modifier), so the rename follows what the passes recorded instead
  // the passes recorded the old names (call-site classes, winner plans, report paths, 0.1 lines): they follow the rename
  const lines: ReportItem[] = [];
  // two utility classes with one name leave one token out, and a component or a part named like a class is renamed with the reserved ones: the written theme builds.
  // A child is settled over its parent, and what it cannot rename there leaves the child's families instead
  const parent = options.child === true ? options.parent : undefined;
  const held = parent === undefined ? new Set<string>() : new Set([...componentClasses(parent), ...mixinMoves(parent).values()]);
  let whole: Dict | undefined;
  let made: Set<string>;
  if (parent === undefined) made = settleNames(ordered, utilityNames);
  else {
    whole = mergeChild(parent, ordered);
    const before = isObj(whole["utilities"]) ? (whole["utilities"] as Dict) : {};
    whole["utilities"] = { ...before };
    made = settleNames(whole, utilityNames, held);
    const after = whole["utilities"] as Dict;
    const own = isObj(ordered["utilities"]) ? (ordered["utilities"] as Dict) : {};
    const changed: Dict = {};
    for (const [fam, spec] of Object.entries(after)) {
      if (!isObj(spec) || spec === before[fam]) continue;
      changed[fam] = { ...(isObj(own[fam]) ? (own[fam] as Dict) : {}), exclude: spec["exclude"] };
    }
    for (const k of keywordClash(whole, held)) {
      changed[k.fam] = { ...(isObj(changed[k.fam]) ? (changed[k.fam] as Dict) : isObj(own[k.fam]) ? (own[k.fam] as Dict) : {}), include: { properties: k.keep } };
      utilityNames.excluded[`prop:${k.fam}:${k.prop}`] = `the parent has the class ${k.cls}, which the keyword class of ${k.prop} would take, so the child leaves the property out (rename it in the parent to have the classes)`;
      items.push({ kind: "check", path: `utilities.${k.fam}`, source: {}, what: `the parent has the class ${k.cls} on a component, a part or a mixin, which the keyword class of ${k.prop} would take: the child leaves that property out`, fix: `rename it in the parent (components.<name>: write <name>-ui), then take include.properties out of the child's utilities.${k.fam}`, entries: [] });
    }
    if (Object.keys(changed).length > 0) {
      ordered["utilities"] = { ...own, ...changed };
      whole["utilities"] = { ...after, ...Object.fromEntries(Object.entries(changed).map(([f, v]) => [f, { ...(isObj(after[f]) ? (after[f] as Dict) : {}), ...(v as Dict) }])) };
    }
  }
  // (a child's component that the parent has too is the parent's class, already settled there)
  const inherited = parent === undefined ? new Set<string>() : componentClasses(parent);
  const renamed = renameReservedComponents(ordered, (i) => lines.push(i), new Set([...made, ...mixinMoves(parent ?? {}).values()].filter((c) => !inherited.has(c))));
  followRenames(renamed, { axisClasses, winners, items });
  for (const k of [...origin.keys()]) {
    const to = renamed.path(k);
    if (to !== k) origin.set(to, origin.get(k)!);
  }
  items.push(...lines);
  listMixins(ordered, made);
  // a child's class list and recipe classes are about the written child on its parent: what 0.1 printed for the two together, against what the two build
  const under = options.child === true ? (options.below ?? options.parentOld) : undefined;
  const classed = under === undefined ? old : mergeChild(under, old);
  if (parent !== undefined) whole = mergeChild(parent, ordered);
  if (under !== undefined && whole !== undefined) {
    // the names 0.1 printed are read from the two 0.1 themes; why a token or a property is out is what settling the parent and the child found
    const flags = { ...(options.keepTones === true && { keepTones: true }), ...(options.axes !== undefined && { axes: options.axes }) };
    const all = migrate(classed, flags);
    const excluded = { ...migrate(under, flags).utilityNames.excluded, ...utilityNames.excluded };
    Object.assign(utilityNames, all.utilityNames, { excluded, mapped: 0, lost: {} });
    const naming = (i: ReportItem): boolean => i.what.startsWith("the utility classes are named another way");
    if (!items.some(naming)) items.push(...all.items.filter(naming));
  }
  // the naming rule's lists leave out a name the parent holds: it is not the utility's
  if (held.size > 0)
    for (const i of items)
      if (i.what.startsWith("the utility classes are named another way"))
        i.entries = i.entries.map((e) => e.replace(/[\w-]+ → ([\w-]+)(, )?/g, (pair, cls: string) => (held.has(cls) ? "" : pair)).replace(/, (?=\)| \(each)/, ""));
  tellClasses(whole ?? ordered, utilityNames, (i) => ctx.item(i));
  utilityNames.recipes = recipeClasses(classed, whole ?? ordered, made);
  if (utilityNames.recipes.length > 0)
    ctx.item({ kind: "utility", path: "utilities.mixins", from: ["utilities"], what: "0.1 printed a class for every recipe: each recipe class is a mixin printed as a class in 0.2 (utilities.mixins) under its new name, or is gone", fix: "change the markup to the new name; an app build prints only the ones its files write", entries: utilityNames.recipes.map((r) => (r.now === undefined ? `<was>-${r.was}: ${r.why!}` : `<was>-${r.was} -> <prefix>-${r.now}`)) });
  // a child cannot write breakpoints for a container its parent's widths step: the line is the parent's
  if (under !== undefined && whole !== undefined && fixedContainer(classed) && classed["breakpoints"] === undefined && whole["breakpoints"] === undefined)
    ctx.item({ kind: "check", path: "breakpoints", from: ["layout", "container"], what: "this child has a fixed container and its parent writes no breakpoints: the container steps at 0.2's widths (640, 768, 1024, 1280 and 1536), where 0.1's were 576, 768, 992 and 1280", fix: "write breakpoints: { sm: 576, md: 768, lg: 992, xl: 1280 } in the parent" });

  // a size written in px is printed in rem by 0.2, and the classes follow the reader's font size
  const fontSize = isObj(ordered["typography"]) ? (ordered["typography"] as Dict)["fontSize"] : undefined;
  if ((utilityNames.old.length > 0 || utilityNames.recipes.length > 0) && Object.values(isObj(fontSize) ? fontSize : { base: fontSize }).some((v) => typeof v === "string" && /px$/.test(v)))
    ctx.item({ kind: "utility", path: "typography.fontSize", from: ["typography", "fontSize"], what: "font sizes written in px print in rem (16px is 1rem), in classes too: they follow the reader's browser font size", fix: "nothing to do unless the page sets another root font size: write it as rootSize" });

  // 0.1's colour utility classes read the named tones 0.2 does not write: those classes are lost, and the report says so (step 222b)
  const colourUtils = isObj(old["utilities"]) && isObj((old["utilities"] as Dict)["colors"]) ? ((old["utilities"] as Dict)["colors"] as Dict) : (old["utilities"] as Dict | undefined)?.["colors"] === true ? {} : undefined;
  let tonesReadByUtilities = false;
  if (colourUtils !== undefined && dropped.length > 0) {
    const fams = colourUtils["families"];
    const chosen = ["background", "text", "border"].filter((f) => (Array.isArray(fams) ? fams.includes(f) : isObj(fams) ? (fams as Dict)[f] !== false && (fams as Dict)[f] !== undefined : true));
    const was = "<was>";
    if (chosen.length > 0) {
      tonesReadByUtilities = true;
      ctx.item({ kind: "dropped", path: "utilities.colors", what: "colour classes 0.1 made for named tones 0.2 does not write are lost (0.2 writes a tone only where a token, part or element reads it)", fix: "write the tone again (--keep-tones, or by hand) and add the class by hand in a part, or use the palette's base", entries: dropped.flatMap((d) => d.names.map((n) => n.split(":")[0]!.trim()).flatMap((tone) => chosen.map((f) => `${was}-utilities-${f}-${d.token.replace(/^colors\./, "").split(".").map((x) => x.toLowerCase()).join("-")}-${tone}`))) });
    }
  }
  const headline = headlineOf(utilityNames, isObj((whole ?? ordered)["utilities"]));
  const file = options.file;
  const shades = options.shadesFollowModes === true ? `yes (${options.shadesSource ?? "flag"})` : "no (0.1's default)";
  const sorted = orderItems(items);
  return {
    raw: clone(ordered),
    ...(whole !== undefined && { merged: clone(whole) }),
    report: renderReport({ ...(file !== undefined && { file }), items: sorted, colours, rewrites, deltaE, dropped, shades, ...(headline !== undefined && { headline }), ...(tonesReadByUtilities && { tonesReadByUtilities }) }),
    items: sorted,
    axes,
    messages: [],
    colours,
    rewrites,
    dropped,
    shades,
    sourceOf,
    utilityNames,
    axisClasses,
    winners,
    ...(headline !== undefined && { headline }),
    ...(tonesReadByUtilities && { tonesReadByUtilities }),
  };
}

/** Migrates a 0.1 raw theme (plain data: a `ref("x")` is the `{ ref: "x" }` it returns) to a 0.2 one, with its report. Throws `MigrateUsageError` when the input is not a 0.1 theme. */
/** The report's first line, and the run's: how much of 0.1's class surface the migrated theme has, and what the markup needs. */
function headlineOf(n: UtilityNames, utilities: boolean): string | undefined {
  const parts: string[] = [];
  const total = n.old.length;
  if (total > 0 && utilities) {
    const none = total - n.mapped;
    const tones = Object.entries(n.lost).reduce((x, [why, l]) => (why.startsWith("the generated tones") ? x + l.length : x), 0);
    parts.push(`${n.mapped} of ${n.exact ? "" : "about "}${total} 0.1 utility classes have a 0.2 class in the migrated theme (${none} ${none === 1 ? "has" : "have"} none, listed with why${tones * 2 > none ? "; most are generated tones, which --keep-tones writes" : ""}). An app build prints only the classes its files write in the new spelling: change your markup (--scan writes migrate-classes.json, old name to new) or the class is gone; name the classes built at run time in utilities.keep`);
  }
  if (n.recipes.length > 0) {
    const kept = n.recipes.filter((r) => r.now !== undefined).length;
    parts.push(`0.1's ${n.recipes.length} recipe ${n.recipes.length === 1 ? "class is" : "classes are"} listed old to new in the report (${kept} printed as ${kept === 1 ? "a mixin class" : "mixin classes"}): an app build prints only the ones its files write, so change your markup`);
  }
  return parts.length === 0 ? undefined : parts.join(". ");
}

export function migrate(raw01: unknown, options: MigrateOptions = {}): MigrateResult {
  return migrateWith(PASSES, raw01, options);
}
