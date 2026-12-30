// Random themes and random calls of `retheme`, each against the build of the child theme the call stands for (child-of.ts), for retheme-random.test.ts. The same seed gives the same theme and the same calls.
import { build } from "@refractkit/core/build";
import { randomOf, randomTheme } from "@theme-registry/theme-fixtures/random-theme";
import { css } from "../src/index.ts";
import { agree, combos, trees, written } from "./brand-oracle.ts";
import type { R } from "./brand-oracle.ts";
import { parseSheets, resolve } from "./cascade.ts";
import type { El } from "./cascade.ts";
import { childOf, isForm } from "./child-of.ts";
import type { Pair } from "./child-of.ts";
import { loadModule } from "./load-module.ts";

const nest = (path: string, v: unknown): R => path.split(".").reduceRight<unknown>((o, k) => ({ [k]: o }), v) as R;
const at = (o: R, path: string): unknown => path.split(".").reduce<unknown>((x, k) => (x as R | undefined)?.[k], o);
const isObj = (v: unknown): v is R => v !== null && typeof v === "object" && !Array.isArray(v);
const merge = (a: R, b: R): R => Object.entries(b).reduce((o, [k, v]) => ({ ...o, [k]: isObj(o[k]) && isObj(v) ? merge(o[k], v) : v }), a);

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

export interface Compared { seen: number; wrong: string[]; theme: R }
/** The calls on one random theme: for the page or a selector, and for each brand. */
export async function compareRandom(seed: number): Promise<Compared> {
  const { theme, modes } = randomTheme(seed);
  const { chance, pick, next } = randomOf(seed ^ 0x5bd1e995);
  const files = await tryBuild(theme);
  const mod = await loadModule(files);
  const data = mod["data"] as R;
  const out: Compared = { seen: 0, wrong: [], theme };
  const bps = theme["breakpoints"] as Record<string, number>;
  const brands = Object.keys((theme["brands"] ?? {}) as R);
  const first = brands[0] === undefined ? undefined : pick(brands);
  for (const brand of [undefined, ...(first === undefined ? [] : [first, ...brands.filter((b) => b !== first)])]) {
    const selector = chance(0.25) ? ".card" : undefined;
    const own = brand === undefined ? {} : (data["brands"][brand] as R);
    const seedsOf: R = { ...data["seeds"], ...(own["seeds"] as R | undefined) };
    const names = Object.keys(seedsOf);
    let seeds: R = {}, child: R = {};
    const chosen = new Set(Array.from({ length: 1 + Math.floor(next() * 3) }, () => pick(names)));
    // with brands now and then every seed, so what a brand writes over a reference is worked out again
    if (brands.length > 0 && (seed + brands.indexOf(brand!)) % 3 === 0) for (const k of names) chosen.add(k);
    for (const k of chosen) {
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
      let made = childOf(raw, a, bps, pair);
      if (made === undefined) [pair, made] = [undefined, childOf(raw, a, bps)];
      seeds = merge(seeds, nest(k, pair ? [a, pair.value] : a));
      child = merge(child, nest(path, made));
    }
    const options = { ...(brand !== undefined && { brand }), ...(selector !== undefined && { selector }) };
    const rawWant: R = brand === undefined ? { format: 2, extends: theme, ...child } : { ...theme, brands: { ...theme["brands"], [brand]: written(theme["brands"][brand], child) } };
    const want = await tryBuild(rawWant);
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
      // the parts alone, and on an element with an attribute, which wins
      const sets = fixed === undefined ? [] : [[el(), el({}, ...fixed)], [el(other), el({}, ...fixed), el()], [el(), el(other, ...fixed)], [el(), el(list[0]!.attrs, ...fixed)]];
      const chains: El[][] =
        // (an element the selector matches inside a brand takes the seed over the brand's own: no child theme says that)
        selector !== undefined && brands.length > 0 ? trees(brand ?? first!, brands.filter((b) => b !== (brand ?? first)).slice(0, 1), c.attrs).map((t) => [el(), el({}, "card"), ...t.chain])
        : selector !== undefined ? [[el(), el(c.attrs, "card")], [el(c.attrs), el({}, "card")], [el(), el({}, "card"), el(c.attrs)]]
        : brands.length > 0 ? [...trees(brand ?? pick(brands), brands.filter((b) => b !== brand).slice(0, 1), c.attrs).map((t) => t.chain), ...sets.flatMap((s) => [s, [{ attrs: { "data-df-brand": brand ?? brands[0]! } }, ...s]])]
        : [[el(c.attrs)], [el(), el(c.attrs)], [el(), el(x), el(y)], [el(), el(y), el(x)], [el(), el(other), el(c.attrs)], ...sets];
      for (const width of [0, 768, 1024])
        for (const [i, chain] of chains.entries()) {
          if (brands.length > 0 && !chain.some((x) => x.classes?.[0]?.startsWith("df-own")) && (i + seed + width) % 3 !== 0) continue;
          const env = { media: c.media, width };
          const [g, w] = [resolve(after, chain, env), resolve(wanted, chain, env)];
          for (const [p, t] of Object.entries(data["tokens"] as R)) {
            out.seen++;
            if (alike(g.get(t.variable), w.get(t.variable))) continue;
            out.wrong.push(`${p} after ${JSON.stringify(seeds)} ${JSON.stringify(options)} (${c.name}, ${width}px, ${JSON.stringify(chain)}): ${g.get(t.variable)}, the child theme has ${w.get(t.variable)}, before ${resolve(was, chain, env).get(t.variable)}`);
          }
        }
    }
  }
  return out;
}
