// Random themes and random calls of `retheme`, each against the build of the child theme the call stands for (child-of.ts), for retheme-random.test.ts. The same seed gives the same theme and the same calls.
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";
import { agree, combos, trees, written } from "./brand-oracle.ts";
import type { R } from "./brand-oracle.ts";
import { parseSheets, resolve } from "./cascade.ts";
import type { El } from "./cascade.ts";
import { childOf, isForm, randomOf } from "./child-of.ts";
import type { Pair } from "./child-of.ts";
import { loadModule } from "./load-module.ts";

const ref = (path: string, ...modifiers: R[]): R => ({ ref: path, ...(modifiers.length > 0 && { modifiers }) });
const nest = (path: string, v: unknown): R => path.split(".").reduceRight<unknown>((o, k) => ({ [k]: o }), v) as R;
const at = (o: R, path: string): unknown => path.split(".").reduce<unknown>((x, k) => (x as R | undefined)?.[k], o);
const isObj = (v: unknown): v is R => v !== null && typeof v === "object" && !Array.isArray(v);
const merge = (a: R, b: R): R => Object.entries(b).reduce((o, [k, v]) => ({ ...o, [k]: isObj(o[k]) && isObj(v) ? merge(o[k], v) : v }), a);

/** The raw theme of a seed, and its modes with the default first. */
export function randomTheme(seed: number): { theme: R; modes: Record<string, (string | boolean)[]> } {
  const { next, chance, pick } = randomOf(seed);
  const all: Record<string, (string | boolean)[]> = { theme: ["light", "dark"], density: ["roomy", "compact"], tone: chance(0.3) ? ["calm", "loud", "quiet"] : ["calm", "loud"], dim: [false, true] };
  const modes = Object.fromEntries(Object.entries(all).filter(([m]) => chance(m === "dim" ? 0.25 : 0.55)).slice(0, 3));
  const wide = chance(0.6);
  /** A token form: `value` makes a value; every pair of modes with cells has a cell of its own, nested in the first. `entry`: settings a mode's entry may have beside its value. */
  const form = (value: () => unknown, extra: R = {}, entry?: () => R): R => {
    const used = Object.keys(modes).filter(() => chance(0.5)).map((m): [string, (string | boolean)[]] => {
      const values = modes[m]!.filter((v) => v !== false && chance(0.65));
      return [m, values.length > 0 ? values : [modes[m]!.at(-1)!]];
    });
    const widths = (): R => (!wide || chance(0.55) ? {} : chance(0.75) ? { at: Object.fromEntries(["md", "lg"].filter(() => chance(0.6)).map((b) => [b, value()])) } : { when: [{ if: { at: pick([{ max: "md" }, { max: "lg" }, { min: "md", max: "lg" }]) }, value: value() }] });
    const cell = (rest: typeof used, top: boolean): R => {
      const w = widths();
      const has = Object.values(w).some((x) => Object.keys(x as R).length > 0);
      const nested = Object.fromEntries(rest.map(([m, values], i) => [m, Object.fromEntries(values.map((v) => [String(v), cell(rest.slice(i + 1), false)]))]));
      return { ...((top || !has || chance(0.75)) && { base: value() }), ...(top ? extra : entry && chance(0.2) && entry()), ...(has && w), ...(rest.length > 0 && { modes: nested }) };
    };
    return cell(used, true);
  };
  const colour = (): string => `oklch(${pick([32, 48, 56, 70, 84])}% ${pick([0.12, 0.12, 0.08, 0.02])} ${pick([20, 140, 250])})`;
  const size = (): number => pick([4, 8, 10, 12, 16, 22]);
  const before = (group: string, names: string[], i: number, own: () => unknown, change: () => R, p = 0.35) => (): unknown => (i > 0 && chance(p) ? ref(`${group}.${names[Math.floor(next() * i)]}`, ...(chance(0.4) ? [change()] : [])) : own());
  const sizes = ["s0", "s1", "s2"], colours = ["c0", "c1", "c2"];
  const change = (): R => pick<R>([{ alpha: 0.5 }, { shift: 10 }, { adjust: { c: 0.5 } }, { contrast: [ref("colors.paper"), ref("colors.night")] }]);
  const ladder = (): unknown => pick<unknown>([true, true, { anchor: 500 }, { anchor: 700, labels: [100, 300, 500, 700] }, { curve: "linear", labels: [100, 500, 900] }]);
  const own = (extra: R): (() => R) | undefined => (isObj(extra["ladder"]) && extra["ladder"]["curve"] === "linear" ? undefined : () => ({ ladder: pick<R>([{ at: { 100: { l: 96 } } }, { anchor: 300 }]) }));
  const scale = (): R => ({ scale: pick<unknown>([{ ratio: 1.25 }, { ratio: 1.4 }, { xs: 0.5, lg: 2 }]) });
  const reads = (): (() => unknown) => before("layout.sizes", sizes, 3, size, () => ({ multiply: 2 }), chance(0.3) ? 0.6 : 0);
  const l0 = { ladder: ladder() }, l1 = { ladder: ladder() }, sp = scale();
  const theme: R = {
    format: 2,
    ...(Object.keys(modes).length > 0 && { modes: Object.fromEntries(Object.entries(modes).map(([m, v]) => [m, m === "theme" ? { values: v, bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } : v.filter((x) => x !== false)])) }),
    breakpoints: { md: 768, lg: 1024 },
    layout: { sizes: Object.fromEntries(sizes.map((n, i) => [n, form(before("layout.sizes", sizes, i, size, () => ({ multiply: 2 })))])), spacing: form(reads(), sp, isObj(sp["scale"]) && "ratio" in sp["scale"] ? () => ({ scale: { ratio: 1.6 } }) : undefined) },
    typography: { fontSize: form(() => pick([14, 16, 18, 20]), { scale: { ratio: pick([1.2, 1.25]) } }) },
    animation: { duration: form(() => pick([100, 200, 300]), { scale: { fast: 0.5 } }) },
    colors: {
      paper: "#ffffff",
      night: "#111111",
      ...Object.fromEntries(colours.map((n, i) => [n, form(before("colors", colours, i, colour, change))])),
      l0: form(colour, l0, own(l0)),
      l1: form(before("colors", colours, 3, colour, () => ({ adjust: { c: 0.8 } }), 0.6), l1, own(l1)),
    },
    effects: { shadow: { one: form(() => ({ offsetX: 0, offsetY: 1, blur: 2, color: ref(`colors.${pick([...colours, "l0.500"])}`, ...(chance(0.7) ? [{ alpha: pick([0.2, 0.5]) }] : [])) })) } },
    // a part for each value of a mode, which fixes the mode in it
    ...(chance(0.4) && { components: Object.fromEntries(Object.entries(modes).flatMap(([m, values]) => values.filter((v) => v !== false).map((v) => [`own-${m}-${v}`, { sets: { [m]: v } }]))) }),
  };
  // a live seed is a value, with no table on a mode
  for (const path of ["layout.spacing", "colors.l0"]) {
    const t = at(theme, path) as R;
    if (t["modes"] === undefined && !isObj(t["base"]) && chance(0.4)) t["live"] = true;
  }
  // a brand writes values the theme does not have, so what it writes can be told from what it leaves
  if (chance(0.45)) {
    const names = chance(0.4) ? ["acme", "zed"] : ["acme"];
    theme["brands"] = Object.fromEntries(names.map((b, n) => {
      const writes: R[] = [];
      for (const [path, value] of [...sizes.map((s) => [`layout.sizes.${s}`, () => 31 + n] as const), ["layout.spacing", () => 33 + n] as const, ["typography.fontSize", () => 23 + n] as const, ...["c0", "c1", "l0", "l1"].map((c) => [`colors.${c}`, () => `oklch(${41 + n}% ${pick([0.11, 0.02])} 300)`] as const)]) {
        if (!chance(0.3)) continue;
        const form = at(theme, path) as R;
        const entries = Object.entries((form["modes"] ?? {}) as R).flatMap(([m, t]) => Object.keys(t as R).map((v) => [m, v] as const));
        const [m, v] = entries.length > 0 ? pick(entries) : ["", ""];
        const other = form["live"] === true ? undefined : path.startsWith("colors.") ? ref("colors.night") : path.startsWith("layout.sizes.") ? undefined : ref("layout.sizes.s0");
        writes.push(nest(path, pick([value(), value(), { base: value() }, ...(other === undefined || path.startsWith("typography") ? [] : [other]), ...(m === "" ? [] : [{ modes: { [m]: { [v]: value() } } }]), ...(wide ? [{ at: { md: value() } }] : [])])));
      }
      return [b, writes.reduce(merge, {})];
    }).filter(([, v]) => Object.keys(v as R).length > 0));
    if (Object.keys(theme["brands"] as R).length === 0) delete theme["brands"];
  }
  return { theme, modes };
}

