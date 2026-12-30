// The `structures` pass (step 220b, ADR 0009 decision 5, ADR 0002 decision 13, R-IN-8, Q365, Q373, Q1228): layout's structure settings (`columns`, `container`, `stacks`, `grids`) as 0.2 has them.
// What it does, key by key, is the table `INVENTORY` below (the progress file of the step prints the same table; a test walks 0.1's type keys against it):
//  - a bare name (`gap: "sm"`) is `ref()` of the domain 0.1 read (stacks, grids and a container's inset: `layout.spacing`; columns' gap: `layout.gutters`; `"base"` is the token itself);
//  - `responsive` is a `when` list of `{ if: { at }, ...settings }` through the same `atCondition` the components pass uses (`query` default `exact`, as for 0.1's recipes);
//  - a container's variants are its children, each with the mode, cap and inset 0.1 gave it (0.1 read an object variant with no `base` as `fixed`, and gave every variant the container's cap);
//  - what 0.2 has no setting for is listed, never invented: a container's `gutter` (0.1 printed it as `gap`), a `responsive` entry with a `target`.
// It runs before `domains`, so `domains` copies only what is left.
import { clone, formatPath, isObj } from "../path.js";
import { planBreakpoints } from "./breakpoints.js";
import { atCondition, DEFAULT_BREAKPOINTS, isZeroBreakpoint, useBreakpoints } from "./conditions.js";
import type { Dict, Pass, Segment } from "../types.js";

/** One row of the inventory: a 0.1 key, what the code does with it (`emits`), and its 0.2 form. */
export interface InventoryRow {
  /** `ColumnsConfig.size`, `GridDefinition.responsive[].gap`, ... (the keys come from 0.1's types: `test/fixtures/0.1/layout-keys.json`). */
  key: string;
  /**
   * What the code emits for it, which the test checks by migrating a theme that writes the key: `written` (the key is in the 0.2 structure), `written:<key>` (written as another key), `when` (a `when` entry),
   * or the item kind that lists it (`dropped`, `done`, `check`); `values`, `units` and `config` are another pass's, tested where it is.
   */
  emits: string;
  /** Its 0.2 form, or `dropped: <why>`. */
  form: string;
}

