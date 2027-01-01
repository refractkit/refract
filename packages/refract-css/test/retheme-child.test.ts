// The rule of `retheme` (ADR 0003 decision 9): every token it prints has the value a child theme with the same seeds gives, in every mode; with `brand`, the value the theme with the seeds written in the brand gives. Each seed of the worked example, of the starter theme and of
// the themes in retheme-fixtures.ts is moved once, a seed that varies by a mode of two values also as a pair, and all the seeds of a theme together. There is no list of exceptions.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { FORMS_OF } from "@theme-registry/theme-fixtures/width-modes";
import { css } from "../src/index.ts";
import { agree, combos, trees, written } from "./brand-oracle.ts";
import type { R } from "./brand-oracle.ts";
import { parseSheets, resolve, widthsOf } from "./cascade.ts";
import type { El } from "./cascade.ts";
import { childOf, isForm } from "./child-of.ts";
import type { Pair } from "./child-of.ts";
import { loadModule } from "./load-module.ts";
import { BRANDS, FIXTURES } from "./retheme-fixtures.ts";

const load = async (url: string): Promise<R> => (await import(/* @vite-ignore */ url)) as R;
const THEMES: Record<string, () => Promise<R>> = {
  "the worked example": async () => (await load(pathToFileURL(golden("theme", "theme.ts")).href))["default"] as R,
  "the starter theme": async () => (await load(new URL("../../refract-starter/src/index.ts", import.meta.url).href))["starter"] as R,
  ...Object.fromEntries(Object.entries({ ...FIXTURES, ...FORMS_OF }).map(([name, t]) => [name, async () => ({ format: 2, ...t })])),
};

/** The files of a build, or its first error. */
const tryBuild = async (theme: R): Promise<Record<string, string> | string> => {
  const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
  const error = r.messages.find((m) => m.level === "error");
  if (error !== undefined) return `${error.code} ${error.path}: ${error.problem}`;
  return r.outputs["css"] as Record<string, string>;
};
/** The first of the raw themes that builds: a mode table nests in the order the theme wrote it. */
const childFiles = async (themes: readonly R[]): Promise<Record<string, string>> => {
  let last: unknown;
  for (const t of themes) {
    last = await tryBuild(t);
    if (typeof last !== "string") return last as Record<string, string>;
  }
  throw new Error(String(last));
};

const nest = (path: string, v: unknown): R => path.split(".").reduceRight<unknown>((o, k) => ({ [k]: o }), v) as R;
const merge = (a: R, b: R): R => {
  const o = { ...a };
  for (const [k, v] of Object.entries(b)) o[k] = o[k] !== undefined && typeof o[k] === "object" && typeof v === "object" && !Array.isArray(v) ? merge(o[k] as R, v as R) : v;
  return o;
};