/** A theme the build refuses: a random one may be (two widths of a brand that overlap), and there is nothing to compare. */
export class Refused extends Error {}
export const tryBuild = async (theme: R): Promise<Record<string, string>> => {
  const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
  const error = r.messages.find((m) => m.level === "error");
  if (error !== undefined) throw new Refused(`${error.code} ${error.path}: ${error.problem}`);
  return r.outputs["css"] as Record<string, string>;
};
export const tokensOf = (files: Record<string, string>): string => files["theme.css"]!.slice(0, files["theme.css"]!.indexOf("\n}\n", files["theme.css"]!.indexOf("@layer refract.tokens {")) + 3);
/** A live step's lightness is computed from the seed at the precision the sheet prints it: the same colour to 0.01 of a percent. */
export const alike = (a: string | undefined, b: string | undefined): boolean => {
  const [x, y] = [a, b].map((t) => t?.split(/([\d.]+)(?=%)/) ?? []);
  return agree(a, b) || (x!.length === 3 && y!.length === 3 && x![0] === y![0] && x![2] === y![2] && Math.abs(+x![1]! - +y![1]!) <= 0.01);
};

/** Whether a text is two values where a token holds one. */
const isTwice = (v = ""): boolean => {
  const plain = v.includes("(") ? v.replace(/\(([^()]|\([^()]*\))*\)/g, "()") : v;
  return v.includes("1px 2px") ? v.split("1px 2px").length > 2 || v.includes(") oklch(") : plain.includes(" ") || /[a-z] [\d.]+(?:px|rem)/.test(v);
};

