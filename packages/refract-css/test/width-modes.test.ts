// The value of every token on the page, for each combination of the modes (a mode with no attribute on the page is its own case) and each width, against the same theme written at that width: `atWidth` takes the raw theme and
// writes each token's `at` and `when` value in place of its base, so the wanted sheet holds no width and comes from none of the code that prints them.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import type { Core, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { agree, written } from "./brand-oracle.ts";
import type { R } from "./brand-oracle.ts";
import { parseSheets, resolve, widthsOf } from "./cascade.ts";
import type { El, Sheet } from "./cascade.ts";
import { loadModule } from "./load-module.ts";
import { BRANDS, FIXTURES } from "./retheme-fixtures.ts";

const isObj = (v: unknown): v is R => v !== null && typeof v === "object" && !Array.isArray(v);
const FORMS = ["ref", "var", "external", "join", "literal", "local", "step"];
const VALUE = [...FORMS, "offsetX", "stops", "property"];
type Bps = Record<string, number>;
const bound = (b: unknown, bps: Bps): number => bps[String(b)] ?? Number.parseFloat(String(b));
/** The px range of an `at` condition: a name is from there up. */
const rangeOf = (at: unknown, bps: Bps): [number, number] => (isObj(at) ? [at["min"] === undefined ? 0 : bound(at["min"], bps), at["max"] === undefined ? Infinity : bound(at["max"], bps)] : [bound(at, bps), Infinity]);
/** One token form (or a mode entry of one) at a width; `base` is the token's own base as written, which a mode entry with only a generator keeps. */
function formAt(form: R, px: number, bps: Bps, base: unknown, dark: readonly string[], theme: string | undefined): R {
  const { at, when, modes, ...out } = form;
  const own = base === undefined ? (out["base"] ?? ["ladder", "harmony"].map((k) => out[k]).find((v) => typeof v === "string" || Array.isArray(v))) : base;
  const list = [...Object.entries((at ?? {}) as R).map(([k, v]) => ({ r: rangeOf(k, bps), v })), ...((when ?? []) as R[]).map((w) => ({ r: rangeOf(w["if"]["at"], bps), v: w["value"] }))].filter((x) => x.r[0] <= px && px < x.r[1]);
  const won = list.sort((a, b) => b.r[0] - a.r[0] || a.r[1] - b.r[1])[0];
  const tables = Object.fromEntries(Object.entries((modes ?? {}) as R).map(([m, t]) => [m, Object.fromEntries(Object.entries(t as R).flatMap(([v, e]) => {
    if (!isObj(e) || VALUE.some((k) => k in e)) return [[v, e]];
    const made = formAt(e, px, bps, own, dark, theme);
    return Object.keys(made).length === 0 ? [] : [[v, made]];
  }))]).filter(([, t]) => Object.keys(t as R).length > 0));
  if (won !== undefined) {
    const was = out["base"];
    // the dark half of a pair is a value of the mode, which beats the width of the token's own
    if (theme !== undefined && Array.isArray(was) && was.length === 2 && !Array.isArray(won.v)) tables[theme] = { ...Object.fromEntries(dark.map((d) => [d, was[1]])), ...tables[theme] };
    for (const k of ["ladder", "harmony"]) if (typeof out[k] === "string" || Array.isArray(out[k])) out[k] = true;
    out["base"] = won.v;
  } else if (base !== undefined && out["base"] === undefined && Object.keys(out).length > 0) out["base"] = base;
  return { ...out, ...(Object.keys(tables).length > 0 && { modes: tables }) };
}
/** A raw theme at one width: its tokens' values there, no `at` and no `when` left on a token. */
function atWidth(raw: R, px: number): R {
  const bps = Object.fromEntries(Object.entries((raw["breakpoints"] ?? {}) as R).map(([k, v]) => [k, Number.parseFloat(String(v)) * (/r?em$/.test(String(v)) ? 16 : 1)]));
  const scheme = Object.entries((raw["modes"] ?? {}) as R).find(([, m]) => isObj(m) && m["scheme"] !== undefined);
  const theme = scheme?.[0] ?? (Array.isArray(raw["modes"]?.["theme"]) ? "theme" : undefined);
  const dark = scheme === undefined ? ["dark"] : Object.entries(scheme[1]["scheme"] as R).filter(([, s]) => s === "dark").map(([v]) => v);
  const go = (v: unknown, key: string): unknown => {
    if (!isObj(v) || VALUE.some((k) => k in v) || ["scale", "ladder", "harmony", "fluid"].includes(key)) return v;
    const f = "at" in v || "when" in v || "modes" in v ? formAt(v, px, bps, undefined, dark, theme) : v;
    return Object.fromEntries(Object.entries(f).map(([k, x]) => [k, k === "modes" || k === "base" ? x : go(x, k)]));
  };
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, ["colors", "typography", "layout", "effects", "animation", "borders"].includes(k) ? go(v, k) : v]));
}

