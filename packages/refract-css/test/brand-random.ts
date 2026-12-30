// Random brands (theme-fixtures/random-theme.ts), each against a build of the child theme it stands for, `{ extends: theme, ...brand }`: on the page, by both routes, and in the model. For brand-random.test.ts.
import type { Core, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { randomAlike, randomBrands } from "@theme-registry/theme-fixtures/random-theme";
import { css } from "../src/index.ts";
import { combos } from "./brand-oracle.ts";
import type { R } from "./brand-oracle.ts";
import { parseSheets, resolve } from "./cascade.ts";
import type { El, Sheet } from "./cascade.ts";
import { alike, Refused } from "./retheme-random.ts";

interface Built { sheet: Sheet; model: ThemeModel; core: Core; entries: ReadonlyMap<string, ValueEntry>; files: Record<string, string> }
export async function made(theme: R, config: R = {}): Promise<Built> {
  let read: { model: ThemeModel; core: Core } | undefined;
  const spy = { ...css, print: (model: ThemeModel, core: Core, ctx: never) => (model.scope === undefined && (read = { model, core }), css.print(model, core, ctx)) };
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: ["css"], ...config } as never, { adapters: { css: spy } } as never);
  const error = r.messages.find((m) => m.level === "error");
  if (error !== undefined) throw new Refused(`${error.code} ${error.path}: ${error.problem}`);
  const files = r.outputs["css"] as Record<string, string>;
  const sheet = parseSheets(files["theme.css"]!, ...Object.entries(files).filter(([f]) => f.startsWith("scopes/") && f.endsWith(".css")).map(([, t]) => t));
  return { files, ...read!, entries: new Map(read!.core.values(read!.model).map((e) => [e.path, e] as const)), sheet: { ...sheet, rules: sheet.rules.filter((r) => /^refract\.(tokens|scopes)/.test(r.layer ?? "")) } };
}
const textOf = (core: Core, v: R | undefined): string | undefined => (v?.["kind"] === "color" ? core.spell(v["value"], "oklch") : v?.["kind"] === "length" ? `${+Number(v["value"]).toFixed(4)}${v["unit"]}` : v?.["kind"] === "number" ? String(+Number(v["value"]).toFixed(6)) : v === undefined ? undefined : JSON.stringify(v));

/** The value `core.values()` says for a combination at a width, read by its own rule (width-modes.test.ts); undefined where no width entry holds. */
function saidAt(b: Built, path: string, values: R, width: number): R | undefined {
  const keys = (c: object = {}): number => (Object.entries(c).every(([m, v]) => values[m] === v) ? Object.keys(c).length : -1);
  const cell = Math.max(0, ...b.model.tokens.find((t) => t.path === path)!.overrides.map((o) => (o.condition.at === undefined ? keys(o.condition.mode) : 0)));
  return b.entries.get(path)!.when.filter((w) => w.condition.kind === "at" && (w.condition.min ?? 0) <= width && width < (w.condition.max ?? Infinity) && keys(w.combo) >= cell).reduce<R | undefined>((a, w) => (a === undefined || keys(w.combo) >= keys(a["combo"]) ? w : a), undefined)?.["value"] as R | undefined;
}