interface Move {
  name: string;
  seeds: R;
  /** The child's raw values, in each order its mode tables may nest. */
  child: R[];
  /** The child has a value for a mode where the theme has none. */
  adds?: boolean;
}
/** How many values for a mode a form writes, nested ones too (an entry with settings alone is none). */
const cellsIn = (form: R | undefined): number => (typeof form !== "object" ? 0 : Object.values((form["modes"] ?? {}) as R).flatMap((t) => Object.values(t as R)).reduce<number>((n, e) => n + (isForm(e) && !("base" in e) ? 0 : 1) + cellsIn(e as R), 0));
/** A new value of a seed by its kind: `[one, another]`. */
function valuesFor(k: string, s: R): [unknown, unknown] {
  const n = (s["px"] ?? s["value"]) as number | string;
  if (s["unit"] === undefined) return ["#cc3366", "#ffaacc"];
  if (k.endsWith(".ratio")) return [Number(n) + 0.07, Number(n) + 0.2];
  if (typeof n === "number") return n <= 1 ? [+(n * 0.8).toFixed(3) || 0.3, 0.6] : k.includes("fontWeight") ? [n === 600 ? 700 : 600, 500] : [n + 2, n + 5];
  if (typeof s["unit"] === "string") return [33, "44%"];
  if (k.startsWith("borders.style")) return ["dashed", "dotted"];
  return k.includes("easing") ? ["ease-in", "ease-out"] : ["Georgia, serif", "Arial, serif"];
}
/** The calls for each seed of a theme (or, with `view`, of a brand), and what a child writes for each: a value replaces a seed in every mode, so a child writes each cell of its table (a value of a mode the theme writes no cell for takes the base; the values per width stay: child-of.ts). */
function movesOf(data: R, view: R = data, colours?: [string, string], theme: R = {}): Move[] {
  const out: Move[] = [];
  const bps = (theme["breakpoints"] ?? {}) as Record<string, number>;
  const all: Move = { name: "all the seeds together", seeds: {}, child: [{}, {}] };
  for (const [k, s] of Object.entries(view["seeds"] as R)) {
    if (s["value"] === "none") continue; // a shadow has no other text
    const token = data["tokens"][s["token"]] as R | undefined;
    const dep = Object.keys(data["modes"]).filter((m) => (token?.["dep"] as string[] | undefined)?.includes(m));
    const valuesOf = (m: string): (string | boolean)[] => data["modes"][m].values.filter((x: unknown) => x !== data["modes"][m].default);
    const cells = (list: string[], v: unknown, side: (m: string, x: unknown, value: unknown) => unknown, raw: R | undefined): unknown =>
      list.length === 0 ? v : { base: v, modes: Object.fromEntries(list.map((m, i) => [m, Object.fromEntries(data["modes"][m].values.filter((x: unknown) => (raw?.["modes"]?.[m] === undefined ? x !== data["modes"][m].default : String(x) in raw["modes"][m])).map((x: unknown) => [String(x), cells(list.slice(i + 1), side(m, v, x), side, raw?.["modes"]?.[m]?.[String(x)])]))])) };
    const raw = k.replace(/\.base$/, "").split(".").reduce<R | undefined>((o, x) => o?.[x], theme);
    // a token with width values: written from the raw theme, as a mode may have a value at a width only; with brands too, as a value for a mode the theme has none for would win over a brand's
    const wide = view === data && raw !== undefined && (theme["brands"] !== undefined || /"(?:at|when)":/.test(JSON.stringify(raw) ?? "")) && !JSON.stringify(raw).includes("[\"") && !k.endsWith(".ratio");
    const child = (v: unknown, side: (m: string, x: unknown, value: unknown) => unknown, pair?: Pair): R[] => wide ? [nest(k.replace(/\.base$/, ""), childOf(raw, v, bps, pair))] : [dep, [...dep].reverse()].map((list) => nest(list.length > 0 ? k.replace(/\.base$/, "") : k, cells(list, v, side, raw)));
    const [a, b] = colours ?? valuesFor(k, s as R);
    const one: Move = { name: k, seeds: nest(k, a), child: child(a, (_, x) => x) };
    out.push(one);
    all.seeds = merge(all.seeds, one.seeds);
    all.child = all.child.map((c, i) => merge(c, one.child[i] ?? one.child[0]!));
    const main = token?.["dep"]?.[0] as string | undefined;
    if (main !== undefined && valuesOf(main).length === 1) {
      const pair = child(a, (m, x, value) => (m === main && value !== data["modes"][m].default ? b : x), { mode: main, other: String(valuesOf(main)[0]), value: b });
      out.push({ name: `${k}, a pair`, seeds: nest(k, [a, b]), child: pair, adds: wide && cellsIn(k.replace(/\.base$/, "").split(".").reduce<R | undefined>((o, x) => o?.[x], pair[0])) > cellsIn(raw) });
    }
  }
  return out.length > 1 && view === data ? [...out, all] : out;
}

