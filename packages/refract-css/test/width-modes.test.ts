// The value of every token on the page, for each combination of the modes (a mode with no attribute on the page is its own case) and each width, against the same theme written at that width: `atWidth` takes the raw theme and
// writes each token's `at` and `when` value in place of its base, so the wanted sheet holds no width and comes from none of the code that prints them.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import type { Core, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { BRANDS_OF, FORMS_OF } from "@theme-registry/theme-fixtures/width-modes";
import { css } from "../src/index.ts";
import { agree, written } from "./brand-oracle.ts";
import type { R } from "./brand-oracle.ts";
import { parseSheets, resolve } from "./cascade.ts";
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
    // a seed with a value of its own for the width has plain steps there (ADR 0002 d9)
    delete out["fluid"];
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

/** The anchor of a ladder is where the palette is defined, whatever its seed is at a width: each ladder of a theme written at a width is given the label its seed has without one (`anchorOf`). The table's row for a near-grey seed is read there too and a flat theme can't say it: the seeds here have a chroma above 0.05. */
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
  // the layers that declare tokens: the resolver does not know every selector a component uses
  const sheet = parseSheets(files["theme.css"]!, ...Object.entries(files).filter(([f]) => f.startsWith("scopes/")).map(([, t]) => t));
  return { files, ...read!, entries: new Map(read!.core.values(read!.model).map((e) => [e.path, e] as const)), sheet: { ...sheet, rules: sheet.rules.filter((r) => /^refract\.(tokens|scopes)/.test(r.layer ?? "")) } };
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
const kebab = (s: string): string => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** The parts that fix a mode, for every value of every mode: one with the value as its own `sets`, one with the default as its own and each value by its axis, one inside a part of the axis (`within`). */
function partsFor(modes: R): R {
  const out: R = {};
  for (const [m, info] of Object.entries(modes)) {
    if (info.attribute === undefined || m === "brand") continue;
    const values = info.values.filter((v: unknown) => v !== false); // a part can fix an on/off mode to on only
    for (const v of values) out[`own-${m}-${v}`] = { sets: { [m]: v } };
    const each = (cond: (v: string) => R): R[] => values.map((v: unknown) => ({ if: cond(`v${v}`), sets: { [m]: v } }));
    out[`by-${m}`] = { axes: { pick: values.map((v: unknown) => `v${v}`) }, parts: { root: { ...(info.default !== false && { sets: { [m]: info.default } }), when: each((pick) => ({ axis: { pick } })) }, inner: { when: each((pick) => ({ within: { part: "root", axis: { pick } } })) } } };
  }
  return out;
}
/** The trees in which parts fix the modes a combination has attributes for, each worth the combination's own attributes. */
function partTrees(modes: R, attrs: Record<string, string>, other: Record<string, string>): El[][] {
  const fixed = Object.entries(modes).flatMap(([m, info]) => (m !== "brand" && attrs[info.attribute] !== undefined ? [{ m, attribute: info.attribute as string, v: attrs[info.attribute]! }] : []));
  if (fixed.length === 0 || fixed.some((f) => f.v === "false")) return [];
  const own = (list: typeof fixed): string[] => list.map((f) => `df-own-${kebab(f.m)}-${f.v}`);
  const over = Object.fromEntries(Object.entries(other).filter(([k]) => k in attrs));
  const picks = Object.assign({}, ...fixed.map((f) => ({ [`data-df-by-${kebab(f.m)}-pick`]: `v${f.v}` }))) as Record<string, string>;
  const by = { attrs: picks, classes: fixed.map((f) => `df-by-${kebab(f.m)}`) };
  return [
    [{ attrs: {} }, { attrs: {}, classes: own(fixed) }],
    [{ attrs: over }, { attrs: {}, classes: own(fixed) }, { attrs: {} }],
    // the attribute on the same element beats the part's value
    [{ attrs: {} }, { attrs, classes: fixed.map((f) => `df-own-${kebab(f.m)}-${over[f.attribute]}`) }],
    [{ attrs: over }, by],
    [{ attrs: {} }, { ...by, classes: [...by.classes, ...fixed.map((f) => `df-own-${kebab(f.m)}-${over[f.attribute]}`)] }],
    ...(fixed.length === 1 ? [[{ attrs: {} }, by, { attrs: over }, { attrs: {}, classes: [`df-by-${kebab(fixed[0]!.m)}-inner`] }]] : [
      // one mode by a part, the rest by attributes: on one element, above it, below it
      [{ attrs: {} }, { attrs: Object.fromEntries(fixed.slice(1).map((f) => [f.attribute, f.v])), classes: own(fixed.slice(0, 1)) }],
      [{ attrs: Object.fromEntries(fixed.slice(1).map((f) => [f.attribute, f.v])) }, { attrs: {}, classes: own(fixed.slice(0, 1)) }],
      [{ attrs: {}, classes: own(fixed.slice(0, 1)) }, { attrs: Object.fromEntries(fixed.slice(1).map((f) => [f.attribute, f.v])) }],
    ]),
  ];
}
const textOf = (core: Core, v: R | undefined): string | undefined => (v?.["kind"] === "color" ? core.spell(v["value"], "oklch") : v?.["kind"] === "length" ? `${+Number(v["value"]).toFixed(4)}${v["unit"]}` : v?.["kind"] === "number" ? String(v["value"]) : undefined);

