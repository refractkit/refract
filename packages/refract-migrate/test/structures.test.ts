// Step 220b (M1.T7.S13 part b): `refract migrate` of layout's structure settings (columns, container, stacks, grids), the generator options and the unit options. The inventory comes first (Q1228):
// every key of 0.1's types has a rewrite or a listed drop; then the fixture is migrated, built, and compared with what 0.1 itself printed (`fixtures/0.1/layout-0.1.json`, made by
// `golden/generate-layout.cjs` from the 0.1 library: this test never reads that library).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { migrate } from "../src/index.ts";
import { INVENTORY } from "../src/passes/structures.ts";
import { roleUnit, unitSlots } from "../src/units.ts";
import { withConfigKeys } from "../src/config.ts";
import type { ReportItem } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const HERE = `${__dirname}/`;
const fixture = (name: string): R => JSON.parse(readFileSync(`${HERE}fixtures/0.1/${name}`, "utf8")) as R;
const old = (layout: R, rest: R = {}): R => ({ breakpoints: { xs: 0, sm: 576, md: 768, lg: 1024, xl: 1280 }, ...rest, layout: { spacing: { base: 16, variants: { sm: 8, md: 16 } }, gutters: { base: 16, variants: { md: 24 } }, ...layout } });
const run = (layout: R, rest: R = {}) => migrate(old(layout, rest));
const at = (items: ReportItem[], path: string): ReportItem[] => items.filter((i) => i.path === path);
const unmigrated = (items: ReportItem[]): string[] => items.filter((i) => i.kind === "unmigrated").map((i) => i.path);