/** Every key of 0.1's structure types, scale options and unit options. The progress file prints this table. */
export const INVENTORY: readonly InventoryRow[] = [
  { key: "ColumnsValue (number)", emits: "written:size", form: "columns: { size, gap: { x: ref(\"layout.gutters\") } } (0.1's number was { size }, with the implied column gap); the number itself when the theme has no gutters" },
  { key: "ColumnsConfig.size", emits: "written", form: "the same key" },
  { key: "ColumnsConfig.gap", emits: "written", form: "gap: ref(\"layout.gutters.<name>\") (\"base\" is ref(\"layout.gutters\")) for a string (both axes), { x, y } each a ref" },
  { key: "ColumnsConfig.gutter", emits: "written:gap", form: "gap: { x: ref(...) } (0.1: the column gap only)" },
  { key: "ColumnsConfig.inset", emits: "dropped", form: "dropped: 0.2's row has no padding; the container keeps its own inset (or spacing's base) and the row's is listed" },
  { key: "ColumnsConfig (no gap, no gutter)", emits: "done", form: "gap: { x: ref(\"layout.gutters\") } written, with a done line (0.1 implied the column gap)" },
  { key: "GridDefinition.templateColumns", emits: "written", form: "the same key" },
  { key: "GridDefinition.templateRows", emits: "written", form: "the same key" },
  { key: "GridDefinition.autoRows", emits: "written", form: "the same key" },
  { key: "GridDefinition.autoColumns", emits: "written", form: "the same key" },
  { key: "GridDefinition.justifyItems", emits: "written", form: "the same key" },
  { key: "GridDefinition.alignItems", emits: "written", form: "the same key" },
  { key: "GridDefinition.justifyContent", emits: "written", form: "the same key" },
  { key: "GridDefinition.alignContent", emits: "written", form: "the same key" },
  { key: "GridDefinition.gap", emits: "written", form: "ref(\"layout.spacing.<name>\") (\"base\" is ref(\"layout.spacing\"))" },
  { key: "GridDefinition.responsive", emits: "when", form: "a `when` list of { if: { at }, ... } entries (query exact: only; min: the name; max: { max: <next breakpoint> })" },
  { key: "GridDefinition.responsive[].templateColumns", emits: "when", form: "the same key in the when entry" },
  { key: "GridDefinition.responsive[].templateRows", emits: "when", form: "the same key in the when entry" },
  { key: "GridDefinition.responsive[].autoRows", emits: "when", form: "the same key in the when entry" },
  { key: "GridDefinition.responsive[].autoColumns", emits: "when", form: "the same key in the when entry" },
  { key: "GridDefinition.responsive[].justifyItems", emits: "when", form: "the same key in the when entry" },
  { key: "GridDefinition.responsive[].alignItems", emits: "when", form: "the same key in the when entry" },
  { key: "GridDefinition.responsive[].justifyContent", emits: "when", form: "the same key in the when entry" },
  { key: "GridDefinition.responsive[].alignContent", emits: "when", form: "the same key in the when entry" },
  { key: "GridDefinition.responsive[].gap", emits: "when", form: "the same key in the when entry (a ref)" },
  { key: "GridDefinition.responsive[].breakpoint", emits: "when", form: "if.at" },
  { key: "GridDefinition.responsive[].query", emits: "when", form: "if.at (exact, min, max)" },
  { key: "StackDefinition.direction", emits: "written", form: "the same key" },
  { key: "StackDefinition.align", emits: "written", form: "the same key" },
  { key: "StackDefinition.justify", emits: "written", form: "the same key" },
  { key: "StackDefinition.wrap", emits: "written", form: "the same key" },
  { key: "StackDefinition.inline", emits: "written", form: "the same key" },
  { key: "StackDefinition.gap", emits: "written", form: "ref(\"layout.spacing.<name>\") (\"base\" is ref(\"layout.spacing\"))" },
  { key: "StackDefinition.responsive", emits: "when", form: "a `when` list, as a grid's" },
  { key: "StackDefinition.responsive[].direction", emits: "when", form: "the same key in the when entry" },
  { key: "StackDefinition.responsive[].align", emits: "when", form: "the same key in the when entry" },
  { key: "StackDefinition.responsive[].justify", emits: "when", form: "the same key in the when entry" },
  { key: "StackDefinition.responsive[].wrap", emits: "when", form: "the same key in the when entry" },
  { key: "StackDefinition.responsive[].inline", emits: "when", form: "the same key in the when entry" },
  { key: "StackDefinition.responsive[].breakpoint", emits: "when", form: "if.at" },
  { key: "StackDefinition.responsive[].query", emits: "when", form: "if.at" },
  { key: "StackDefinition.responsive[].gap", emits: "done", form: "0.1 never read a gap in a stack's responsive entry (not in its type): a done line, nothing written" },
  { key: "ContainerRaw (string)", emits: "written:base", form: "{ base: <mode> }; a width (\"960px\") is base: \"fluid\" with that maxWidth" },
  { key: "ContainerRaw.base", emits: "written", form: "base (written always: 0.2 requires it; 0.1's default was fixed); a width is fluid + maxWidth" },
  { key: "ContainerRaw.inset", emits: "written", form: "ref(\"layout.spacing.<name>\") (\"base\" is ref(\"layout.spacing\")) (0.1 gave a container with no inset spacing's base: written)" },
  { key: "ContainerRaw.gutter", emits: "dropped", form: "dropped: 0.2's container has no gap. 0.1 printed gutter as `gap` of a flex container, so with no direction it did nothing (a done line); with a direction it is listed with the fix to put the gap on a stack inside the container" },
  { key: "ContainerRaw.direction", emits: "written", form: "the same key (row | column)" },
  { key: "ContainerRaw.align", emits: "written", form: "the same key" },
  { key: "ContainerRaw.justify", emits: "written", form: "the same key" },
  { key: "ContainerRaw.maxWidth", emits: "written", form: "fixed keeps a breakpoint name or px; fluid: a sizes name is ref(\"layout.sizes.<name>\"), a breakpoint name its px width, a number or length as written" },
  { key: "ContainerRaw.variants", emits: "written:v", form: "children of the container (each with its mode, cap, inset, direction, align, justify)" },
  { key: "ContainerRaw.responsive", emits: "when", form: "a `when` list on the container; the entry reaches every variant in 0.2, so each variant that does not set the key gets a check line" },
  { key: "ContainerVariantRaw (string)", emits: "written:base", form: "a child { base: <mode> }" },
  { key: "ContainerVariantRaw.base", emits: "written", form: "base (an object variant with none was fixed in 0.1, so it is written when the container is fluid)" },
  { key: "ContainerVariantRaw.inset", emits: "written", form: "ref(\"layout.spacing.<name>\") (\"base\" is ref(\"layout.spacing\"))" },
  { key: "ContainerVariantRaw.gutter", emits: "dropped", form: "dropped: no gap on a container (see ContainerRaw.gutter)" },
  { key: "ContainerVariantRaw.direction", emits: "written", form: "the same key" },
  { key: "ContainerVariantRaw.align", emits: "written", form: "the same key" },
  { key: "ContainerVariantRaw.justify", emits: "written", form: "the same key" },
  { key: "ContainerVariantRaw.maxWidth", emits: "written", form: "as ContainerRaw.maxWidth; a cap the container had and the variant would not inherit in 0.2 is written (or \"none\")" },
  { key: "ContainerRaw.responsive[].breakpoint", emits: "when", form: "if.at" },
  { key: "ContainerRaw.responsive[].query", emits: "when", form: "if.at (exact, min, max)" },
  { key: "ContainerRaw.responsive[].target", emits: "dropped", form: "dropped: a container variant takes no `when`; the entry is listed with the fix" },
  { key: "ContainerRaw.responsive[].direction", emits: "when", form: "the same key in the when entry" },
  { key: "ContainerRaw.responsive[].align", emits: "when", form: "the same key in the when entry" },
  { key: "ContainerRaw.responsive[].justify", emits: "when", form: "the same key in the when entry" },
  { key: "ContainerRaw.responsive[].inset", emits: "done", form: "0.1 printed the base inset again (the entry's value was never read): a done line, nothing written" },
  { key: "ContainerRaw.responsive[].gutter", emits: "done", form: "0.1 printed the base gutter again (never read): a done line, nothing written" },
  { key: "LayoutScaleExtras.ratio", emits: "values", form: "scale: { curve: \"modular\", ratio, steps, anchor } (the values pass, 216a)" },
  { key: "LayoutScaleExtras.step", emits: "values", form: "scale: { curve: \"multiples\", factors } (the values pass, 216a)" },
  { key: "LayoutScaleExtras.steps", emits: "values", form: "scale.steps, or the multiples' names (the values pass)" },
  { key: "LayoutScaleExtras (steps left out)", emits: "values", form: "0.1's default ladder xs..4xl, written as scale.steps (the values pass)" },
  { key: "LayoutScaleExtras (inside responsive)", emits: "dropped", form: "dropped: a ramp in a `responsive` entry regenerated the whole scale at the breakpoint; 0.2's token has no scale per breakpoint, so the list is listed with the fix (the values pass)" },
  { key: "Slot.unit", emits: "written", form: "the same key `unit` on the slot (the values pass copies it)" },
  { key: "UnitsConfig.default", emits: "units", form: "the `unit` of every length slot the theme has, where it is not the slot's 0.2 default (withConfigKeys); shadow and line-height roles listed" },
  { key: "UnitsConfig.<subsystem>", emits: "units", form: "the `unit` of that subsystem's length slots (withConfigKeys)" },
  { key: "UnitsConfig.<subsystem>.<property>", emits: "units", form: "the `unit` of that slot (withConfigKeys); a unit the slot does not take (em, vw, ...) is listed" },
  { key: "UnitsConfig value \"none\"", emits: "units", form: "a unitless line height is 0.2's default; any other path with \"none\" is listed" },
  { key: "UnitResolutionConfig.baseFontSize", emits: "config", form: "rootSize (config.ts, 218)" },
];

