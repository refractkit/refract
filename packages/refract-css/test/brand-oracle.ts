// The oracle of `retheme(seeds, { brand })`: the sheet of a build plus the call's css, against the sheet of a fresh build with the same seeds written in that brand, token by token, in every combination of the modes and in the trees a page makes of brands.
import { expect } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";
import { parseSheets, resolve } from "./cascade.ts";
import type { El } from "./cascade.ts";
import { loadModule } from "./load-module.ts";

export type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const isObj = (v: unknown): v is R => v !== null && typeof v === "object" && !Array.isArray(v);

export const filesOf = async (theme: R, config: R = {}): Promise<Record<string, string>> => {
  const r = await build(theme as never, { prefix: "df", adapters: ["css"], ...config } as never, { adapters: { css }, ...(config["themes"] !== undefined && { theme: config["themes"][0].name }) } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.outputs["css"] as Record<string, string>;
};

/** The seeds as a theme author writes them into a brand: a value replaces the one there, a token's own keys (its ladder, its table) stay. */
export function written(brand: unknown, seeds: unknown, name = ""): unknown {
  if (!isObj(seeds)) {
    if (!isObj(brand) || "ref" in brand) return seeds;
    const key = ["base", "ladder", "harmony"].find((k) => typeof brand[k] === "string" || Array.isArray(brand[k])) ?? "base";
    return { ...brand, [key]: seeds };
  }
  if (!isObj(brand) || "ref" in brand) return brand !== undefined && name !== "scale" && !("base" in seeds) ? { base: brand, ...seeds } : seeds;
  const out: R = { ...brand };
  for (const [k, v] of Object.entries(seeds)) {
    // `base` on a token the brand seeds through its ladder is that seed
    if (k === "base" && !("base" in brand) && (typeof brand["ladder"] === "string" || Array.isArray(brand["ladder"]))) out["ladder"] = v;
    else out[k] = written(brand[k], v, k);
  }
  return out;
}

const OKLCH = /^oklch\(([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)$/;
/** Colours within 0.05 dE and alpha 0.005, anything else exactly. */
export function agree(a: string | undefined, b: string | undefined): boolean {
  if (a === b) return true;
  const [x, y] = [OKLCH.exec(a ?? ""), OKLCH.exec(b ?? "")];
  if (x === null || y === null) return false;
  const lab = (m: RegExpExecArray): number[] => [+m[1]!, +m[2]! * Math.cos((+m[3]! * Math.PI) / 180), +m[2]! * Math.sin((+m[3]! * Math.PI) / 180)];
  return 100 * Math.hypot(...lab(x).map((v, i) => v - lab(y)[i]!)) <= 0.05 && Math.abs(+(x[4] ?? 1) - +(y[4] ?? 1)) <= 0.005;
}

const tokensOf = (file: string): string => file.slice(0, file.indexOf("\n}\n", file.indexOf("@layer refract.tokens {")) + 3);
interface Mode {
  attribute: string;
  values: (string | boolean)[];
  bind?: Record<string, string>;
}
/** Every combination of the modes: each value as an attribute, a bound mode also unset under each of its conditions. */
export function combos(modes: Record<string, Mode>): { name: string; attrs: Record<string, string>; media: string[] }[] {
  let out: { name: string; attrs: Record<string, string>; media: string[] }[] = [{ name: "", attrs: {}, media: [] }];
  for (const [m, info] of Object.entries(modes)) {
    const options = [
      ...info.values.map((v) => ({ label: `${m}=${v}`, attr: { [info.attribute]: String(v) } as Record<string, string>, media: [] as string[] })),
      ...(info.bind === undefined ? [] : [{ label: `${m}=system`, attr: {}, media: [] }, ...Object.entries(info.bind).map(([v, q]) => ({ label: `${m}=system-${v}`, attr: {}, media: [q] }))]),
    ];
    out = out.flatMap((c) => options.map((o) => ({ name: `${c.name} ${o.label}`.trim(), attrs: { ...c.attrs, ...o.attr }, media: [...c.media, ...o.media] })));
  }
  return out;
}

/** The trees a combination is read in. `b` marks an element with a brand. */
export function trees(brand: string, others: readonly string[], attrs: Record<string, string>, attr = "data-df-brand"): { name: string; chain: El[] }[] {
  const b = (name: string, more: Record<string, string> = {}): El => ({ attrs: { [attr]: name, ...more } });
  const m = (more: Record<string, string> = attrs): El => ({ attrs: more });
  const entries = Object.entries(attrs);
  const half = Object.fromEntries(entries.slice(0, Math.ceil(entries.length / 2)));
  const rest = Object.fromEntries(entries.slice(Math.ceil(entries.length / 2)));
  return [
    { name: "the brand and the modes on the root", chain: [b(brand, attrs)] },
    { name: "the brand on the root, the modes on a section", chain: [b(brand), m()] },
    { name: "the modes on the root, the brand on a section", chain: [m(), b(brand)] },
    { name: "a brand section with a mode section inside", chain: [m({}), b(brand), m()] },
    { name: "a brand section with the modes itself", chain: [m({}), b(brand, attrs)] },
    { name: "the modes split over the brand section", chain: [m(half), b(brand), m(rest)] },
    { name: "the page outside", chain: [m({}), m()] },
    ...others.flatMap((o) => [
      { name: `${o} beside it`, chain: [m({}), b(o), m()] },
      { name: `${o} inside it`, chain: [b(brand), b(o)] },
      { name: `${o} inside it, the modes on ${o}`, chain: [b(brand), b(o, attrs)] },
      { name: `${o} inside it, a mode section inside ${o}`, chain: [b(brand), b(o), m()] },
      { name: `a mode section of it, ${o} inside`, chain: [b(brand), m(), b(o)] },
      { name: `it inside ${o}`, chain: [b(o), b(brand), m()] },
      { name: `it inside ${o} inside it`, chain: [b(brand), b(o), b(brand), m()] },
      { name: `${o} inside it inside ${o}`, chain: [b(o), b(brand), b(o), m()] },
    ]),
  ];
}

export interface Compared {
  wrong: string[];
  /** The variables whose value the fresh build changes inside the brand. */
  differs: Set<string>;
  seen: number;
}
/** Where the page after the call disagrees with the fresh build. */
export async function compare(theme: R, brand: string, seeds: R, o: { config?: R; files?: Record<string, string>; limit?: number } = {}): Promise<Compared> {
  const files = o.files ?? (await filesOf(theme, o.config));
  const mod = await loadModule(files);
  const data = mod["data"] as R;
  const patch = (mod["retheme"] as (s: R, o: R) => { css: string })(seeds, { brand }).css;
  const fresh = await filesOf({ ...theme, brands: { ...theme["brands"], [brand]: written(theme["brands"][brand], seeds) } }, o.config);
  const before = parseSheets(tokensOf(files["theme.css"]!));
  const after = parseSheets(tokensOf(files["theme.css"]!), patch);
  const wanted = parseSheets(tokensOf(fresh["theme.css"]!));
  const names = Object.values(data["tokens"] as R).map((t) => t["variable"] as string);
  const others = ["default", ...Object.keys(data["brands"] as R).filter((b) => b !== brand)];
  const out: Compared = { wrong: [], differs: new Set(), seen: 0 };
  let list = combos(data["modes"]);
  if (o.limit !== undefined && list.length > o.limit) list = list.filter((_, i) => i % Math.ceil(list.length / o.limit!) === 0);
  for (const c of list)
    for (const t of trees(brand, others, c.attrs)) {
      const env = { media: c.media };
      const [old, got, want] = [resolve(before, t.chain, env), resolve(after, t.chain, env), resolve(wanted, t.chain, env)];
      for (const n of names) {
        out.seen++;
        if (!agree(old.get(n), want.get(n))) out.differs.add(n);
        if (!agree(got.get(n), want.get(n))) out.wrong.push(`${c.name} / ${t.name}: ${n} is ${got.get(n)}, the build has ${want.get(n)} (before: ${old.get(n)})`);
      }
    }
  return out;
}