const tokensOf = (files: Record<string, string>): string => files["theme.css"]!.slice(0, files["theme.css"]!.indexOf("\n}\n", files["theme.css"]!.indexOf("@layer refract.tokens {")) + 3);
/** At most `n` of a list, spread over it. */
const some = <T,>(list: T[], n: number): T[] => list.filter((_, i) => i % Math.ceil(list.length / n) === 0);
/** Where the elements that set the modes stand: on the root, below it, split over two, under a section with the other values. */
function sections(attrs: Record<string, string>, other: Record<string, string>): El[][] {
  const e = Object.entries(attrs);
  const half = Math.ceil(e.length / 2);
  const [a, b] = [Object.fromEntries(e.slice(0, half)), Object.fromEntries(e.slice(half))];
  return [[{}, attrs], [attrs], [{}, a, b], [{}, b, a], [attrs, {}], [{}, other, attrs], [other, attrs], [{}, attrs, other]].map((chain) => chain.map((x) => ({ attrs: x })));
}
/** A size between two fluid ones is worked out from their printed numbers (4 decimals), where a build has them whole: the same `clamp()` to 0.0003 in each number. */
const clampAlike = (a = "", b = ""): boolean => {
  const [x, y] = [a, b].map((t) => t.split(/(?<![\w-])(-?[\d.]+)/));
  return a.startsWith("clamp(") && x!.length === y!.length && x!.every((t, i) => (i % 2 ? Math.abs(+t - +y![i]!) < 0.0003 : t === y![i]));
};
/** A live step's lightness is computed from the seed at the precision the sheet prints it: the same colour to 0.01 of a percent. */
const alike = (a: string | undefined, b: string | undefined, step: boolean): boolean => {
  const [x, y] = [a, b].map((t) => t?.split(/([\d.]+)(?=%)/) ?? []);
  return agree(a, b) || (!step && clampAlike(a, b)) || (x!.length === 3 && y!.length === 3 && x![0] === y![0] && x![2] === y![2] && Math.abs(+x![1]! - +y![1]!) <= 0.01);
};
/** Every token a page shows after the call, against the child's sheet; below, at and above each width either names. */
function wrong(data: R, before: Record<string, string>, patch: string, child: Record<string, string>, chains: (attrs: Record<string, string>, other: Record<string, string>) => El[][], limit: number): string[] {
  const [after, want] = [parseSheets(tokensOf(before), patch), parseSheets(tokensOf(child))];
  const list = combos(data["modes"]);
  const out: string[] = [];
  const widths = widthsOf(after, want);
  for (const width of widths.length > 0 ? widths : [undefined])
    for (const c of some(list, limit))
      for (const chain of chains(c.attrs, list[list.length - 1]!.attrs)) {
        const env = { media: c.media, ...(width !== undefined && { width }) };
        const [g, w] = [resolve(after, chain, env), resolve(want, chain, env)];
        for (const [p, t] of Object.entries(data["tokens"] as R)) {
          const have = g.get(t.variable);
          if (alike(have, w.get(t.variable), t.scale !== undefined)) continue;
          out.push(`${p} (${c.name}${width === undefined ? "" : `, ${width}px`}): ${have}, a child theme has ${w.get(t.variable)}`);
        }
      }
  return out;
}

/** A brand's own value of a seed that the theme writes once (the token's modes are another setting's, a scale's ratio). */
const ownSeed = (data: R, brand: string, name: string): boolean => {
  const k = name.replace(/, a pair$/, "");
  const own = data["brands"][brand].seeds?.[k] as R | undefined;
  return own !== undefined && typeof data["tokens"][own["token"]]?.text === "string";
};

describe("retheme gives what a child theme with the same seeds gives, token by token, mode by mode", () => {
  it.each(Object.keys(THEMES))("%s", { timeout: 60_000 }, async (name) => {
    const theme = await THEMES[name]!();
    const files = await childFiles([theme]);
    const mod = await loadModule(files);
    const data = mod["data"] as R;
    let moved = 0;
    for (const m of movesOf(data, data, undefined, theme)) {
      const child = await childFiles(m.child.map((raw) => ({ format: 2, extends: theme, ...raw })));
      expect(wrong(data, files, mod["retheme"](m.seeds).css as string, child, sections, 8).slice(0, 4), m.name).toEqual([]);
      moved++;
    }
    expect(moved).toBeGreaterThan(0);
  });
});