interface Found { seen: number; unseen: Set<string>; page: string[]; model: string[]; when: string[]; tokens: Set<string> }
/** The value `core.values()` says for a combination at a width, read by its own rule: of the entries that hold, the one with the most modes, then the last; a mode's value without a width beats an entry that names fewer modes. Undefined where no width entry holds. */
function saidAt(b: Built, path: string, values: Record<string, unknown>, width: number): R | undefined {
  const e = b.entries.get(path)!;
  const keys = (c: object = {}): number => (Object.entries(c).every(([m, v]) => values[m] === v) ? Object.keys(c).length : -1);
  const cell = Math.max(0, ...b.model.tokens.find((t) => t.path === path)!.overrides.map((o) => (o.condition.at === undefined ? keys(o.condition.mode) : 0)));
  const best = e.when.filter((w) => w.condition.kind === "at" && (w.condition.min ?? 0) <= width && width < (w.condition.max ?? Infinity) && keys(w.combo) >= cell).reduce<R | undefined>((a, w) => (a === undefined || keys(w.combo) >= keys(a["combo"]) ? w : a), undefined);
  return best?.["value"] as R | undefined;
}
/** The px of a printed length: its units at a font size of 16px, `calc()`, `round()`, `pow()`, `min()`, `max()` and `clamp()` worked out; undefined for one with another unit. */
function pxOf(text: string | undefined): number | undefined {
  if (text === undefined || /%|[\d.](?!(?:px|r?em)\b)[a-z]/.test(text)) return undefined;
  const js = text.replace(/([\d.]+)(px|r?em)\b/g, (_, n: string, u: string) => String(+n * (u === "px" ? 1 : 16))).replace(/\bcalc\(/g, "(");
  const out = new Function("round", "pow", "min", "max", "clamp", `return ${js}`)((a: number, b: number) => Math.round(+(a / b).toFixed(6)) * b, Math.pow, Math.min, Math.max, (a: number, b: number, c: number) => Math.max(a, Math.min(b, c))) as number;
  return +out.toFixed(3);
}
/**
 * The themes a flat one can't be written for: at a width the base of a scale is a text (`2em`, `50%`, `clamp()`), which `scale` takes in an `at` and not in a `base`, or rounds in another unit. The page is compared with `core.valueAt` instead, in px. What that can't see: a value the
 * model has wrong itself, the unit a value prints in, and the tokens listed here, which have no value in the model at some width (a step over such a text: the browser works it out).
 */
const BY_MODEL: Record<string, string[]> = {
  "widths: texts under a scale": ["layout.spacing.sm", "layout.spacing.lg", "layout.sizes.half", "layout.sizes", "typography.fontSize.xs", "typography.fontSize.sm", "typography.fontSize.md", "typography.fontSize.lg", "typography.fontSize.xl", "typography.fontSize.2xl"],
  "widths: a scale over a reference": ["layout.gutters.sm", "layout.gutters.lg"],
  "widths: a scale over a product or a sum": ["typography.fontSize.xs", "typography.fontSize.sm", "typography.fontSize.md", "typography.fontSize.lg", "typography.fontSize.xl", "typography.fontSize.2xl"],
};
/** Where the page and the model (`core.valueAt`) differ from the theme written at the width. `brands`: a brand's name and the raw theme it stands for (the theme's own under `default`). */
async function compare(theme: R, brands: Record<string, R> = {}, islands: R[] = [], o: { selectors?: boolean; byModel?: boolean } = {}): Promise<Found> {
  const plain = await made(theme);
  const modes = (await loadModule(plain.files))["data"]["modes"] as R;
  const withParts: R = { ...theme, components: { ...theme["components"], ...partsFor(modes) } };
  const page =
    islands.length > 0 ? await made(theme, islands)
    : o.selectors === true ? await made(withParts, Object.entries(brands).map(([n, b]) => ({ name: n, theme: { format: 2, extends: withParts, ...b }, route: "mode", selector: `.is-${n}` })))
    : await made(Object.keys(brands).length > 0 ? { ...withParts, brands } : withParts);
  const data = (await loadModule(page.files))["data"] as R;
  const out: Found = { seen: 0, unseen: new Set(), page: [], model: [], when: [], tokens: new Set() };
  const sides: [string | undefined, R][] = [[undefined, theme], ...Object.entries(brands).map(([n, b]): [string, R] => [n, written(theme, b) as R])];
  /** An element in a brand: by its attribute, or by the selector the config gives it. */
  const marked = (brand: string, el: El = { attrs: {} }): El => (o.selectors === true ? { ...el, classes: [...(el.classes ?? []), `is-${brand}`] } : { ...el, attrs: { ...el.attrs, "data-df-brand": brand } });
  const all = combosOf(data["modes"]);
  const other = all[all.length - 1]!.attrs;
  // the theme's own breakpoints: a width the sheet says nothing about is one it may have left out
  const widths = [0, ...page.model.context.breakpoints.flatMap((b) => [b.px - 1, b.px, b.px + 1])];
  for (const [brand, raw] of sides) {
    const own = brand === undefined ? plain : await made(raw);
    // the label whose step is the seed itself; a brand that writes the seed keeps the theme's
    const anchorOf = (path: string): number | undefined => {
      const from = brand !== undefined && path.split(".").reduce<R | undefined>((o, k) => o?.[k], brands[brand]!) !== undefined ? plain : own;
      const text = (p: string): string | undefined => textOf(from.core, from.core.valueAt(from.model, p, {}) as R | undefined);
      return from.model.tokens.filter((t) => t.path.startsWith(`${path}.`)).map((t) => Number(t.path.slice(path.length + 1))).find((l) => Number.isFinite(l) && text(`${path}.${l}`) === text(path));
    };
    for (const width of widths) {
      const want = o.byModel === true ? undefined : await made(anchored(atWidth(raw, width), anchorOf));
      for (const c of some(all, 40)) {
        const wants = want === undefined ? undefined : resolve(want.sheet, [{ attrs: c.attrs }], { media: c.media });
        for (const [i, chain] of [...chainsOf(c.attrs, other), ...(islands.length > 0 ? [] : partTrees(data["modes"], c.attrs, other))].entries()) {
          const within = brand === undefined ? [chain] : [chain.map((el, n) => (n === 0 ? marked(brand, el) : el)), [{ attrs: {} }, marked(brand), ...chain], ...(i === 0 ? [[...chain, marked(brand)]] : [])];
          for (const [k, tree] of within.entries()) {
            const have = resolve(page.sheet, tree, { media: c.media, width });
            for (const [p, t] of Object.entries(data["tokens"] as R)) {
              out.seen++;
              const modes = { ...c.values, ...(page.model.context.modes["brand"] !== undefined && { brand: brand ?? "default" }) };
              const said = page.core.valueAt(page.model, p, modes, { width }) as R | undefined;
              if (wants === undefined) {
                const [h, m] = [pxOf(have.get(t.variable)), said?.["kind"] === "number" ? +Number(said["value"]).toFixed(3) : pxOf(textOf(page.core, said))];
                if (m === undefined) { if (textOf(page.core, said) === undefined) out.unseen.add(p); else if (have.get(t.variable) !== textOf(page.core, said)) out.page.push(`${p} (${brand ?? "the theme"}, ${c.name}, ${width}px, tree ${i}.${k}): ${have.get(t.variable)}, the model has ${textOf(page.core, said)}`); }
                else if (h === undefined || Math.abs(h - m) > 0.01) out.page.push(`${p} (${brand ?? "the theme"}, ${c.name}, ${width}px, tree ${i}.${k}): ${have.get(t.variable)}, the model has ${m}px`);
                continue;
              }
              const [a, b] = [have.get(t.variable), wants.get(t.variable)];
              if (!agree(a, b)) { out.page.push(`${p} (${brand ?? "the theme"}, ${c.name}, ${width}px, tree ${i}.${k}): ${a}, wanted ${b}`); out.tokens.add(p); }
              if (i > 0 || k > 0 || islands.length > 0) continue;
              const [x, y] = [textOf(page.core, said), textOf(want!.core, want!.core.valueAt(want!.model, p, c.values) as R | undefined)];
              if (!agree(x, y)) out.model.push(`${p} (${brand ?? "the theme"}, ${c.name}, ${width}px): ${x}, wanted ${y}`);
              const z = textOf(page.core, saidAt(page, p, modes, width));
              if (z !== undefined && !agree(z, y)) out.when.push(`${p} (${brand ?? "the theme"}, ${c.name}, ${width}px): ${z}, wanted ${y}`);
            }
          }
        }
      }
    }
  }
  return out;
}

const WIDE = Object.fromEntries(Object.entries(FIXTURES).filter(([n]) => n.startsWith("widths")));
const load = async (url: string): Promise<R> => (await import(/* @vite-ignore */ url)) as R;

describe("every token has the value of its width, in every mode and with no attribute at all", () => {
  it.each(Object.keys({ ...FORMS_OF, ...WIDE }))("%s", { timeout: 120_000 }, async (name) => {
    const f = await compare({ format: 2, ...({ ...FORMS_OF, ...WIDE })[name] }, {}, [], { byModel: name in BY_MODEL });
    expect(f.seen).toBeGreaterThan(0);
    expect([...f.unseen]).toEqual(BY_MODEL[name] ?? []);
    expect([f.page.length, f.page.slice(0, 4), f.model.slice(0, 4), f.when.slice(0, 4)]).toEqual([0, [], [], []]);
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
    const f = await compare({ format: 2, ...all[name] }, brands[name], [], { byModel: name in BY_MODEL });
    expect([...f.unseen]).toEqual(BY_MODEL[name] ?? []);
    expect([f.page.length, f.page.slice(0, 4), f.model.slice(0, 4), f.when.slice(0, 4)]).toEqual([0, [], [], []]);
  });
  it.each(Object.keys(BRANDS_OF))("by a selector of the config: %s", { timeout: 240_000 }, async (name) => {
    const f = await compare({ format: 2, ...FORMS_OF[name] }, BRANDS_OF[name]!, [], { selectors: true });
    expect([f.page.length, f.page.slice(0, 4)]).toEqual([0, []]);
  });
  it.each(Object.keys(BRANDS_OF))("as islands: %s", { timeout: 240_000 }, async (name) => {
    const theme: R = { format: 2, ...FORMS_OF[name] };
    const brands = BRANDS_OF[name]!;
    const f = await compare(theme, brands, Object.entries(brands).map(([n, b]) => ({ name: n, theme: { format: 2, extends: theme, ...b }, route: "island" })));
    expect([f.page.length, f.page.slice(0, 4)]).toEqual([0, []]);
  });
});

/** A random theme and its values: sizes, colours and ladders in two or three modes, each with `at`, a range, references to the tokens before it, and cells of a mode's default value. The same seed gives the same theme. */
function randomTheme(seed: number): { theme: R; tokens: { path: string; form: R }[]; modes: Record<string, (string | boolean)[]> } {
  let state = seed;
  // mulberry32: neighbouring seeds give unrelated themes
  const next = (): number => {
    let t = (state = (state + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const chance = (p: number): boolean => next() < p;
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!;
  const modes: Record<string, (string | boolean)[]> = { density: ["roomy", "compact"], tone: chance(0.2) ? ["calm", "loud", "quiet"] : ["calm", "loud"], ...(chance(0.25) && { dim: [false, true] }) };
  /** A token form: `value` makes a value; every pair of modes with cells has a cell of its own, nested in the first. */
  const form = (value: () => unknown, extra: R = {}): R => {
    const used = Object.keys(modes).filter(() => chance(0.55)).map((m): [string, (string | boolean)[]] => {
      const values = modes[m]!.filter((v) => v !== false && chance(0.65));
      return [m, values.length > 0 ? values : [true, "compact", "loud"].filter((v) => modes[m]!.includes(v))];
    });
    const widths = (): R => (chance(0.45) ? {} : chance(0.75) ? { at: Object.fromEntries(["md", "lg"].filter(() => chance(0.6)).map((b) => [b, value()])) } : { when: [{ if: { at: pick([{ max: "md" }, { max: "lg" }, { min: "md", max: "lg" }]) }, value: value() }] });
    const cell = (rest: typeof used, top: boolean): R => {
      const w = widths();
      const has = Object.values(w).some((x) => Object.keys(x as R).length > 0);
      const nested = Object.fromEntries(rest.map(([m, values], i) => [m, Object.fromEntries(values.map((v) => [String(v), cell(rest.slice(i + 1), false)]))]));
      return { ...((top || !has || chance(0.75)) && { base: value() }), ...(top && extra), ...(has && w), ...(rest.length > 0 && { modes: nested }) };
    };
    return cell(used, true);
  };
  // chroma above 0.05: the table's row for a near-grey seed is read where the palette is defined, which a flat theme can't say
  const colour = (): string => `oklch(${pick([32, 48, 56, 70, 84])}% 0.12 ${pick([20, 140, 250])})`;
  const readsBefore = <T,>(group: string, names: string[], i: number, own: () => T, change?: () => R) => (): unknown => (i > 0 && chance(0.4) ? { ref: `${group}.${names[Math.floor(next() * i)]}`, ...(change && chance(0.35) && { modifiers: [change()] }) } : own());
  const sizes = ["s0", "s1", "s2"], colours = ["c0", "c1"], ladders = ["l0", "l1"];
  const made = {
    sizes: Object.fromEntries(sizes.map((n, i) => [n, form(readsBefore("layout.sizes", sizes, i, () => pick([4, 8, 8, 12, 16]), () => ({ multiply: 2 })))])),
    colors: {
      ...Object.fromEntries(colours.map((n, i) => [n, form(readsBefore("colors", colours, i, colour))])),
      ...Object.fromEntries(ladders.map((n) => [n, form(readsBefore("colors", colours, colours.length, colour, () => ({ shift: 0 })), { ladder: { anchor: pick([300, 500, 700]), labels: [100, 300, 500, 700] } })])),
    },
  };
  const theme = { modes: Object.fromEntries(Object.entries(modes).map(([m, v]) => [m, v.filter((x) => x !== false)])), breakpoints: { md: 768, lg: 1024 }, layout: { sizes: made.sizes }, colors: made.colors };
  const tokens = [...sizes.map((n) => ({ path: `layout.sizes.${n}`, form: made.sizes[n]! })), ...[...colours, ...ladders].map((n) => ({ path: `colors.${n}`, form: made.colors[n]! }))];
  return { theme, tokens, modes };
}
/** What a token form says at one place, by the rule for the winner: the most modes, then the narrower width, then the first written. */
function saysAt(form: R, values: Record<string, unknown>, px: number): unknown {
  const bps = { md: 768, lg: 1024 };
  let best: { keys: number; r: [number, number]; v: unknown } | undefined;
  const read = (f: R, keys: number): void => {
    const list: { r: [number, number]; v: unknown }[] = [
      ...("base" in f ? [{ r: [0, Infinity] as [number, number], v: f["base"] }] : []),
      ...Object.entries((f["at"] ?? {}) as R).map(([k, v]) => ({ r: rangeOf(k, bps), v })),
      ...((f["when"] ?? []) as R[]).map((w) => ({ r: rangeOf(w["if"]["at"], bps), v: w["value"] })),
    ];
    for (const { r, v } of list) {
      if (px < r[0] || px >= r[1]) continue;
      if (best === undefined || keys > best.keys || (keys === best.keys && (r[0] > best.r[0] || (r[0] === best.r[0] && r[1] < best.r[1])))) best = { keys, r, v };
    }
    for (const [m, table] of Object.entries((f["modes"] ?? {}) as R)) for (const [v, e] of Object.entries(table as R)) if (String(values[m]) === v) read(e as R, keys + 1);
  };
  read(form, 0);
  return best!.v;
}
/** The page and the model of a random theme against one flat theme, which has each token once per place (a combination and a width), its references to the tokens of the same place. */
async function compareRandom(seed: number): Promise<{ seen: number; wrong: string[]; theme: R }> {
  const { theme, tokens, modes } = randomTheme(seed);
  const defaults = Object.fromEntries(Object.entries(modes).map(([m, v]) => [m, v[0]!]));
  const attribute = (m: string): string => `data-df-${m}`;
  const info = Object.fromEntries(Object.entries(modes).map(([m, values]) => [m, { attribute: attribute(m), values, default: values[0] }]));
  const page = await made({ ...theme, components: partsFor(info) });
  const all = combosOf(info);
  const other = all[all.length - 1]!.attrs;
  const widths = [0, 768, 1024];
  const placeOf = (values: Record<string, unknown>, px: number): string => `${Object.keys(modes).map((m) => String(values[m] ?? defaults[m])).join("-")}-${px}`;
  // the page with no attribute, then a few combinations that differ from theme to theme
  const chosen = [all[0]!, ...all.filter((_, i) => i > 0 && (i + seed) % Math.ceil(all.length / 2) === 0)];
  const flat: R = { layout: { sizes: {} }, colors: {} };
  const renamed = (v: unknown, at: string): unknown => (isObj(v) && typeof v["ref"] === "string" ? { ...v, ref: `${v["ref"]}-${at}` } : v);
  for (const c of chosen) for (const px of widths) for (const t of tokens) {
    const at = placeOf(c.values, px);
    const ladder = t.form["ladder"];
    const v = renamed(saysAt(t.form, { ...defaults, ...c.values }, px), at);
    const [, name] = /([^.]+)$/.exec(t.path)!;
    (t.path.startsWith("colors") ? flat["colors"] : flat["layout"]["sizes"])[`${name}-${at}`] = ladder === undefined ? v : { base: v, ladder };
  }
  const want = await made(flat);
  const wants = resolve(want.sheet, [{ attrs: {} }], { media: [], width: 0 });
  const variable = (b: Built, path: string): string => b.core.variableName(path, { prefix: "df" });
  const paths = page.model.tokens.map((t) => t.path).filter((p) => tokens.some((t) => p === t.path || p.startsWith(`${t.path}.`)));
  const wrong: string[] = [];
  let seen = 0;
  for (const c of chosen) {
    // the element itself, then half of the other places: the next theme has the other half
    const trees = [...chainsOf(c.attrs, other), ...partTrees(info, c.attrs, other)].filter((_, i) => i === 0 || (i + seed) % 2 === 0);
    for (const px of widths) {
      const at = placeOf(c.values, px);
      const values = { ...defaults, ...c.values };
      const says = paths.map((p) => {
        const [, seedPath, step = ""] = /^(colors\.\w+|layout\.sizes\.\w+)(\.\w+)?$/.exec(p)!;
        const same = `${seedPath}-${at}${step}`;
        seen++;
        const [x, y] = [textOf(page.core, page.core.valueAt(page.model, p, values, { width: px }) as R | undefined), textOf(want.core, want.core.valueAt(want.model, same, {}) as R | undefined)];
        if (y === undefined || !agree(x, y)) wrong.push(`${p} (${c.name}, ${px}px): the model has ${x}, wanted ${y}`);
        const z = textOf(page.core, saidAt(page, p, values, px));
        if (z !== undefined && !agree(z, y)) wrong.push(`${p} (${c.name}, ${px}px): core.values() says ${z}, wanted ${y}`);
        return { p, v: variable(page, p), text: wants.get(variable(want, same)) };
      });
      for (const [i, tree] of trees.entries()) {
        const have = resolve(page.sheet, tree, { media: [], width: px });
        for (const { p, v, text } of says) {
          seen++;
          if (text === undefined || !agree(have.get(v), text)) wrong.push(`${p} (${c.name}, ${px}px, tree ${i}): ${have.get(v)}, wanted ${text}`);
        }
      }
    }
  }
  return { seen, wrong, theme };
}
// RANDOM_THEMES and RANDOM_SEED run more of them, or one again: RANDOM_THEMES=1 RANDOM_SEED=<the seed a failure names>
describe("random themes have the values of the same theme written flat", () => {
  const count = Number(process.env["RANDOM_THEMES"] ?? 200), first = Number(process.env["RANDOM_SEED"] ?? 1);
  it(`${count} themes from seed ${first}`, { timeout: 600_000 }, async () => {
    let seen = 0, wrong = 0;
    const failed: string[] = [];
    for (let seed = first; seed < first + count; seed++) {
      const r = await compareRandom(seed).catch((err: unknown) => { throw new Error(`seed ${seed}: ${String(err)}`); });
      seen += r.seen;
      wrong += r.wrong.length;
      if (r.wrong.length > 0 && failed.length < 3) failed.push(`seed ${seed}: ${r.wrong.length} wrong, first ${r.wrong[0]}\n${JSON.stringify(r.theme)}`);
    }
    if (process.env["RANDOM_THEMES"] !== undefined) console.log(`${count} themes from seed ${first}: ${seen} values, ${wrong} wrong`);
    expect(seen).toBeGreaterThan(count * 100);
    expect([wrong, ...failed]).toEqual([0]);
  });
});