describe("1. the inventory (Q1228): every key of 0.1's types, scale options and unit options has a rewrite or a listed drop", () => {
  // the keys come from 0.1's own types, read by `golden/generate-layout-keys.cjs` (a key 0.1 adds is not missed by a hand-typed list)
  const types = fixture("layout-keys.json") as Record<string, string[]>;
  const derived: string[] = [
    ...types["forms"]!.map((f) => f.replace("ColumnsValue (number)", "ColumnsValue (number)")),
    ...["ColumnsConfig", "GridDefinition", "StackDefinition", "ContainerVariantRaw", "ContainerRaw", "LayoutScaleExtras"].flatMap((t) => types[t]!.map((k) => `${t}.${k}`)),
    ...["GridDefinition", "StackDefinition", "ContainerRaw"].flatMap((t) => types[`${t}.responsive[]`]!.map((k) => `${t}.responsive[].${k}`)),
  ];
  const rows = new Map(INVENTORY.map((r) => [r.key, r]));

  it("the key list is read from 0.1's types and has the keys the step names", () => {
    expect(derived.length).toBeGreaterThan(55);
    for (const k of ["ColumnsConfig.gutter", "GridDefinition.responsive[].gap", "ContainerRaw.responsive[].target", "ContainerVariantRaw.maxWidth", "LayoutScaleExtras.steps"]) expect(derived).toContain(k);
  });

  it("every derived key has a row with the item kind or rewrite the code emits, and a 0.2 form or `dropped: <why>`", () => {
    for (const k of derived) {
      const row = rows.get(k);
      expect(row, `inventory row for ${k}`).toBeDefined();
      expect(row!.emits, k).toMatch(/^(written(:\w+)?|when|dropped|done|check|values|units|config)$/);
      expect(row!.form.length, k).toBeGreaterThan(3);
    }
    expect(new Set(INVENTORY.map((r) => r.key)).size).toBe(INVENTORY.length);
  });

  // a theme that writes one key, and where its output and item are
  const VAL: Record<string, unknown> = { size: 12, gap: "md", gutter: "md", inset: "md", templateColumns: "1fr", templateRows: "1fr", autoRows: "auto", autoColumns: "auto", justifyItems: "start", alignItems: "start", justifyContent: "start", alignContent: "start", direction: "row", align: "center", justify: "start", wrap: "wrap", inline: true, base: "fluid", maxWidth: 600, breakpoint: "md", query: "min", target: "v" };
  interface Sample { layout: R; out: (raw: R) => unknown; prefix: string }
  const sample = (key: string): Sample | undefined => {
    const m = /^(\w+)(?: \((\w+)(?:, no gap, no gutter)?\))?(?:\.(responsive\[\]\.)?(\w+))?$/.exec(key.replace(" (no gap, no gutter)", "|nogap").replace("|nogap", ""));
    if (m === null) return undefined;
    const [, type, form, inResp, leaf] = m;
    const val = leaf === undefined ? undefined : VAL[leaf];
    const L = (o: R): Sample["layout"] => o;
    if (key === "ColumnsConfig (no gap, no gutter)") return { layout: L({ columns: { size: 6 } }), out: (r) => r.layout.columns, prefix: "layout.columns" };
    if (type === "ColumnsValue") return { layout: L({ columns: 12 }), out: (r) => r.layout.columns, prefix: "layout.columns" };
    if (type === "ColumnsConfig") return { layout: L({ columns: { size: 12, ...(leaf === "size" ? {} : { [leaf!]: val }) } }), out: (r) => r.layout.columns, prefix: "layout.columns" };
    if (type === "GridDefinition" || type === "StackDefinition") {
      const k = type === "GridDefinition" ? "grids" : "stacks";
      const setting = type === "GridDefinition" ? { templateColumns: "1fr" } : { direction: "row" };
      const entry = inResp === undefined ? (leaf === "responsive" ? { responsive: [{ breakpoint: "md", ...setting }] } : { [leaf!]: val }) : { responsive: [{ breakpoint: "md", query: "min", ...setting, ...(leaf === "breakpoint" || leaf === "query" ? {} : { [leaf!]: type === "StackDefinition" && leaf === "inline" ? false : val }) }] };
      return { layout: L({ [k]: { x: entry } }), out: (r) => r.layout[k].x, prefix: `layout.${k}.x` };
    }
    if (type === "ContainerRaw" && form === "string") return { layout: L({ container: "fluid" }), out: (r) => r.layout.container, prefix: "layout.container" };
    if (type === "ContainerVariantRaw" && form === "string") return { layout: L({ container: { base: "fixed", variants: { v: "fluid" } } }), out: (r) => r.layout.container.v, prefix: "layout.container" };
    if (type === "ContainerVariantRaw") return { layout: L({ container: { base: "fixed", direction: "row", variants: { v: { [leaf!]: val } } } }), out: (r) => r.layout.container.v, prefix: "layout.container" };
    if (type === "ContainerRaw" && inResp !== undefined) {
      const e: R = { breakpoint: "md", ...(leaf === "breakpoint" || leaf === "query" || leaf === "inset" || leaf === "gutter" || leaf === "target" ? { direction: "row" } : {}), ...(leaf === "breakpoint" ? {} : { [leaf!]: val }) };
      return { layout: L({ container: { base: "fixed", variants: { v: { base: "fluid" } }, responsive: [e] } }), out: (r) => r.layout.container, prefix: "layout.container" };
    }
    if (type === "ContainerRaw") {
      const v = leaf === "variants" ? { v: { base: "fluid" } } : leaf === "responsive" ? [{ breakpoint: "md", direction: "row" }] : val;
      return { layout: L({ container: { direction: "row", ...(leaf === "base" ? {} : { [leaf!]: v }), base: leaf === "base" ? "fluid" : "fixed" } }), out: (r) => r.layout.container, prefix: "layout.container" };
    }
    return undefined;
  };
  it("each key a theme can write is emitted as its row says: written (as itself or another key), a `when` entry, or an item of that kind", () => {
    const checked: string[] = [];
    for (const row of INVENTORY) {
      if (["values", "units", "config"].includes(row.emits) || row.key === "Slot.unit" || row.key.startsWith("LayoutScaleExtras")) continue;
      const sp = row.key === "StackDefinition.responsive[].gap" ? { layout: { stacks: { x: { responsive: [{ breakpoint: "md", direction: "row", gap: "md" }] } } } as R, out: (r: R) => r.layout.stacks.x, prefix: "layout.stacks.x" } : sample(row.key);
      expect(sp, `a sample for ${row.key}`).toBeDefined();
      const r = run(sp!.layout);
      const out = JSON.stringify(sp!.out(r.raw as R));
      const leaf = row.key.replace(/^.*\./, "").replace(/ \(.*$/, "");
      if (row.emits === "when") expect(out, row.key).toContain('"when"');
      else if (row.emits.startsWith("written")) expect(out, row.key).toContain(`"${row.emits.includes(":") ? row.emits.split(":")[1] : leaf}"`);
      else expect(r.items.some((i) => i.kind === row.emits && i.path.startsWith(sp!.prefix)), `${row.emits} item for ${row.key}: ${r.items.map((i) => `${i.kind} ${i.path}`).join(", ")}`).toBe(true);
      checked.push(row.key);
    }
    expect(checked.length).toBeGreaterThan(60);
  });

  it("the scale and unit options are another pass's: a ramp, a step map, the default ladder, a ramp inside responsive, a slot's unit", () => {
    const L = (o: R): R => (migrate({ layout: { spacing: o } }).raw["layout"] as R).spacing as R;
    expect(L({ base: 16, ratio: 1.5, steps: ["a", "b"] }).scale).toMatchObject({ curve: "modular", ratio: 1.5, steps: ["a", "b"] });
    expect(L({ base: 16, step: 4, steps: { a: 1, b: 2 } }).scale).toBeDefined();
    expect(L({ base: 16, ratio: 1.5 }).scale.steps).toEqual(["xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"]);
    expect(L({ base: 4, unit: "rem" }).unit).toBe("rem");
    const ramp = migrate({ breakpoints: { xs: 0, md: 768 }, layout: { spacing: { base: 4, ratio: 1.5, responsive: [{ breakpoint: "md", ratio: 2 }] } } });
    expect(ramp.items.filter((i) => i.kind === "dropped").map((i) => i.path)).toEqual(["layout.spacing.responsive"]);
    expect((ramp.raw["layout"] as R).spacing.responsive).toBeUndefined();
  });

  it("each dropped key is listed with a fix; the drops in a theme that writes every one", () => {
    const r = run({
      columns: { size: 12, gap: { x: "md", y: "sm" }, inset: "md" },
      container: { base: "fixed", inset: "md", gutter: "md", direction: "row", maxWidth: "lg", variants: { v: { base: "fluid", gutter: "sm" } }, responsive: [{ breakpoint: "md", query: "min", direction: "column", inset: "sm", gutter: "sm" }, { breakpoint: "md", target: "v", direction: "row" }] },
    });
    expect(r.items.filter((i) => i.kind === "dropped").map((i) => i.path).sort()).toEqual(["layout.columns.inset", "layout.container.gutter", "layout.container.responsive[1]", "layout.container.variants.v.gutter"]);
    for (const i of r.items.filter((x) => x.kind === "dropped")) expect(i.fix.length, i.path).toBeGreaterThan(10);
  });
});

describe("2. the layout fixture", () => {
  const raw01 = fixture("layout.json");
  const result = migrate(raw01);

  it("migrates with nothing unmigrated (the breakpoints are written since step 221), lists what 0.2 has no form for as dropped, and builds with no error", async () => {
    expect(unmigrated(result.items)).toEqual([]);
    // the canonical 0.1 fixture: its aspect ratio "auto" has no token form, and its container's gutter is a gap of a column flex box
    expect(result.items.filter((i) => i.kind === "dropped").map((i) => i.path).sort()).toEqual(["layout.aspectRatio.base", "layout.container.gutter"]);
    expect(at(result.items, "layout.aspectRatio.base")[0]!.fix).toContain('css: { aspectRatio: "auto" }');
    expect(at(result.items, "layout.container.gutter")[0]!.fix).toContain('stacks.<name>: { gap: ref("layout.gutters") }');
    expect((result.raw["layout"] as R).aspectRatio).toEqual({ square: 1, video: "16/9", portrait: "3/4" });
    const b = await build(result.raw as never, { prefix: "df", adapters: [] } as never, { adapters: [] } as never);
    expect(b.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
    // no warning: the 0.1 breakpoint xs: 0 is not written (0.2's base holds at every width, and no entry names it; the media pass, step 221)
    expect(b.messages.filter((m) => m.level === "warning").map((m) => `${m.code} ${m.path}`)).toEqual([]);
  });

  it("a token's breakpoint value is in the breakpoint's own window, as 0.1 printed it (Q1263)", () => {
    expect(((result.raw["layout"] as R).spacing as R).relaxed.when).toEqual([{ if: { at: { only: "sm" } }, value: 20 }, { if: { at: { only: "lg" } }, value: 40 }]);
  });

  it("writes the structures: the container with its children, the column count, the grids and stacks with `when`", () => {
    const L = result.raw["layout"] as R;
    expect(L.container).toEqual({
      base: "fixed",
      inset: { ref: "layout.spacing" },
      direction: "column",
      narrow: { base: "fixed", maxWidth: "md" },
      wide: { base: "fluid", inset: { ref: "layout.spacing.relaxed" }, maxWidth: 1600 },
      full: { base: "fluid" },
    });
    // 0.1's `columns: 12` was { size: 12 } with the gutters' base as its column gap
    expect(L.columns).toEqual({ size: 12, gap: { x: { ref: "layout.gutters" } } });
    expect(L.grids.feature.when).toEqual([{ if: { at: { only: "md" } }, templateColumns: "repeat(2, minmax(0, 1fr))" }, { if: { at: { only: "sm" } }, templateColumns: "1fr" }]);
    expect(L.stacks.horizontal.when).toEqual([{ if: { at: { only: "sm" } }, direction: "column" }]);
  });

  // ---- what each structure computes to, at several widths: 0.1's printed CSS against the migrated theme's rules
  const golden = JSON.parse(readFileSync(`${HERE}fixtures/0.1/layout-0.1.json`, "utf8")) as { variablesCss: string; recipesCss: string };
  type Rule = { min?: number; max?: number; sel: string; decls: Record<string, string> };
  /** 0.1's CSS: rules with an optional `@media (min-width) and (max-width)` window. */
  const parse = (text: string): Rule[] => {
    const out: Rule[] = [];
    const walk = (s: string, win: { min?: number; max?: number }): void => {
      let i = 0;
      while (i < s.length) {
        const open = s.indexOf("{", i);
        if (open < 0) break;
        const head = s.slice(i, open).trim();
        let depth = 1;
        let j = open + 1;
        while (depth > 0 && j < s.length) {
          depth += s[j] === "{" ? 1 : s[j] === "}" ? -1 : 0;
          j++;
        }
        const body = s.slice(open + 1, j - 1);
        if (head.startsWith("@media")) {
          const min = /min-width:\s*([\d.]+)px/.exec(head);
          const max = /max-width:\s*([\d.]+)px/.exec(head);
          walk(body, { ...(min && { min: Number(min[1]) }), ...(max && { max: Number(max[1]) }) });
        } else if (!head.startsWith("@")) {
          const decls: Record<string, string> = {};
          for (const d of body.split(";")) {
            const k = d.indexOf(":");
            if (k > 0) decls[d.slice(0, k).trim()] = d.slice(k + 1).trim();
          }
          out.push({ ...win, sel: head.replace(/\s+/g, " "), decls });
        }
        i = j;
      }
    };
    walk(text.replace(/\/\*[\s\S]*?\*\//g, ""), {});
    return out;
  };
  // 0.1's variables at a width: the `:root` blocks, and the ones inside a window that holds the width, in order (each side is settled against its own tokens, so a window that differs fails)
  const varRules = parse(golden.variablesCss).filter((x) => x.sel === ":root");
  const varsAt = (w: number): Record<string, string> => Object.assign({}, ...varRules.filter((r) => ON(r, w)).map((r) => r.decls));
  const settle = (v: string, w: number): string => {
    const vars = varsAt(w);
    let s = v;
    for (let n = 0; n < 8; n++) {
      const m = /^var\((--[\w-]+)\)$/.exec(s);
      if (m === null) break;
      s = vars[m[1]!] ?? s;
    }
    return s;
  };
  const rules01 = parse(golden.recipesCss);
  const ON = (r: { min?: number; max?: number }, w: number): boolean => (r.min === undefined || w >= r.min) && (r.max === undefined || w <= r.max);
  const WIDTHS = [0, 400, 576, 700, 768, 900, 1023, 1024, 1100, 1280, 1400];
  const BP: Record<string, number> = { xs: 0, sm: 576, md: 768, lg: 1024, xl: 1280 };
  const NAMES = Object.keys(BP);

  /** A 0.2 token's value at a width, from the migrated theme: its `when` entry that holds the width, else its base. */
  const tokenAt = (path: string, w: number): string => {
    const [, group, name] = path.split(".") as [string, string, string | undefined];
    const g = (result.raw["layout"] as R)[group];
    const tok = name === undefined ? g.base : g[name];
    const hit = isRecord(tok) ? [...((tok.when ?? []) as R[])].reverse().find((e) => onAt(e.if.at, w)) : undefined;
    const v = hit !== undefined ? hit.value : isRecord(tok) ? tok.base : tok;
    return typeof v === "number" ? `${v}px` : String(v);
  };
  const isRecord = (v: unknown): v is R => typeof v === "object" && v !== null;
  /** 0.2's value of a declaration as the text 0.1 printed (a `ref` is its token's value at the width). */
  const show = (e: R, w: number): string => {
    if (e.kind === "ref") return tokenAt(String(e.path), w);
    const v = e.value;
    return v.kind === "length" ? `${v.value}${v.unit}` : v.kind === "css" ? v.text : v.kind === "string" ? v.value : String(v.value);
  };
  const ATTR: Record<string, string> = { "max-inline-size": "max-width", "inline-size": "width" };
  // an absent max-width is the initial `none`: both sides say it, so a `none` is compared, not dropped
  const norm = (d: Record<string, string>, w: number, cap = false): Record<string, string> => ({ ...(cap && { "max-width": "none" }), ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, settle(v, w)])) });
  const onAt = (c: R | undefined, w: number): boolean => {
    if (c === undefined) return true;
    if (typeof c.min === "string") return w >= BP[c.min]!;
    if (typeof c.only === "string") return w >= BP[c.only]! && w < (BP[NAMES[NAMES.indexOf(c.only) + 1]!] ?? Infinity);
    return typeof c.max === "string" ? w < BP[c.max]! : true;
  };
  let rules02: R[] = [];
  /** The effective declarations of one owner at a width, for the axis values given (later rules win, as the rules are sorted for the cascade). */
  const eff02 = (owner: string, w: number, axis: Record<string, string> = {}, cap = false): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const r of rules02.filter((x) => x.owner.path === `layout.structures.${owner}`)) {
      const a = r.condition.axis as Record<string, string> | undefined;
      if (a !== undefined && Object.entries(a).some(([k, v]) => axis[k] !== v)) continue;
      if (!onAt(r.condition.at, w)) continue;
      for (const d of r.declarations) out[ATTR[d.property] ?? d.property] = show(d.value, w);
    }
    return norm(out, w, cap);
  };
  const eff01 = (sel: string, w: number, cap = false): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const r of rules01.filter((x) => x.sel === sel && ON(x, w))) Object.assign(out, r.decls);
    return norm(out, w, cap);
  };
  const ready = build(result.raw as never, { prefix: "df", adapters: [] } as never, { adapters: [] } as never).then((b) => {
    rules02 = ((b.model as R).rules as R[]).filter((r) => r.owner.kind === "structural");
  });

  it("each grid and stack computes to the same declarations at every width", async () => {
    await ready;
    for (const w of WIDTHS) {
      for (const g of ["cards", "feature"]) expect(eff02(`grids.${g}`, w), `grid ${g} at ${w}`).toEqual(eff01(`.df-layout-grid-${g}`, w));
      for (const s of ["vertical", "horizontal", "pills"]) expect(eff02(`stacks.${s}`, w), `stack ${s} at ${w}`).toEqual(eff01(`.df-layout-stack-${s}`, w));
    }
  });

  it("the container and each variant compute to the same declarations at every width", async () => {
    await ready;
    for (const w of WIDTHS) {
      expect(eff02("container", w, {}, true), `container at ${w}`).toEqual(eff01(".df-layout-container", w, true));
      for (const v of ["narrow", "wide", "full"]) expect(eff02("container", w, { variant: v }, true), `container ${v} at ${w}`).toEqual(eff01(`.df-layout-container-${v}`, w, true));
    }
  });

  it("the column grid prints the same count, gap, spans and offsets, per breakpoint (0.1's row inset and `all` rule are 0.2's changed behaviour, and a check line says so; the comparison is model-level: 0.2 prints no structure CSS yet)", async () => {
    await ready;
    for (const w of WIDTHS) {
      const row0 = eff01(".df-columns", w);
      delete row0["padding-inline"];
      expect(eff02("columns.row", w), `row at ${w}`).toEqual(row0);
    }
    const rule = (sel: string, win?: string) => rules01.find((r) => r.sel === sel && (win === undefined ? r.min === undefined : r.min === BP[win]));
    const col = (axis: Record<string, string>, bp?: string) => rules02.find((r) => r.owner.path === "layout.structures.columns.col" && JSON.stringify(r.condition.axis ?? {}) === JSON.stringify(axis) && (bp === undefined ? r.condition.at === undefined : r.condition.at?.min === bp));
    for (const bp of [undefined, ...NAMES.filter((n) => BP[n]! > 0)]) {
      for (let n = 1; n <= 12; n++) {
        const a = rule(bp === undefined ? `.df-columns > .df-span-${n}` : `.df-columns > .df-${bp}-${n}`, bp)!;
        const b = col({ span: String(n) }, bp)!;
        expect(Object.fromEntries(b.declarations.map((d: R) => [d.property, show(d.value, 0)])), `span ${n} ${bp ?? ""}`).toEqual(a.decls);
      }
      for (let n = 0; n < 12; n++) {
        const a = rule(bp === undefined ? `.df-columns > .df-offset-${n}` : `.df-columns > .df-${bp}-offset-${n}`, bp)!;
        const b = col({ offset: String(n) }, bp)!;
        expect(Object.fromEntries(b.declarations.map((d: R) => [d.property, show(d.value, 0)])), `offset ${n} ${bp ?? ""}`).toEqual(a.decls);
      }
    }
  });

  it("a stack's bare gap is the spacing token, and a responsive stack is a `when` with `at`", () => {
    const L = result.raw["layout"] as R;
    expect(L.stacks.vertical.gap).toEqual({ ref: "layout.spacing.relaxed" });
    expect(L.stacks.horizontal.when[0]).toEqual({ if: { at: { only: "sm" } }, direction: "column" });
  });
});

