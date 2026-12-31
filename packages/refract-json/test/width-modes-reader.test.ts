// `theme.json` read the way the docs say: the function under "Read it from code" in docs/adapters/json.md, taken from the page itself, gives the value `core.valueAt` has for every token, at every breakpoint (just below, at
// and above it), under every combination of the modes. With `modes` off the file has the defaults only, and it is read there.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Core, ThemeModel } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { dtcgShape, slotValue } from "@refractkit/dtcg"; // eslint-disable-line no-restricted-imports -- the shapes the values are printed in
import { BRANDS_OF, FORMS_OF } from "@theme-registry/theme-fixtures/width-modes";
import { randomAlike, randomBrands } from "@theme-registry/theme-fixtures/random-theme";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Reader = (path: string, combo?: R, width?: number) => unknown;
const page = readFileSync(new URL("../../../docs/adapters/json.md", import.meta.url), "utf8");
const code = /```js\nimport theme from[^\n]*\n([\s\S]*?)\nconsole\.log/.exec(page)![1]!.replaceAll("export function", "function");
const readerOf = (theme: R): Reader => new Function("theme", `${code}\nreturn tokenAt;`)(theme) as Reader;

async function printed(theme: R, modes: boolean): Promise<{ data: R; model: ThemeModel; core: Core }> {
  let read: { model: ThemeModel; core: Core } | undefined;
  const spy = { ...json, print: (model: ThemeModel, core: Core, ctx: never) => ((read = { model, core }), json.print(model, core, ctx)) };
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: "json", modes }] } as never, { adapters: { json: spy } } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return { data: JSON.parse(r.outputs["json"]!["theme.json"] as string) as R, ...read! };
}
async function wrong(theme: R, modes: boolean): Promise<{ seen: number; bad: string[] }> {
  const { data, model, core } = await printed(theme, modes);
  const tokenAt = readerOf(data);
  const combos = Object.entries(modes ? (data["modes"] as R) : {}).reduce<R[]>((list, [m, info]) => list.flatMap((c) => info.values.map((v: unknown) => ({ ...c, [m]: v }))), [{}]);
  const defaults = Object.fromEntries(Object.entries(data["modes"] as R).map(([m, info]) => [m, info.default]));
  const widths = [0, ...model.context.breakpoints.flatMap((b) => [b.px - 1, b.px, b.px + 1])];
  const out = { seen: 0, bad: [] as string[] };
  for (const t of model.tokens.filter((x) => data["tokens"][x.path] !== undefined))
    for (const combo of combos)
      for (const width of widths) {
        const v = core.valueAt(model, t.path, { ...defaults, ...combo }, { width });
        const have = tokenAt(t.path, combo, width);
        if (v === undefined && typeof have === "string" && have.startsWith("var(")) continue;
        const want = v === undefined ? undefined : dtcgShape(core, slotValue(t, v, model.context.rootSize), undefined, t.kind);
        out.seen++;
        if (JSON.stringify(have) !== JSON.stringify(want)) out.bad.push(`${t.path} ${JSON.stringify(combo)} at ${width}: ${JSON.stringify(have)}, the token has ${JSON.stringify(want)}`);
      }
  return out;
}

describe("theme.json read by the function in the docs", () => {
  const themes: [string, R][] = Object.entries(FORMS_OF).flatMap(([n, t]): [string, R][] => {
    const brands = BRANDS_OF[n];
    return [[n, t], ...(brands === undefined ? [] : [[`${n}, with brands`, { ...t, brands }] as [string, R]])];
  });
  it.each(themes)("%s", { timeout: 60_000 }, async (_, theme) => {
    for (const modes of [true, false]) {
      const { seen, bad } = await wrong(theme, modes);
      expect(seen).toBeGreaterThan(0);
      expect([bad.length, bad.slice(0, 5)]).toEqual([0, []]);
    }
  });
  it.each([["every form", randomBrands], ["few colours", randomAlike]] as const)("random themes with random brands: %s", { timeout: 60_000 }, async (_, random) => {
    let read = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const { theme, brands } = random(seed);
      const raw = { ...theme, brands };
      // the build refuses a random theme now and then, for a reason brand-random.test.ts of the CSS adapter lists: there is no file to read
      const { messages } = await build(raw as never, { prefix: "df", adapters: ["json"] } as never, { adapters: { json } } as never);
      if (messages.some((m) => m.level === "error")) continue;
      read++;
      const { bad } = await wrong(raw, true);
      expect([seed, bad.length, bad.slice(0, 3)]).toEqual([seed, 0, []]);
    }
    expect(read).toBeGreaterThan(20);
  });
  it("a value for the mode's default value beside a width: an entry per combination; a plain mode value keeps the short list", async () => {
    const px = (value: number) => ({ value, unit: "px" });
    const sizes = { a: { base: 10, at: { md: 12 }, modes: { density: { roomy: 11 } } }, b: { base: 10, at: { md: 12 }, modes: { density: { compact: 8 } } } };
    const { data } = await printed({ modes: { density: ["roomy", "compact"] }, breakpoints: { md: 768 }, layout: { sizes } }, true);
    expect(data["tokens"]["layout.sizes.a"]).toEqual({
      value: px(11),
      responsive: [{ condition: { mode: { density: "roomy" }, at: { min: "md" } }, value: px(11) }, { condition: { mode: { density: "compact" }, at: { min: "md" } }, value: px(12) }],
      values: [{ value: px(10), in: [{ density: "compact" }] }],
    });
    expect(data["tokens"]["layout.sizes.b"]["responsive"]).toEqual([{ condition: { at: { min: "md" } }, value: px(12) }]);
  });
});