export interface Compared { seen: number; wrong: string[]; theme: R }
/** The routes a seed is read by: `both`, or one of them, turn about. */
export async function compareBrands(seed: number, both = false, random: typeof randomBrands | typeof randomAlike = randomBrands): Promise<Compared> {
  const { theme, brands } = random(seed);
  const widths = [0, ...Object.values(theme["breakpoints"] as Record<string, number>)];
  const names = Object.keys(brands);
  const own = await made(theme);
  const sides = new Map<string, Built>([["default", own]]);
  for (const n of names) sides.set(n, await made({ extends: { format: 2, ...theme }, ...brands[n] }));
  const info = own.model.context.modes;
  const list = combos(Object.fromEntries(Object.entries(info).map(([m, i]) => [m, { attribute: own.core.modeAttributeName(m, { prefix: "df" }), values: i.kind === "values" ? [...i.values] : [true, false], ...(m === "theme" && { bind: { dark: "(prefers-color-scheme: dark)" } }) }])));
  const step = Math.max(1, Math.ceil(list.length / 4));
  const cases = [{ name: "no attribute", attrs: {} as Record<string, string>, media: [] as string[] }, ...list.filter((_, i) => (i + seed) % step === 0)];
  const other = list[list.length - 1]!.attrs;
  const out: Compared = { seen: 0, wrong: [], theme: { ...theme, brands } };
  const variables = own.model.tokens.flatMap((t) => { const v = own.core.variableName(t.path, { prefix: "df" }); return [[t.path, v], [`${t.path}, its px`, `${v}-px`]] as [string, string][]; });
  for (const route of both ? ["mode", "island"] : [seed % 2 === 0 ? "mode" : "island"]) {
    const page = await made({ ...theme, brands }, route === "island" ? { brands: "island" } : {}).catch((err: unknown) => {
      throw new Error(`the child themes build, and the theme with the brands is refused (${route}): ${String(err)}`); // not a Refused: it is a fault
    });
    for (const c of cases) {
      const e = Object.entries(c.attrs);
      const [x, y] = [Object.fromEntries(e.slice(0, 1)), Object.fromEntries(e.slice(1))];
      const b = (name: string, attrs: R = {}): El => ({ attrs: { "data-df-brand": name, ...attrs } });
      const el = (attrs: Record<string, string> = {}): El => ({ attrs });
      const inBrand = names.flatMap((n, i): [string, El[]][] => [
        [n, [b(n, c.attrs)]], [n, [el(c.attrs), b(n)]], [n, [el(), b(n), el(c.attrs)]], [n, [el(), b(n, x), el(y)]], [n, [b(n), el(other), el(c.attrs)]],
        ...(route === "island" ? [] : [[n, [b(names[1 - i] ?? "default"), b(n), el(c.attrs)]], ["default", [b(n), b("default"), el(c.attrs)]], ["default", [el(c.attrs), b(n), b("default")]]] as [string, El[]][]),
      ]);
      const trees: [string, El[]][] = [["default", [el(c.attrs)]], ["default", [el(other), el(c.attrs)]], ...inBrand];
      for (const width of widths)
        for (const [side, chain] of trees) {
          const env = { media: c.media, width };
          const [have, want] = [resolve(page.sheet, chain, env), resolve(sides.get(side)!.sheet, chain.map(({ attrs: { "data-df-brand": _, ...attrs } }) => ({ attrs })), env)];
          for (const [p, v] of variables) {
            if (!want.has(v) && !have.has(v)) continue;
            out.seen++;
            if (!alike(have.get(v), want.get(v))) out.wrong.push(`${p} (${route} ${side}, ${c.name}, ${width}px, ${JSON.stringify(chain.map((q) => q.attrs))}): ${have.get(v)}, a child theme has ${want.get(v)}`);
          }
        }
    }
    if (route === "island") continue;
    // the model: every full combination, at every width
    const fulls = Object.entries(info).reduce<R[]>((all, [m, i]) => all.flatMap((q) => (i.kind === "values" ? i.values : [true, false]).map((v) => ({ ...q, [m]: v }))), [{}]);
    for (const [side, plain] of sides)
      for (const values of fulls)
        for (const width of widths)
          for (const { path } of own.model.tokens) {
            out.seen++;
            const at = { ...values, brand: side };
            const want = textOf(plain.core, plain.core.valueAt(plain.model, path, values, { width }) as R | undefined);
            const have = textOf(page.core, page.core.valueAt(page.model, path, at, { width }) as R | undefined);
            if (!alike(have, want)) out.wrong.push(`${path} (${side}, ${JSON.stringify(values)}, ${width}px): core.valueAt says ${have}, a child theme has ${want}`);
            const said = textOf(page.core, saidAt(page, path, at, width));
            if (said !== undefined && !alike(said, want)) out.wrong.push(`${path} (${side}, ${JSON.stringify(values)}, ${width}px): core.values() says ${said}, a child theme has ${want}`);
          }
  }
  return out;
}