describe("3. the forms of each structure", () => {
  it("a bare `gap: \"sm\"` is ref(\"layout.spacing.sm\"); `base` is the token itself; a ref object and a number stay as they are", () => {
    const L = run({ stacks: { a: { gap: "sm" }, b: { gap: "base" }, c: { gap: { ref: "layout.sizes.x" } } } }).raw["layout"] as R;
    expect(L.stacks.a.gap).toEqual({ ref: "layout.spacing.sm" });
    expect(L.stacks.b.gap).toEqual({ ref: "layout.spacing" });
    expect(L.stacks.c.gap).toEqual({ ref: "layout.sizes.x" });
  });

  it("a responsive stack's query: exact is `only`, min the name, max up to the next breakpoint; an entry that writes no setting prints nothing", () => {
    const r = run({ stacks: { a: { direction: "column", responsive: [{ breakpoint: "sm", direction: "row" }, { breakpoint: "md", query: "min", direction: "row" }, { breakpoint: "md", query: "max", wrap: "wrap" }, { breakpoint: "lg" }] } } });
    expect((r.raw["layout"] as R).stacks.a.when).toEqual([
      { if: { at: { only: "sm" } }, direction: "row" },
      { if: { at: "md" }, direction: "row" },
      { if: { at: { max: "lg" } }, wrap: "wrap" },
    ]);
  });

  it("an entry whose max query is the last breakpoint, or a query that is not min, max or exact, is listed", () => {
    const r = run({ stacks: { a: { responsive: [{ breakpoint: "xl", query: "max", direction: "row" }, { breakpoint: "sm", query: "near", direction: "row" }] } } });
    expect(r.items.filter((i) => i.kind === "dropped").map((i) => i.path)).toEqual(["layout.stacks.a.responsive[0]", "layout.stacks.a.responsive[1]"]);
    expect((r.raw["layout"] as R).stacks.a.when).toBeUndefined();
  });

  it("overlapping entries whose winner changes when 0.2 orders them by width are a check line", () => {
    const r = run({ grids: { a: { responsive: [{ breakpoint: "lg", query: "min", templateColumns: "3" }, { breakpoint: "md", query: "min", templateColumns: "2" }] } } });
    expect(at(r.items, "layout.grids.a.responsive[1]").map((i) => i.kind)).toEqual(["check"]);
    expect(run({ grids: { a: { responsive: [{ breakpoint: "md", query: "min", templateColumns: "2" }, { breakpoint: "lg", query: "min", templateColumns: "3" }] } } }).items.some((i) => i.kind === "check")).toBe(false);
  });

  it("columns: a number stays; a string gap is both axes; the implied gap is the column gap of the gutters' base; gutter is gap.x; the row's inset is listed", () => {
    expect((run({ columns: 12 }).raw["layout"] as R).columns).toEqual({ size: 12, gap: { x: { ref: "layout.gutters" } } });
    expect((migrate({ layout: { spacing: { base: 4 }, columns: 12 } }).raw["layout"] as R).columns).toBe(12);
    expect((run({ columns: { size: 6, gap: "md" } }).raw["layout"] as R).columns).toEqual({ size: 6, gap: { ref: "layout.gutters.md" } });
    const implied = run({ columns: { size: 6 } });
    expect((implied.raw["layout"] as R).columns).toEqual({ size: 6, gap: { x: { ref: "layout.gutters" } } });
    expect(implied.items.some((i) => i.kind === "done" && i.path === "layout.columns.gap")).toBe(true);
    expect((run({ columns: { size: 6, gutter: "md" } }).raw["layout"] as R).columns).toEqual({ size: 6, gap: { x: { ref: "layout.gutters.md" } } });
    // 0.1 padded the container by spacing's base and the row by columns.inset: the container keeps its padding, the row's is listed
    const moved = run({ columns: { size: 6, gap: "md", inset: "md" } });
    expect((moved.raw["layout"] as R).container).toMatchObject({ base: "fixed", inset: { ref: "layout.spacing" } });
    expect(at(moved.items, "layout.columns.inset").map((i) => i.kind)).toEqual(["dropped"]);
    const both = run({ columns: { size: 6, inset: "md" }, container: { base: "fluid", inset: "sm" } });
    expect((both.raw["layout"] as R).container.inset).toEqual({ ref: "layout.spacing.sm" });
    expect(at(both.items, "layout.columns.inset").map((i) => i.kind)).toEqual(["dropped"]);
  });

  it("with no gutters scale there is no implied gap (0.1 printed 0)", () => {
    const r = migrate({ layout: { spacing: { base: 4 }, columns: { size: 6 } } });
    expect((r.raw["layout"] as R).columns).toEqual({ size: 6 });
  });

  it("the container: a string is its mode, a width is fluid with that maxWidth, and 0.1's default is written (a fixed container padded by spacing's base)", () => {
    expect((run({ container: "fluid" }).raw["layout"] as R).container).toEqual({ base: "fluid", inset: { ref: "layout.spacing" } });
    expect((run({ container: "960px" }).raw["layout"] as R).container).toEqual({ base: "fluid", inset: { ref: "layout.spacing" }, maxWidth: "960px" });
    expect((run({ container: { base: 960, maxWidth: "lg" } }).raw["layout"] as R).container).toMatchObject({ base: "fluid", maxWidth: 960 });
    const none = run({ stacks: { a: {} } });
    expect((none.raw["layout"] as R).container).toEqual({ base: "fixed", inset: { ref: "layout.spacing" } });
    expect(none.items.some((i) => i.kind === "done" && i.path === "layout.container")).toBe(true);
    // a token-only layout gets the container 0.1 printed (Q1264), with its done line
    const tokens = run({});
    expect((tokens.raw["layout"] as R).container).toEqual({ base: "fixed", inset: { ref: "layout.spacing" } });
    expect(tokens.items.some((i) => i.kind === "done" && i.path === "layout.container")).toBe(true);
  });

  it("a fluid cap: a sizes name is a ref, a breakpoint name its width, a number or a length as written; a fixed cap stays a name or px", () => {
    const sizes = { sizes: { base: 1000, variants: { page: 1152 } } };
    expect((run({ ...sizes, container: { base: "fluid", maxWidth: "page" } }).raw["layout"] as R).container.maxWidth).toEqual({ ref: "layout.sizes.page" });
    expect((run({ ...sizes, container: { base: "fluid", maxWidth: "base" } }).raw["layout"] as R).container.maxWidth).toEqual({ ref: "layout.sizes" });
    expect((run({ container: { base: "fluid", maxWidth: "md" } }).raw["layout"] as R).container.maxWidth).toBe(768);
    expect((run({ container: { base: "fluid", maxWidth: "80rem" } }).raw["layout"] as R).container.maxWidth).toBe("80rem");
    expect((run({ container: { base: "fixed", maxWidth: "md" } }).raw["layout"] as R).container.maxWidth).toBe("md");
    expect((run({ container: { base: "fixed", maxWidth: 900 } }).raw["layout"] as R).container.maxWidth).toBe(900);
  });

  it("a variant: an object with no base was fixed in 0.1 (so it says so under a fluid container), and a cap the variant would not inherit is written", () => {
    const r = run({ container: { base: "fluid", maxWidth: 1200, variants: { a: { inset: "sm" }, b: "fluid", c: { base: "fluid", maxWidth: 600 }, d: { base: "fixed" } } } }).raw["layout"] as R;
    // a: fixed in 0.1 (no base), with the container's cap 1200 (a px number, kept by a fixed container)
    expect(r.container.a).toEqual({ base: "fixed", inset: { ref: "layout.spacing.sm" }, maxWidth: 1200 });
    expect(r.container.b).toEqual({ base: "fluid" });
    expect(r.container.c).toEqual({ base: "fluid", maxWidth: 600 });
    expect(r.container.d).toEqual({ base: "fixed", maxWidth: 1200 });
    // under a fixed container the variant with no base is the same mode: nothing to say
    const fixed = run({ container: { base: "fixed", maxWidth: "md", variants: { a: { inset: "sm" } } } }).raw["layout"] as R;
    expect(fixed.container.a).toEqual({ inset: { ref: "layout.spacing.sm" } });
    // a fluid variant of a capped fixed container takes the cap as a width (0.1: the breakpoint's px)
    const wide = run({ container: { base: "fixed", maxWidth: "md", variants: { w: "fluid" } } }).raw["layout"] as R;
    expect(wide.container.w).toEqual({ base: "fluid", maxWidth: 768 });
  });

  it("a variant named like a container setting is listed, not written", () => {
    const r = run({ container: { base: "fluid", variants: { inset: "fluid", ok: "fluid" } } });
    expect(r.items.filter((i) => i.kind === "dropped").map((i) => i.path)).toContain("layout.container.variants.inset");
    expect((r.raw["layout"] as R).container.ok).toEqual({ base: "fluid" });
  });

  it("a structure that is not an object is listed and carried", () => {
    const r = run({ stacks: "wide", grids: { a: 5 } });
    expect(unmigrated(r.items)).toEqual(expect.arrayContaining(["layout.stacks", "layout.grids.a"]));
  });

  it("an unknown key of a stack or a grid is listed", () => {
    const r = run({ stacks: { a: { direction: "row", reverse: true } }, grids: { g: { templateColumns: "1fr", areas: "x" } } });
    expect(r.items.filter((i) => i.kind === "dropped").map((i) => i.path)).toEqual(["layout.grids.g.areas", "layout.stacks.a.reverse"]);
  });

  it("every migrated structure builds with no error", async () => {
    const r = run({
      columns: { size: 12, gap: "md" },
      grids: { g: { templateColumns: "1fr", gap: "md", responsive: [{ breakpoint: "md", query: "min", templateColumns: "2fr" }] } },
      stacks: { s: { direction: "row", gap: "sm", responsive: [{ breakpoint: "sm", direction: "column" }] } },
      container: { base: "fixed", maxWidth: "lg", variants: { f: "fluid" }, responsive: [{ breakpoint: "md", direction: "row" }] },
    });
    const b = await build(r.raw as never, { prefix: "df", adapters: [] } as never, { adapters: [] } as never);
    expect(b.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
    // no warning either (xs: 0 is not written, step 221)
    expect(b.messages.filter((m) => m.level === "warning").map((m) => m.code)).toEqual([]);
  });
});

describe("3b. what changed without a line before (F4)", () => {
  const S = (o: R, rest: R = {}) => migrate({ ...rest, layout: o });
  it("a string scale counts as a scale for the implied gap and the container's inset", () => {
    const r = S({ spacing: "1rem", gutters: "24px", columns: 12 });
    const L = r.raw["layout"] as R;
    expect(L.columns).toEqual({ size: 12, gap: { x: { ref: "layout.gutters" } } });
    expect(L.container).toEqual({ base: "fixed", inset: { ref: "layout.spacing" } });
  });

  it("a container's responsive entry reaches every variant in 0.2: a check line per variant that does not set the key", () => {
    const r = run({ container: { base: "fixed", direction: "column", variants: { v: { base: "fluid" }, w: { base: "fluid", direction: "column" } }, responsive: [{ breakpoint: "md", query: "min", direction: "row" }] } });
    expect(r.items.filter((i) => i.kind === "check" && i.path.startsWith("layout.container.")).map((i) => i.path)).toEqual(["layout.container.v"]);
    expect(at(r.items, "layout.container.v")[0]!.what).toContain("direction");
    // an entry with no variants says nothing
    expect(run({ container: { base: "fixed", responsive: [{ breakpoint: "md", query: "min", direction: "row" }] } }).items.some((i) => i.kind === "check" && i.path === "layout.container")).toBe(false);
  });

  it("columns report the children that are not a col", () => {
    const r = run({ columns: { size: 6, gap: "md" } });
    expect(at(r.items, "layout.columns").map((i) => i.kind)).toEqual(["check"]);
    expect(at(r.items, "layout.columns")[0]!.what).toContain("`.col` only");
  });

  it("the overlap check reads the widths the built theme has: 0.1's defaults when the theme wrote none (they are written), its own table when it has one (the two order lg and md differently)", () => {
    const grids = { a: { responsive: [{ breakpoint: "lg", query: "min", templateColumns: "3" }, { breakpoint: "md", query: "min", templateColumns: "2" }] } };
    // defaults: md 768 < lg 992, so 0.2 sorts md first and lg wins where 0.1's list order had md win: a check line
    const defaults = migrate({ layout: { grids } });
    expect(defaults.raw["breakpoints"]).toEqual({ sm: 576, md: 768, lg: 992, xl: 1280 });
    expect(at(defaults.items, "layout.grids.a.responsive[1]").map((i) => i.kind)).toEqual(["check"]);
    // a table where lg (800) is below md (1000): the width order is the list order, so nothing changes
    const own = migrate({ breakpoints: { lg: 800, md: 1000 }, layout: { grids } });
    expect(at(own.items, "layout.grids.a.responsive[1]")).toEqual([]);
  });

  it("a container gutter: with no direction the gap did nothing (done), with one it is listed with the stack fix", () => {
    const inert = run({ container: { base: "fixed", gutter: "md" } });
    expect(at(inert.items, "layout.container.gutter").map((i) => i.kind)).toEqual(["done"]);
    const live = run({ container: { base: "fixed", direction: "row", gutter: "md" } });
    expect(at(live.items, "layout.container.gutter").map((i) => i.kind)).toEqual(["dropped"]);
    expect(at(live.items, "layout.container.gutter")[0]!.fix).toBe('put the gap on a stack inside the container (stacks.<name>: { gap: ref("layout.gutters.md") })');
    expect(at(live.items, "layout.container.gutter")[0]!.fix).not.toContain("part");
    // a variant inherits the container's direction
    const variant = run({ container: { base: "fixed", direction: "row", variants: { v: { base: "fluid", gutter: "sm" } } } });
    expect(at(variant.items, "layout.container.variants.v.gutter").map((i) => i.kind)).toEqual(["dropped"]);
  });

  it("an aspect ratio: a numeric string is the number, `auto` has no token and is listed with its fix", () => {
    const r = migrate({ layout: { aspectRatio: { base: "auto", variants: { square: "1", wide: "16/9", half: "0.5" } } } });
    expect((r.raw["layout"] as R).aspectRatio).toEqual({ square: 1, wide: "16/9", half: 0.5 });
    expect(at(r.items, "layout.aspectRatio.base")[0]).toMatchObject({ kind: "dropped" });
  });

  it("a token's breakpoint value is the exact window by default, min and max when written (Q1263)", () => {
    const r = migrate({ breakpoints: { xs: 0, sm: 576, md: 768 }, layout: { spacing: { base: 1, responsive: [{ breakpoint: "sm", base: 2 }, { breakpoint: "sm", query: "exact", base: 3 }, { breakpoint: "md", query: "min", base: 4 }, { breakpoint: "md", query: "max", base: 5 }] } } });
    expect(((r.raw["layout"] as R).spacing as R).when.map((e: R) => e.if.at)).toEqual([{ only: "sm" }, { only: "sm" }, "md", { max: "md" }]);
  });
});

describe("4. the unit options", () => {
  it("0.1's role resolution: the property, the built-in seed, the subsystem, default, the built-in fallback", () => {
    expect(roleUnit("layout.spacing", {})).toBe("px");
    expect(roleUnit("typography.fontSize", {})).toBe("rem");
    expect(roleUnit("typography.letterSpacing", { default: "rem", typography: "rem" })).toBe("em");
    expect(roleUnit("typography.letterSpacing", { "typography.letterSpacing": "px" })).toBe("px");
    expect(roleUnit("typography.fontSize", { default: "px" })).toBe("px");
    expect(roleUnit("layout.gutters", { default: "rem", layout: "px" })).toBe("px");
    expect(roleUnit("layout.gutters", { default: "rem", "layout.gutters": "rem", layout: "px" })).toBe("rem");
  });

  const theme = { layout: { spacing: { base: 4 }, gutters: { base: 8 }, sizes: { base: 100 } }, typography: { fontSize: { base: 16 }, letterSpacing: { base: 0 } }, borders: { width: { base: 1 } } };
  it("a role that names a slot the theme has is the slot's `unit` where the unit is not 0.2's default; every other role is one line or one item", () => {
    const u = unitSlots({ default: "rem", "layout.gutters": "px", "layout.sizes": "em", animation: "rem" }, theme);
    expect(u.slots).toEqual({ "layout.spacing": "rem", "borders.width": "rem" });
    // fontSize stays rem (0.1's fallback and 0.2's default), letterSpacing em (0.1's seed beat default)
    expect(u.dropped.map((x) => x.path)).toEqual(["units.layout.sizes", "units.animation"]);
    expect(u.dropped[0]!.what).toContain("layout.sizes in em");
    expect(u.done.filter((l) => l.startsWith("units.default"))).toHaveLength(1);
    expect(u.done.filter((l) => l.startsWith("units.layout.gutters"))).toEqual(["units.layout.gutters: px: layout.gutters already print it in 0.2"]);
  });

  it("a subsystem or default role that reaches shadows (no slot unit) is listed with what 0.1 printed, never filed as nothing to write", () => {
    const withShadow = { ...theme, effects: { shadow: { base: { offsetX: 0 } } } };
    for (const roles of [{ effects: "rem" }, { default: "rem" }, { "effects.shadow": "rem" }]) {
      const u = unitSlots(roles, withShadow);
      expect(u.dropped.map((x) => x.what).filter((w) => w.includes("effects.shadow in rem")), JSON.stringify(roles)).toHaveLength(1);
      expect(u.done.some((l) => l.includes("nothing to write") && l.includes("effects")), JSON.stringify(roles)).toBe(false);
    }
    expect(unitSlots({ effects: "rem" }, theme).done).toEqual(["units.effects: rem reaches no token of this theme, so nothing is written"]);
  });

  it("the units are written on the slots of the migrated theme, and a slot that is not an object is listed", () => {
    const items: ReportItem[] = [];
    const out = withConfigKeys({ format: 2, layout: { spacing: { base: 4 }, gutters: 8 } }, { units: { "layout.spacing": "rem", "layout.gutters": "rem" } }, items, "t.config.ts");
    expect(out["layout"]).toEqual({ spacing: { base: 4, unit: "rem" }, gutters: 8 });
    expect(items.map((i) => [i.kind, i.path])).toEqual([["unmigrated", "layout.gutters.unit"]]);
  });
});