describe("values at the edges are a child theme's too", () => {
  const EDGES = ["#000000", "#ffffff", "transparent", "oklch(70% 0.4 150)"];
  it.each(["a colour with another", "a shadow and", "a ladder and", "a colour changed", "live ladders"])("black, white, transparent and a colour outside sRGB: %s…", { timeout: 60_000 }, async (start) => {
    const theme: R = { format: 2, ...Object.entries(FIXTURES).find(([n]) => n.startsWith(start))![1] };
    const files = await childFiles([theme]);
    const mod = await loadModule(files);
    const data = mod["data"] as R;
    for (const colour of EDGES)
      for (const m of movesOf(data, data, [colour, EDGES[(EDGES.indexOf(colour) + 1) % 4]!]).filter((x) => data["seeds"][x.name.replace(/, a pair$/, "")]?.unit === undefined)) {
        const child = await childFiles(m.child.map((raw) => ({ format: 2, extends: theme, ...raw })));
        expect(wrong(data, files, mod["retheme"](m.seeds).css as string, child, sections, 4).slice(0, 4), `${m.name} ${colour}`).toEqual([]);
      }
  });
  it("a length in px over one in rem or em is written as the slot writes it", async () => {
    const theme: R = { format: 2, colors: { ink: { ladder: "#336699" } }, typography: { fontSize: { base: 16, a: "2rem", b: "120%" } }, layout: { sizes: { base: 16, a: "2rem", c: "10em" } } };
    const files = await childFiles([theme]);
    const { retheme, data } = await loadModule(files) as R;
    for (const v of ["40px", "3rem", "-4px", "44%", 40, "0.5em"]) {
      const seeds = { typography: { fontSize: { a: v, b: v } }, layout: { sizes: { a: v, c: v } } };
      expect(wrong(data, files, retheme(seeds).css, await childFiles([{ format: 2, extends: theme, ...seeds }]), sections, 4), String(v)).toEqual([]);
    }
    expect(retheme({ typography: { fontSize: { a: "40px" } } }).css).toContain("--df-text-a: 2.5rem;");
  });
});

describe("in a theme with brands: the brand's call is the theme with the seed in the brand, the page's a child theme's, inside the brands too", () => {
  it.each(Object.keys(BRANDS))("%s…", { timeout: 60_000 }, async (start) => {
    const [, fixture] = Object.entries(FIXTURES).find(([n]) => n.startsWith(start))!;
    const theme: R = { format: 2, ...fixture, brands: BRANDS[start] };
    const files = await childFiles([theme]);
    const mod = await loadModule(files);
    const data = mod["data"] as R;
    const names = Object.keys(data["brands"]);
    const chains = (brand: string) => (attrs: Record<string, string>): El[][] => trees(brand, names.filter((b) => b !== brand).slice(0, 1), attrs).map((t) => t.chain);
    for (const brand of [undefined, ...names]) {
      const view: R = brand === undefined ? data : { ...data, seeds: { ...data["seeds"], ...data["brands"][brand].seeds } };
      for (const m of movesOf(data, view, undefined, theme)) {
        // the second value of a pair where the theme writes no value and a brand writes the token: whose holds there no child theme says
        if (brand === undefined && m.adds === true && names.some((b) => ownSeed(data, b, m.name))) continue;
        const child = await childFiles(m.child.map((raw) => (brand === undefined ? { format: 2, extends: theme, ...raw } : { ...theme, brands: { ...theme["brands"], [brand]: written(theme["brands"][brand], raw) } })));
        const patch = mod["retheme"](m.seeds, brand === undefined ? undefined : { brand }).css as string;
        expect(wrong(data, files, patch, child, chains(brand ?? names[0]!), 3).slice(0, 4), `${m.name}, ${brand ?? "the page"}`).toEqual([]);
      }
    }
  });
});
