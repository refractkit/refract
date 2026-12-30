// `migrate(raw01, options)`: the pure half of `refract migrate` (step 215a, Q1178). It reads a 0.1 raw theme as plain data, runs the passes in order and returns the 0.2 raw theme with the report
// (ADR 0009 decision 5: a one-shot data transform, not syntax-preserving). It touches no file: the CLI loads, checks and writes.
import { componentsOf, draftAxes } from "./axes.js";
import { deriveAxes } from "./parent-axes.js";
import { followRenames, renameReservedComponents } from "./output-names.js";
import { listMixins } from "./passes/mixin-classes.js";
import { settleNames, tellClasses } from "./passes/utilities.js";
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
  const utilityNames: UtilityNames = { states: {}, breakpoints: [], containers: {}, old: [], classes: 0, bases: {}, excluded: {}, mapped: 0, lost: {}, exact: true };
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
  // two utility classes with one name leave one token out, and a component or a part named like a class is renamed with the reserved ones: the written theme builds
  const made = settleNames(ordered, utilityNames);
  const renamed = renameReservedComponents(ordered, (i) => lines.push(i), made);
  followRenames(renamed, { axisClasses, winners, items });
  for (const k of [...origin.keys()]) {
    const to = renamed.path(k);
    if (to !== k) origin.set(to, origin.get(k)!);
  }
  items.push(...lines);
  listMixins(ordered, made);
  tellClasses(ordered, utilityNames, (i) => ctx.item(i));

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
  const total = utilityNames.old.length;
  const about = utilityNames.exact ? "" : "about ";
  const headline = total > 0 && isObj(ordered["utilities"]) ? `${utilityNames.mapped} of ${about}${total} 0.1 utility classes have a 0.2 class in the migrated theme (${total - utilityNames.mapped} have none, listed with why). An app build prints only the classes its files write in the new spelling: change your markup (--scan writes migrate-classes.json, old name to new) or the class is gone; name the classes built at run time in utilities.keep` : undefined;
  const file = options.file;
  const shades = options.shadesFollowModes === true ? `yes (${options.shadesSource ?? "flag"})` : "no (0.1's default)";
  const sorted = orderItems(items);
  return {
    raw: clone(ordered),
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
export function migrate(raw01: unknown, options: MigrateOptions = {}): MigrateResult {
  return migrateWith(PASSES, raw01, options);
}