export interface Compared { seen: number; wrong: string[]; build: string[]; theme: R }
/** Two calls on one random theme: for the page or a selector, and for a brand where the theme has one. */
export async function compareRandom(seed: number): Promise<Compared> {
  const { theme, modes } = randomTheme(seed);
  const { chance, pick, next } = randomOf(seed ^ 0x5bd1e995);
  const files = await tryBuild(theme);
  const mod = await loadModule(files);
  const data = mod["data"] as R;
  const out: Compared = { seen: 0, wrong: [], build: [], theme };
  const bps = theme["breakpoints"] as Record<string, number>;
  const brands = Object.keys((theme["brands"] ?? {}) as R);
  for (const brand of [undefined, ...(brands[0] === undefined ? [] : [pick(brands)])]) {
    const selector = chance(0.25) && brands.length === 0 ? ".card" : undefined;
    const own = brand === undefined ? {} : (data["brands"][brand] as R);
    const seedsOf: R = { ...data["seeds"], ...(own["seeds"] as R | undefined) };
    const names = Object.keys(seedsOf);
    let seeds: R = {}, child: R = {};
    const chosen = new Set(Array.from({ length: 1 + Math.floor(next() * 3) }, () => pick(names)));
    for (const k of chosen) {
      // the build of a child theme moves the anchor of a brand's ladder over a reference when the child gives the theme's ladder a new seed, though the brand's colour is the same: there is no child theme to compare with
      if (brand === undefined && k.startsWith("colors.l") && brands.some((b) => JSON.stringify(at(theme["brands"][b], k.replace(/\.base$/, "")) ?? "").includes('"ref"'))) continue;
      const s = seedsOf[k] as R, path = k.replace(/\.base$/, "");
      const make = (): unknown => (k.endsWith(".ratio") ? pick([1.3, 1.5]) : s["unit"] === undefined ? `oklch(${pick([35, 52, 66, 78, 90])}% ${pick([0.1, 0.1, 0.03, 0])} ${pick([60, 200, 330])})` : k.includes("duration") ? pick([140, 260]) : pick([7, 13, 19, 27]));
      const a = make();
      if (k.endsWith(".ratio")) { seeds = merge(seeds, nest(k, a)); child = merge(child, nest(k, a)); continue; }
      const inTheme = at(theme, path), inBrand = brand === undefined ? undefined : at(theme["brands"][brand], path);
      const raw = inBrand === undefined ? inTheme : written(inTheme, isForm(inBrand) ? inBrand : { base: inBrand });
      const main = ((own["tokens"]?.[s["token"]]?.dep ?? data["tokens"][s["token"]].dep) as string[])[0];
      let pair: Pair | undefined;
      if (main !== undefined && modes[main]!.length === 2 && chance(0.5)) pair = { mode: main, other: String(modes[main]![1]), value: make() };
      // the theme writes no value for the other side, and a brand writes the token: whose the new value is there is not said
      if (pair && brand === undefined && brands.some((b) => at(theme["brands"][b], path) !== undefined)) pair = undefined;
      seeds = merge(seeds, nest(k, pair ? [a, pair.value] : a));
      const made = childOf(raw, a, bps, pair);
      child = merge(child, nest(path, made));
    }
    const options = { ...(brand !== undefined && { brand }), ...(selector !== undefined && { selector }) };
    const rawWant: R = brand === undefined ? { format: 2, extends: theme, ...child } : { ...theme, brands: { ...theme["brands"], [brand]: written(theme["brands"][brand], child) } };
    const want = await tryBuild(rawWant);
    /** The sheet of a brand of the child theme written as a theme of its own. */
    const plains = new Map<string, ReturnType<typeof parseSheets>>();
    const plainOf = async (b: string): Promise<ReturnType<typeof parseSheets>> => {
      const { brands: _all, ...rest } = rawWant;
      const of = (rawWant["brands"] ?? theme["brands"])[b] as R;
      const parent = rest["extends"] as R | undefined;
      const { brands: _own, ...base } = parent ?? {};
      const made = parent === undefined ? { format: 2, extends: rest, ...of } : { ...rest, extends: { format: 2, extends: base, ...child }, ...of };
      if (!plains.has(b)) plains.set(b, parseSheets(tokensOf(await tryBuild(made as R))));
      return plains.get(b)!;
    };
    const patch = (mod["retheme"] as (s: R, o: R) => { css: string })(seeds, options).css;
    const [after, wanted, was] = [parseSheets(tokensOf(files), patch), parseSheets(tokensOf(want)), parseSheets(tokensOf(files))];
    const list = combos(data["modes"]);
    const other = list[list.length - 1]!.attrs;
    const step = Math.max(1, Math.ceil(list.length / 4));
    for (const c of [{ name: "no attribute", attrs: {}, media: [] }, ...list.filter((_, i) => (i + seed) % step === 0)]) {
      const e = Object.entries(c.attrs);
      const [x, y] = [Object.fromEntries(e.slice(0, 1)), Object.fromEntries(e.slice(1))];
      const el = (attrs: Record<string, string> = {}, ...classes: string[]): El => ({ attrs, ...(classes.length > 0 && { classes }) });
      const fixed = theme["components"] === undefined || e.length < Object.keys(modes).length || Object.values(c.attrs).includes("false") ? undefined : Object.keys(modes).map((m) => `df-own-${m}-${c.attrs[data["modes"][m].attribute]}`);
      const sets = fixed === undefined ? [] : [[el(), el({}, ...fixed)], [el(other), el({}, ...fixed), el()]];
      const chains: El[][] =
        selector !== undefined ? [[el(), el(c.attrs, "card")], [el(c.attrs), el({}, "card")], [el(), el({}, "card"), el(c.attrs)]]
        : brands.length > 0 ? [...trees(brand ?? pick(brands), brands.filter((b) => b !== brand).slice(0, 1), c.attrs).map((t) => t.chain), ...sets.flatMap((s) => [s, [{ attrs: { "data-df-brand": brand ?? brands[0]! } }, ...s]])]
        : [[el(c.attrs)], [el(), el(c.attrs)], [el(), el(x), el(y)], [el(), el(y), el(x)], [el(), el(other), el(c.attrs)], ...sets];
      for (const width of [0, 768, 1024])
        for (const [i, chain] of chains.entries()) {
          if (brands.length > 0 && (i + seed + width) % 3 !== 0) continue;
          const env = { media: c.media, width };
          const [g, w] = [resolve(after, chain, env), resolve(wanted, chain, env)];
          for (const [p, t] of Object.entries(data["tokens"] as R)) {
            out.seen++;
            if (alike(g.get(t.variable), w.get(t.variable))) continue;
            // a brand's value for a width over a token with a mode: the sheet reads the brands' toggles and does not declare them, so both values print, one after the other
            const before = resolve(was, chain, env).get(t.variable);
            if ([before, w.get(t.variable)].some(isTwice)) { out.build.push(p); continue; }
            // and a live scale's number of px at a width where its base has the value it has without one: the sheet leaves the narrower width's
            if (p.endsWith(".px") && `${g.get(t.variable)}px` === w.get(t.variable.replace(/-px$/, ""))) { out.build.push(p); continue; }
            // the call gives what the brand written as a theme of its own gives, and the child's sheet another value: a fault of the build, not of the call
            const inner = chain.map((el) => el.attrs["data-df-brand"]).filter((b) => b !== undefined).at(-1);
            const plain = inner === undefined || inner === "default" ? undefined : resolve(await plainOf(inner), chain.map(({ attrs: { "data-df-brand": _, ...attrs }, ...el }) => ({ ...el, attrs })), env).get(t.variable);
            (plain !== undefined && alike(plain, g.get(t.variable)) ? out.build : out.wrong).push(`${p} after ${JSON.stringify(seeds)} ${JSON.stringify(options)} (${c.name}, ${width}px, ${JSON.stringify(chain)}): ${g.get(t.variable)}, the child theme has ${w.get(t.variable)}, before ${before}`);
          }
        }
    }
  }
  return out;
}