/** The anchor of a ladder is where the palette is defined, whatever its seed is at a width: each ladder of a theme written at a width is given the label its seed has without one (`anchorOf`). */
function anchored(raw: R, anchorOf: (path: string) => number | undefined): R {
  const go = (v: unknown, path: string): unknown => {
    if (!isObj(v) || VALUE.some((k) => k in v)) return v;
    const out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "modes" ? x : go(x, `${path}.${k}`)]));
    const l = v["ladder"];
    if (l === undefined || (isObj(l) && (l["curve"] === "linear" || l["anchor"] !== undefined))) return out;
    const anchor = anchorOf(path);
    return { ...out, ...((typeof l === "string" || Array.isArray(l)) && { base: l }), ladder: { ...(isObj(l) && l), ...(anchor !== undefined && { anchor }) } };
  };
  return { ...raw, ...(raw["colors"] !== undefined && { colors: go(raw["colors"], "colors") }) };
}

interface Built { sheet: Sheet; files: Record<string, string>; model: ThemeModel; core: Core; entries: ReadonlyMap<string, ValueEntry> }
async function made(theme: R, islands: R[] = []): Promise<Built> {
  let read: { model: ThemeModel; core: Core } | undefined;
  const spy = { ...css, print: (model: ThemeModel, core: Core, ctx: never) => (model.scope === undefined && (read = { model, core }), css.print(model, core, ctx)) };
  const themes = islands.length === 0 ? {} : { themes: [{ name: "main", theme }, ...islands] };
  const r = await build(theme as never, { prefix: "df", adapters: ["css"], ...themes } as never, { adapters: { css: spy }, ...(islands.length > 0 && { theme: "main" }) } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  const files = r.outputs["css"] as Record<string, string>;
  return { files, ...read!, entries: new Map(read!.core.values(read!.model).map((e) => [e.path, e] as const)), sheet: parseSheets(files["theme.css"]!, ...Object.entries(files).filter(([f]) => f.startsWith("scopes/")).map(([, t]) => t)) };
}

interface Combo { attrs: Record<string, string>; media: string[]; values: Record<string, string | boolean>; name: string }
/** Every combination of the modes, with no attribute as a case of each mode, and a bound mode with no attribute also under its condition. */
function combosOf(modes: R): Combo[] {
  let out: Combo[] = [{ attrs: {}, media: [], values: {}, name: "" }];
  for (const [m, info] of Object.entries(modes)) {
    if (info.attribute === undefined) continue;
    const options = [
      { name: `${m} absent`, attrs: {}, media: [] as string[], value: info.default as string | boolean },
      ...info.values.map((v: string | boolean) => ({ name: `${m} ${v}`, attrs: { [info.attribute]: String(v) }, media: [], value: v })),
      ...Object.entries((info.bind ?? {}) as R).map(([v, q]) => ({ name: `${m} absent, ${q}`, attrs: {}, media: [q as string], value: v })),
    ];
    out = out.flatMap((c) => options.map((o) => ({ name: [c.name, o.name].filter(Boolean).join(", "), attrs: { ...c.attrs, ...o.attrs }, media: [...c.media, ...o.media], values: { ...c.values, [m]: o.value } })));
  }
  return out;
}
const some = <T,>(list: T[], n: number): T[] => list.filter((_, i) => i % Math.ceil(list.length / n) === 0);
/** Where the elements stand: the attributes on the root, on a section, split over two (either way round), and inside a section with other values. */
function chainsOf(attrs: Record<string, string>, other: Record<string, string>): El[][] {
  const e = Object.entries(attrs);
  const [a, b] = [Object.fromEntries(e.slice(0, 1)), Object.fromEntries(e.slice(1))];
  const over = Object.fromEntries(Object.entries(other).filter(([k]) => k in attrs)); // a section with an attribute the element lacks is another combination
  return [[attrs], [{}, attrs], [a, b], [b, a], [over, attrs]].map((c) => c.map((x) => ({ attrs: x })));
}
const textOf = (core: Core, v: R | undefined): string | undefined => (v?.["kind"] === "color" ? core.spell(v["value"], "oklch") : v?.["kind"] === "length" ? `${+Number(v["value"]).toFixed(4)}${v["unit"]}` : v?.["kind"] === "number" ? String(v["value"]) : undefined);

interface Found { seen: number; page: string[]; model: string[]; when: string[]; tokens: Set<string> }
/** The value `core.values()` says for a combination at a width, read by its own rule: of the entries that hold, the one with the most modes, then the last; a mode's value without a width beats an entry that names fewer modes. Undefined where no width entry holds. */
function saidAt(b: Built, path: string, values: Record<string, unknown>, width: number): R | undefined {
  const e = b.entries.get(path)!;
  const keys = (c: object = {}): number => (Object.entries(c).every(([m, v]) => values[m] === v) ? Object.keys(c).length : -1);
  const cell = Math.max(0, ...b.model.tokens.find((t) => t.path === path)!.overrides.map((o) => (o.condition.at === undefined ? keys(o.condition.mode) : 0)));
  const best = e.when.filter((w) => w.condition.kind === "at" && (w.condition.min ?? 0) <= width && width < (w.condition.max ?? Infinity) && keys(w.combo) >= cell).reduce<R | undefined>((a, w) => (a === undefined || keys(w.combo) >= keys(a["combo"]) ? w : a), undefined);
  return best?.["value"] as R | undefined;
}
/** Where the page and the model (`core.valueAt`) differ from the theme written at the width. `brands`: a brand's name and the raw theme it stands for (the theme's own under `default`). */
async function compare(theme: R, brands: Record<string, R> = {}, islands: R[] = []): Promise<Found> {
  const page = await made(Object.keys(brands).length > 0 && islands.length === 0 ? { ...theme, brands } : theme, islands);
  const data = (await loadModule(page.files))["data"] as R;
  const out: Found = { seen: 0, page: [], model: [], when: [], tokens: new Set() };
  const sides: [string | undefined, R][] = [[undefined, theme], ...Object.entries(brands).map(([n, b]): [string, R] => [n, written(theme, b) as R])];
  const all = combosOf(data["modes"]);
  const other = all[all.length - 1]!.attrs;
  const widths = widthsOf(page.sheet);
  const plain = await made(theme);
  for (const [brand, raw] of sides) {
    const own = brand === undefined ? plain : await made(raw);
    // the label whose step is the seed itself; a brand that writes the seed keeps the theme's
    const anchorOf = (path: string): number | undefined => {
      const from = brand !== undefined && path.split(".").reduce<R | undefined>((o, k) => o?.[k], brands[brand]!) !== undefined ? plain : own;
      const text = (p: string): string | undefined => textOf(from.core, from.core.valueAt(from.model, p, {}) as R | undefined);
      return from.model.tokens.filter((t) => t.path.startsWith(`${path}.`)).map((t) => Number(t.path.slice(path.length + 1))).find((l) => Number.isFinite(l) && text(`${path}.${l}`) === text(path));
    };
    for (const width of widths) {
      const want = await made(anchored(atWidth(raw, width), anchorOf));
      for (const c of some(all, 40))
        for (const [i, chain] of chainsOf(c.attrs, other).entries()) {
          const within = brand === undefined ? [chain] : [chain.map((el, n) => (n === 0 ? { attrs: { ...el.attrs, "data-df-brand": brand } } : el)), [{ attrs: {} }, { attrs: { "data-df-brand": brand } }, ...chain], ...(i === 0 ? [[...chain, { attrs: { "data-df-brand": brand } }]] : [])];
          for (const [k, tree] of within.entries()) {
            const have = resolve(page.sheet, tree, { media: c.media, width });
            const wants = resolve(want.sheet, chain, { media: c.media });
            for (const [p, t] of Object.entries(data["tokens"] as R)) {
              out.seen++;
              const [a, b] = [have.get(t.variable), wants.get(t.variable)];
              if (!agree(a, b)) { out.page.push(`${p} (${brand ?? "the theme"}, ${c.name}, ${width}px, tree ${i}.${k}): ${a}, wanted ${b}`); out.tokens.add(p); }
              if (i > 0 || k > 0 || islands.length > 0) continue;
              const modes = { ...c.values, ...(Object.keys(brands).length > 0 && { brand: brand ?? "default" }) };
              const [x, y] = [textOf(page.core, page.core.valueAt(page.model, p, modes, { width }) as R | undefined), textOf(want.core, want.core.valueAt(want.model, p, c.values) as R | undefined)];
              if (!agree(x, y)) out.model.push(`${p} (${brand ?? "the theme"}, ${c.name}, ${width}px): ${x}, wanted ${y}`);
              const z = textOf(page.core, saidAt(page, p, modes, width));
              if (z !== undefined && !agree(z, y)) out.when.push(`${p} (${brand ?? "the theme"}, ${c.name}, ${width}px): ${z}, wanted ${y}`);
            }
          }
        }
    }
  }
  return out;
}

const ref = (path: string, ...modifiers: R[]): R => ({ ref: path, ...(modifiers.length && { modifiers }) });
const shadow = (color: R): R => ({ offsetX: 0, offsetY: 1, blur: 2, color });
const D = { density: { values: ["roomy", "compact"] } };
const T = { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } };
const BP = { md: 768, lg: 1024 };
/** One form of token made from a seed that has values per width and per mode. */
const FORMS_OF: Record<string, R> = {
  "scale steps": { modes: D, breakpoints: BP, typography: { fontSize: { base: 16, scale: "major-third", at: { md: 20 }, modes: { density: { compact: 12 } } } }, layout: { spacing: { base: 10, scale: { sm: 0.5, lg: 2 }, at: { md: 12, lg: 14 }, modes: { density: { compact: { base: 8, at: { lg: 9 } } } } } } },
  "colour functions": { modes: T, breakpoints: BP, colors: { paper: "#ffffff", night: "#111111", ink: { base: "#cc0000", at: { md: "#00aa00", lg: "#ffff99" }, modes: { theme: { dark: "#ddddff" } } }, soft: ref("colors.ink", { alpha: 0.5 }), turn: ref("colors.ink", { shift: 10 }), on: ref("colors.ink", { contrast: [ref("colors.paper"), ref("colors.night")] }), twice: ref("colors.soft", { alpha: 0.5 }) } },
  "ladder steps": { modes: T, breakpoints: BP, colors: { ink: { base: "oklch(50% 0.15 250)", ladder: true, at: { md: "oklch(60% 0.1 20)" }, modes: { theme: { dark: { base: "oklch(70% 0.1 150)", at: { lg: "oklch(80% 0.1 90)" } } } } }, over: { base: ref("colors.ink"), ladder: true } } },
  "a colour in a shadow": { modes: T, breakpoints: BP, colors: { ink: { base: "#cc0000", at: { md: "#00aa00" }, modes: { theme: { dark: "#ddddff" } } } }, effects: { shadow: { one: shadow(ref("colors.ink", { alpha: 0.3 })), two: [shadow(ref("colors.ink")), shadow(ref("colors.ink", { alpha: 0.6 }))] } } },
  "a width inside a mode only": { modes: D, breakpoints: BP, layout: { sizes: { a: { base: 10, modes: { density: { compact: { base: 8, at: { lg: 9 } } } } }, b: ref("layout.sizes.a", { multiply: 2 }) }, spacing: { base: 10, scale: { ratio: 1.25 }, modes: { density: { compact: { base: 8, at: { lg: 9 } } } } } } },
  "a width whose value reads a token with modes": { modes: { ...T, ...D }, breakpoints: BP, layout: { sizes: { a: { base: 10, modes: { density: { compact: 8 } } }, b: { base: 30, at: { md: ref("layout.sizes.a") } }, c: ref("layout.sizes.b"), d: { base: 40, modes: { theme: { dark: 44 } }, at: { md: ref("layout.sizes.a") } }, e: { base: 50, at: { md: ref("layout.sizes.d") } } } }, colors: { ink: ["#112233", "#ddeeff"], line: { base: "#888888", at: { lg: ref("colors.ink") } }, veil: ref("colors.line", { alpha: 0.5 }) } },
  "a mode entry with a width and no value of its own, a value for the mode's default, widths that cross": {
    modes: { ...D, ...T },
    breakpoints: BP,
    layout: {
      sizes: {
        a: { base: 10, at: { md: 12, lg: 14 }, modes: { density: { compact: { at: { md: 9 } } } } },
        b: { base: 10, at: { md: 12 }, modes: { density: { roomy: 11, compact: 8 } } },
        c: { base: 10, when: [{ if: { at: { max: "lg" } }, value: 12 }], modes: { density: { compact: { when: [{ if: { at: "md" }, value: 9 }] } } } },
        d: { base: 10, at: { md: 12 }, modes: { density: { compact: { when: [{ if: { at: { min: "md", max: "lg" } }, value: 9 }] }, roomy: 11 }, theme: { dark: { base: 20, modes: { density: { compact: 21, roomy: 22 } } } } } },
        e: { base: 5, modes: { density: { compact: 4 } } },
        f: { base: ref("layout.sizes.d"), at: { md: ref("layout.sizes.e") } },
        a2: ref("layout.sizes.a", { multiply: 2 }), b2: ref("layout.sizes.b", { multiply: 2 }), c2: ref("layout.sizes.c", { multiply: 2 }),
      },
      spacing: { base: ref("layout.sizes.a"), scale: { sm: 0.5 } },
      gutters: { base: ref("layout.sizes.b"), scale: { sm: 0.5 } },
    },
    animation: { duration: { base: 200, at: { md: 300 }, scale: { fast: 0.5 }, modes: { density: { compact: 100 } } } },
  },
  "no mode: widths that cross in what one shadow reads": { breakpoints: { sm: 500, ...BP }, colors: { tint: { base: "#336699", at: { sm: "#663399", lg: "#993366" } }, wr: { base: "#445566", when: [{ if: { at: { max: "md" } }, value: "#665544" }] } }, effects: { shadow: { one: [shadow(ref("colors.tint", { alpha: 0.4 })), shadow(ref("colors.wr", { alpha: 0.4 }))] } } },
  "a value the build can't know, and a live one": { modes: { density: { values: ["roomy", "compact"], flip: false } }, breakpoints: BP, layout: { sizes: { v: { base: { var: "--host", fallback: 5 }, at: { md: 20 }, modes: { density: { compact: { base: 8, at: { lg: { var: "--other", fallback: 9 } } } } } }, w: ref("layout.sizes.v", { multiply: 2 }), x: { base: 3, at: { md: ref("layout.sizes.v") } } }, spacing: { base: 10, live: true, scale: { ratio: 1.25 }, at: { md: 12 }, modes: { density: { compact: { base: 8, scale: { ratio: 1.1 }, at: { lg: 9 } } } } } } },
  "two modes": { modes: { ...D, tone: ["calm", "loud", "quiet"] }, breakpoints: BP, layout: { spacing: { base: 10, scale: { ratio: 1.25 }, at: { md: 12 }, modes: { density: { compact: { base: 8, modes: { tone: { loud: 7 } } } }, tone: { loud: 15 } } }, gutters: { base: ref("layout.spacing"), scale: { ratio: 1.5 } } } },
};
const BRANDS_OF: Record<string, Record<string, R>> = {
  "scale steps": { acme: { typography: { fontSize: { base: 18 } } }, zed: { layout: { spacing: { base: 11, at: { lg: 17 } } } } },
  "colour functions": { acme: { colors: { ink: "#0000cc" } }, zed: { colors: { night: "#222200" } } },
  "ladder steps": { acme: { colors: { ink: { base: "oklch(40% 0.15 100)" } } } },
  "a colour in a shadow": { acme: { colors: { ink: "#0000cc" } } },
  "a width inside a mode only": { acme: { layout: { sizes: { a: 20 }, spacing: 20 } } },
  "a width whose value reads a token with modes": { acme: { layout: { sizes: { a: 20 } } }, zed: { colors: { line: "#ff0000" } } },
  "a mode entry with a width and no value of its own, a value for the mode's default, widths that cross": { acme: { layout: { sizes: { a: 30, e: 7 } } } },
  "a value the build can't know, and a live one": { acme: { layout: { sizes: { v: 30 }, spacing: { base: 20 } } } },
  "two modes": { acme: { layout: { spacing: { base: 20 } } } },
};
const WIDE = Object.fromEntries(Object.entries(FIXTURES).filter(([n]) => n.startsWith("widths")));
const load = async (url: string): Promise<R> => (await import(/* @vite-ignore */ url)) as R;