/** The keys of layout that are structure settings, not tokens. */
export const STRUCTURE_KEYS: readonly string[] = ["columns", "container", "grids", "stacks"];

/** The settings a stack, a grid and a container's `when` entry carry over unchanged, by structure. */
const FLEX = ["direction", "align", "justify"];
const STACK_KEYS = [...FLEX, "wrap", "inline"];
const GRID_KEYS = ["templateColumns", "templateRows", "autoRows", "autoColumns", "justifyItems", "alignItems", "justifyContent", "alignContent"];

/** 0.1's slot a bare name names: `base` is the token itself. */
export const tokenRef = (domain: "spacing" | "gutters" | "sizes", v: unknown): unknown => (typeof v === "string" ? { ref: v === "base" ? `layout.${domain}` : `layout.${domain}.${v}` } : clone(v));

export const structures: Pass = {
  name: "structures",
  run(ctx) {
    const layout = ctx.old["layout"];
    if (!isObj(layout)) return;
    useBreakpoints(ctx.old["breakpoints"]);
    // 0.1's default breakpoints when the theme has none (a fluid cap's breakpoint name is converted at 0.1's width)
    const bps: Record<string, number> = isObj(ctx.old["breakpoints"]) ? {} : { ...DEFAULT_BREAKPOINTS };
    if (isObj(ctx.old["breakpoints"])) for (const [k, v] of Object.entries(ctx.old["breakpoints"])) if (typeof v === "number") bps[k] = v;
    // the widths the built theme has: the overlap check compares those (the media pass writes `breakpoints`, or nothing when 0.2's starter set applies)
    const ebps = planBreakpoints(ctx.old, ctx.child).effective;
    const sizes = layout["sizes"];
    // 0.1's `collectSizeNames`: the variants of `sizes` and `base`
    const sizeNames = new Set<string>(isObj(sizes) ? [...(sizes["base"] !== undefined ? ["base"] : []), ...(isObj(sizes["variants"]) ? Object.keys(sizes["variants"]) : [])] : []);
    const has = (k: string): boolean => layout[k] !== undefined;
    /** A scale with a base, which `ref("layout.<k>")` names: a number or a string length (`spacing: "1rem"`), or an object with a `base`. */
    const scale = (k: string): boolean => typeof layout[k] === "number" || typeof layout[k] === "string" || (isObj(layout[k]) && (layout[k] as Dict)["base"] !== undefined);
    const refs = (n = 1): void => ctx.rewrite("structure-ref", n);

    // a path is shown as core shows it (`layout.stacks.a.responsive[0]`), so it is formatted here: the context reads a list of segments as names
    const item = (kind: "unmigrated" | "dropped" | "check" | "done", path: readonly Segment[], what: string, fix: string): void => ctx.item({ kind, path: formatPath(path), what, fix });
    const put = (key: string, value: unknown, from: string): void => {
      ctx.set(["layout", key], value, ["layout", from]);
      ctx.claim(["layout", key]);
    };

    /** `responsive` of a stack, a grid or the container as `when` entries; `read` picks the settings an entry writes. */
    const whenOf = (path: readonly Segment[], list: unknown, read: (e: Dict, at: readonly Segment[]) => Dict): Dict[] | undefined => {
      if (list === undefined) return undefined;
      if (!Array.isArray(list)) {
        item("unmigrated", [...path, "responsive"], "the 0.1 responsive is not a list of entries", "write a `when` list of { if: { at }, <settings> } entries");
        return undefined;
      }
      const out: Dict[] = [];
      const ranges: { at: unknown; keys: string[]; index: number }[] = [];
      list.forEach((e, i) => {
        const here = [...path, "responsive", i];
        if (!isObj(e) || typeof e["breakpoint"] !== "string") return void item("unmigrated", here, "this responsive entry has no breakpoint name", "write it as a `when` entry { if: { at: \"<breakpoint>\" }, <settings> }");
        const q = e["query"];
        if (q !== undefined && q !== "min" && q !== "max" && q !== "exact") return void item("dropped", here, `the query ${JSON.stringify(q)} is not min, max or exact`, "write the entry as a `when` entry with the `at` you mean");
        const at = atCondition(e["breakpoint"], q ?? "exact");
        const settings = read(e, here);
        // 0.1 printed nothing for an entry that wrote no setting
        if (Object.keys(settings).length === 0) return;
        if (at === undefined)
          return void (isZeroBreakpoint(e["breakpoint"])
            ? item("dropped", here, `${e["breakpoint"]} is the zero-width breakpoint, which 0.2 does not write: from it up is every width`, "write the entry's settings in the base")
            : item("dropped", here, `${e["breakpoint"]} is the last breakpoint, so a max query has no upper end in 0.2`, "write the entry as a `when` entry with an `at` (a min or an only), or move its settings to the base"));
        out.push({ if: { at }, ...settings });
        ranges.push({ at, keys: Object.keys(settings), index: i });
        ctx.rewrite("structure-when");
      });
      // 0.1 printed the entries in the list's order, 0.2 sorts them by width: an overlap whose winner changes is listed
      const px = (n: string): number => ebps[n] ?? 0;
      const sort = (at: unknown): number => (typeof at === "string" ? px(at) : isObj(at) && typeof at["only"] === "string" ? px(at["only"]) + 0.5 : isObj(at) && typeof at["max"] === "string" ? -1e6 - px(at["max"]) : 0);
      const span = (at: unknown): [number, number] => (typeof at === "string" ? [px(at), Infinity] : isObj(at) && typeof at["only"] === "string" ? [px(at["only"]), Math.min(...Object.values(ebps).filter((v) => v > px(at["only"] as string)), Infinity)] : [0, isObj(at) && typeof at["max"] === "string" ? px(at["max"]) : Infinity]);
      for (let a = 0; a < ranges.length; a++)
        for (let b = a + 1; b < ranges.length; b++) {
          const x = ranges[a]!;
          const y = ranges[b]!;
          const [x0, x1] = span(x.at);
          const [y0, y1] = span(y.at);
          if (x0 < y1 && y0 < x1 && x.keys.some((k) => y.keys.includes(k)) && sort(y.at) < sort(x.at))
            item("check", [...path, "responsive", y.index], "this entry overlaps an earlier one that sets the same key, and 0.2 orders the entries by width where 0.1 kept the list's order: the winner may differ", "check the result at the widths where both apply, or write the entries in width order");
        }
      return out.length === 0 ? undefined : out;
    };

    // ---- stacks and grids: the same shape, other keys
    const flat = (path: readonly Segment[], src: unknown, keys: readonly string[], write: Dict, token: boolean, entry = false): void => {
      if (!isObj(src)) return;
      for (const k of keys) if (src[k] !== undefined) write[k] = clone(src[k]);
      if (src["gap"] !== undefined && token) {
        write["gap"] = tokenRef("spacing", src["gap"]);
        if (typeof src["gap"] === "string") refs();
      }
      const known = new Set([...keys, "gap", ...(entry ? ["breakpoint", "query"] : ["responsive"])]);
      if (entry && !token && src["gap"] !== undefined) item("done", [...path, "gap"], "0.1 never read a gap in a stack's responsive entry", "0.2 needs nothing: the entry's gap is not written");
      for (const k of Object.keys(src)) if (!known.has(k)) item("dropped", [...path, k], `the 0.1 key ${k} is not one of this structure's settings`, "remove it, or write it by hand");
    };
    for (const [key, keys] of [["stacks", STACK_KEYS], ["grids", GRID_KEYS]] as const) {
      const all = layout[key];
      if (all === undefined) continue;
      if (!isObj(all)) {
        item("unmigrated", ["layout", key], `layout.${key} is not an object of named ${key}`, `write it as { <name>: { ... } }`);
        continue;
      }
      const out: Dict = {};
      for (const [name, def] of Object.entries(all)) {
        const path = ["layout", key, name];
        const one: Dict = {};
        if (!isObj(def)) {
          item("unmigrated", path, `the ${key === "stacks" ? "stack" : "grid"} ${name} is not an object of settings`, "write its settings by hand");
          continue;
        }
        flat(path, def, keys, one, true);
        const w = whenOf(path, def["responsive"], (e, at) => {
          const entry: Dict = {};
          flat(at, e, keys, entry, key === "grids", true);
          // 0.1's responsive entry knows `breakpoint` and `query` besides the settings
          return entry;
        });
        if (w !== undefined) one["when"] = w;
        out[name] = one;
      }
      put(key, out, key);
    }

    // ---- the container
    // a child writes no 0.1 default where the parent has a container, and so the defaults (Q1278): no default container, and no default inset
    const below = isObj(ctx.parent?.["layout"]) ? (ctx.parent!["layout"] as Dict)["container"] : undefined;
    const over = ctx.child && !(ctx.parent !== undefined && below === undefined);
    const rawContainer = layout["container"];
    const rawColumns = layout["columns"];
    /** The cap of a container (or variant) of `mode`, as 0.2 reads it. */
    const cap = (mode: string, m: unknown): unknown => {
      if (m === undefined) return undefined;
      if (mode === "fixed" || typeof m === "number" || typeof m !== "string") return m;
      if (sizeNames.has(m)) {
        refs();
        return { ref: m === "base" ? "layout.sizes" : `layout.sizes.${m}` };
      }
      return bps[m] !== undefined ? bps[m] : m;
    };
    /** A mode: `fixed`, `fluid`, or a width (0.1: the container's `max-width` as written, no steps; 0.2: fluid with that cap). */
    const modeOf = (m: unknown): { base: "fixed" | "fluid"; width?: unknown } => (m === "fixed" || m === "fluid" ? { base: m } : { base: "fluid", width: m });

    type Parent = { base: "fixed" | "fluid"; max?: unknown; written?: unknown; direction?: unknown };
    const one = (path: readonly Segment[], src: Dict, own: Parent | undefined): { out: Dict; base: "fixed" | "fluid"; written: unknown; authoredMax: unknown; direction: unknown } => {
      const out: Dict = {};
      // 0.1: an object with no `base` is fixed; a variant never inherits its parent's mode
      const mode = modeOf(src["base"] ?? "fixed");
      const base = mode.base;
      // a child that does not name the mode leaves it to the parent (Q1278)
      if ((own === undefined || base !== own.base || src["base"] !== undefined) && !(over && src["base"] === undefined)) out["base"] = base;
      if (mode.width !== undefined && src["maxWidth"] !== undefined) item("done", path, "0.1 read a container's width mode as its max-width and ignored maxWidth", "0.2 writes the width as maxWidth of a fluid container; the ignored maxWidth is not written");
      // 0.1: a variant has the container's cap unless it writes its own
      const wantRaw = mode.width !== undefined ? mode.width : (src["maxWidth"] ?? (own === undefined ? undefined : own.max));
      const want = mode.width !== undefined ? mode.width : cap(base, wantRaw);
      if (src["inset"] !== undefined) {
        out["inset"] = tokenRef("spacing", src["inset"]);
        if (typeof src["inset"] === "string") refs();
      }
      const inherited = own === undefined || own.base !== base ? undefined : own.written;
      if (want !== undefined && JSON.stringify(want) !== JSON.stringify(inherited)) out["maxWidth"] = clone(want);
      else if (want === undefined && inherited !== undefined) out["maxWidth"] = "none";
      for (const k of FLEX) if (src[k] !== undefined) out[k] = clone(src[k]);
      const direction = src["direction"] ?? own?.direction;
      if (src["gutter"] !== undefined) {
        // 0.1 printed gutter as `gap`, which a block container ignores: with no direction the container was not a flex box and the gap did nothing (structural.ts: display flex only with a direction)
        if (direction === undefined) item("done", [...path, "gutter"], "0.1 printed the container's gutter as a gap, and a container with no direction is a block box, where a gap does nothing", "0.2 needs nothing: the gutter is not written");
        else {
          const g = typeof src["gutter"] === "string" ? (src["gutter"] === "base" ? "layout.gutters" : `layout.gutters.${src["gutter"]}`) : "layout.gutters.<n>";
          item("dropped", [...path, "gutter"], "0.2's container has no gap: 0.1 printed gutter as the gap between the children of the container's flex box", `put the gap on a stack inside the container (stacks.<name>: { gap: ref("${g}") })`);
        }
      }
      for (const k of Object.keys(src)) if (!["base", "inset", "gutter", "maxWidth", "variants", "responsive", ...FLEX].includes(k)) item("dropped", [...path, k], `the 0.1 key ${k} is not one of the container's settings`, "remove it, or write it by hand");
      return { out, base, written: want, authoredMax: src["maxWidth"], direction };
    };

    if (!(over && rawContainer === undefined)) {
      let src: Dict;
      let defaulted = false;
      if (rawContainer === undefined) {
        // 0.1 printed a fixed container whenever layout was there, padded by spacing's base (Q1264): written, so the class does not go (columns would otherwise generate a fluid one)
        src = { base: "fixed" };
        defaulted = true;
      } else if (typeof rawContainer === "string") src = { base: rawContainer };
      else if (isObj(rawContainer)) src = rawContainer;
      else {
        item("unmigrated", ["layout", "container"], "the 0.1 container is not a mode string or an object", "write container: { base: \"fixed\" | \"fluid\", ... }");
        src = { base: "fixed" };
        defaulted = true;
      }
      const columnsInset = isObj(rawColumns) ? rawColumns["inset"] : undefined;
      const withInset: Dict = { ...src };
      if (withInset["inset"] === undefined && scale("spacing") && !over) {
        withInset["inset"] = "base";
        item("done", ["layout", "container", "inset"], "0.1 padded a container with no inset by spacing's base", "Written as inset: ref(\"layout.spacing\")");
      }
      // 0.2's row has no padding (Q369): the container keeps its own inset (or spacing's base), and the row's is listed
      if (columnsInset !== undefined) item("dropped", ["layout", "columns", "inset"], "0.2's column row has no padding (the inset belongs to the container), and 0.1 padded the row by this inset as well as the container by its own", "the container's inset is kept; add the row's padding by hand if the layout needs it");
      const main = one(["layout", "container"], withInset, undefined);
      const out = main.out;
      const parent: Parent = { base: main.base, max: main.authoredMax, written: main.written, direction: main.direction };
      // the container's own `when`; a non-target entry reaches every child in 0.2, where 0.1 applied it to the container only
      const leaks: { keys: string[]; bp: string }[] = [];
      const w = whenOf(["layout", "container"], isObj(rawContainer) ? rawContainer["responsive"] : undefined, (e, at) => {
        const entry: Dict = {};
        for (const k of FLEX) if (e[k] !== undefined) entry[k] = clone(e[k]);
        if (e["target"] !== undefined) {
          item("dropped", at, `this entry targets the variant ${JSON.stringify(e["target"])}, and a container variant takes no \`when\``, "write the settings on the variant, or a `when` entry on the container if it applies to every variant");
          return {};
        }
        if (e["inset"] !== undefined) item("done", [...at, "inset"], "0.1 printed the base inset again for this entry (the entry's own value was never read)", "0.2 needs nothing");
        if (e["gutter"] !== undefined) item("done", [...at, "gutter"], "0.1 printed the base gutter again for this entry (the entry's own value was never read)", "0.2 needs nothing");
        if (Object.keys(entry).length > 0) leaks.push({ keys: Object.keys(entry), bp: String(e["breakpoint"]) });
        return entry;
      });
      const withWhen: Dict = { ...out };
      if (w !== undefined) withWhen["when"] = w;
      // the variants are the container's children
      if (isObj(rawContainer) && rawContainer["variants"] !== undefined) {
        const vs = rawContainer["variants"];
        if (!isObj(vs)) item("unmigrated", ["layout", "container", "variants"], "the container's variants are not an object", "write each variant as a child of the container");
        else
          for (const [name, v] of Object.entries(vs)) {
            const path = ["layout", "container", "variants", name];
            if (["base", "inset", "maxWidth", "direction", "align", "justify", "when"].includes(name) || name.startsWith("$")) {
              item("dropped", path, `a variant named ${JSON.stringify(name)} would read as a container setting in 0.2`, "rename the variant and its markup, then write it as a child of the container");
              continue;
            }
            const vSrc: Dict | undefined = typeof v === "string" ? { base: v } : isObj(v) ? v : undefined;
            if (vSrc === undefined) {
              item("unmigrated", path, "this variant is not a mode string or an object", "write it as a child of the container");
              continue;
            }
            withWhen[name] = one(path, vSrc, parent).out;
            for (const l of leaks) {
              const hit = l.keys.filter((k) => vSrc[k] === undefined);
              if (w !== undefined && hit.length > 0)
                item("check", ["layout", "container", name], `the container's responsive entry at ${l.bp} changes ${hit.join(", ")}, and in 0.2 it reaches every variant: 0.1 applied it to the container only (a variant takes no \`when\`)`, `check the variant at ${l.bp} and up; to keep it as it was, write ${hit.join(", ")} on the variant`);
            }
          }
      }
      put("container", withWhen, defaulted ? (has("columns") ? "columns" : "container") : "container");
      if (defaulted) item("done", ["layout", "container"], "0.1 printed a default fixed container whenever layout was there", "Written as container: { base: \"fixed\" } so the class stays");
      if (!defaulted) ctx.rewrite("structure-container");
    }

    // ---- columns
    if (rawColumns !== undefined) {
      const nonCol = (): void => void item("check", ["layout", "columns"], "0.1 gave every direct child of a column grid grid-column-end: span <size>; 0.2 sets it on `.col` only, so a child that is not a col is auto-placed in one track", "give the children the col class (or a span), or check that the layout does not rely on it");
      if (typeof rawColumns === "number" && !scale("gutters")) {
        put("columns", rawColumns, "columns");
        nonCol();
      }
      else if (typeof rawColumns === "number" || isObj(rawColumns)) {
        // the number form is `{ size }`
        const cfg: Dict = typeof rawColumns === "number" ? { size: rawColumns } : rawColumns;
        const out: Dict = { size: clone(cfg["size"]) };
        const gap = cfg["gap"];
        const g = (v: unknown): unknown => {
          if (typeof v === "string") refs();
          return tokenRef("gutters", v);
        };
        if (gap !== undefined) out["gap"] = isObj(gap) && ("x" in gap || "y" in gap) && Object.keys(gap).every((k) => k === "x" || k === "y") ? Object.fromEntries(Object.entries(gap).map(([k, v]) => [k, g(v)])) : g(gap);
        else if (cfg["gutter"] !== undefined) out["gap"] = { x: g(cfg["gutter"]) };
        else if (scale("gutters")) {
          out["gap"] = { x: { ref: "layout.gutters" } };
          item("done", ["layout", "columns", "gap"], "0.1 gave the columns the gutters' base as their column gap when none was written", "Written as gap: { x: ref(\"layout.gutters\") }");
        }
        for (const k of Object.keys(cfg)) if (!["size", "gap", "gutter", "inset"].includes(k)) item("dropped", ["layout", "columns", k], `the 0.1 key ${k} is not one of columns' settings`, "remove it, or write it by hand");
        put("columns", out, "columns");
        // ADR 0002: 0.1 set the full span on every direct child of the grid; 0.2 sets it on `.col` only
        nonCol();
      } else {
        item("unmigrated", ["layout", "columns"], "the 0.1 columns is not a count or { size, ... }", "write columns: 12, or columns: { size, gap }");
      }
    }
  },
};