describe("every token has the value of its width, in every mode and with no attribute at all", () => {
  it.each(Object.keys({ ...FORMS_OF, ...WIDE }))("%s", { timeout: 120_000 }, async (name) => {
    const f = await compare({ format: 2, ...({ ...FORMS_OF, ...WIDE })[name] });
    expect(f.seen).toBeGreaterThan(0);
    expect([f.page.length, f.page.slice(0, 4), f.model.slice(0, 4), f.when.slice(0, 4)]).toEqual([0, [], [], []]);
  });
  it("a ladder whose width entry refers to a token with widths of its own: the page has the model's value at each of them", async () => {
    const b = await made({ format: 2, breakpoints: BP, colors: { plain: "oklch(70% 0.1 100)", grade: { base: "oklch(50% 0.15 250)", at: { md: "oklch(92% 0.01 20)", lg: "oklch(20% 0.2 140)" } }, over: { base: ref("colors.plain"), ladder: true, at: { md: ref("colors.grade") } } } });
    for (const width of [767, 768, 1023, 1024])
      for (const label of [100, 400, 700, 950]) {
        const page = resolve(b.sheet, [{ attrs: {} }], { media: [], width }).get(`--df-color-over-${label}`);
        expect(agree(page, textOf(b.core, b.core.valueAt(b.model, `colors.over.${label}`, {}, { width }) as R | undefined)), `${label} at ${width}: ${page}`).toBe(true);
      }
  });
  it.each(["the worked example", "the starter theme"])("%s", { timeout: 120_000 }, async (name) => {
    const theme = name === "the starter theme" ? (await load(new URL("../../refract-starter/src/index.ts", import.meta.url).href))["starter"] : (await load(pathToFileURL(golden("theme", "theme.ts")).href))["default"];
    const f = await compare(theme as R);
    expect([f.page.slice(0, 4), f.model.slice(0, 4), f.when.slice(0, 4)]).toEqual([[], [], []]);
  });
});
describe("in a theme with brands: at the default brand, in a brand, in a section of one", () => {
  const all = { ...FORMS_OF, ...WIDE };
  const brands: Record<string, Record<string, R>> = { ...BRANDS_OF, ...Object.fromEntries(Object.keys(WIDE).filter((n) => BRANDS[n] ?? Object.keys(BRANDS).some((b) => b !== "widths" && n.startsWith(b))).map((n) => [n, BRANDS[n] ?? BRANDS[Object.keys(BRANDS).find((b) => b !== "widths" && n.startsWith(b))!]!])) };
  // a pair in a brand replaces the dark entry's value: written out, as `written` keeps the entry
  brands["widths: colours"] = { ...brands["widths: colours"]!, acme: { colors: { tint: "#22aa55", pair: { base: "#331111", modes: { theme: { dark: { base: "#ffeeee" } } } } } } };
  it.each(Object.keys(brands))("%s", { timeout: 240_000 }, async (name) => {
    const f = await compare({ format: 2, ...all[name] }, brands[name]);
    expect([f.page.length, f.page.slice(0, 4), f.model.slice(0, 4), f.when.slice(0, 4)]).toEqual([0, [], [], []]);
  });
  it.each(Object.keys(BRANDS_OF))("as islands: %s", { timeout: 240_000 }, async (name) => {
    const theme: R = { format: 2, ...FORMS_OF[name] };
    const f = await compare(theme, BRANDS_OF[name], Object.entries(BRANDS_OF[name]!).map(([n, b]) => ({ name: n, theme: { format: 2, extends: theme, ...b }, route: "island" })));
    expect([f.page.length, f.page.slice(0, 4)]).toEqual([0, []]);
  });
});
