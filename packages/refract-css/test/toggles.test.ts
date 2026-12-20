// 130b item 4 (moved to refract-css by 130c: it launches no browser): the toggle lines match Q825 (ADR 0003 decision 4): every mode of the theme's registry prints `--<prefix>-<mode>-<value>: initial | var(--_,)`, one per value, at the root and in each of its own blocks, whatever its value count and
// `flip`, whether or not a token reads it; a generated mode (`brand`) prints them only where a declaration reads them. This replaces Q810's "for every mode a printed token varies by" and the plan line's old "print only when read".
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { defineAdapter } from "@theme-registry/refract/adapter";
import type { ThemeModel } from "@theme-registry/refract/adapter";
import { css } from "../src/index.ts";
import { golden } from "@theme-registry/theme-fixtures";

/** The worked example built with the css adapter, its model kept (the theme's call is the last). */
async function worked(): Promise<{ css: string; model: ThemeModel }> {
  const theme = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as Record<string, unknown>;
  let model: ThemeModel | undefined;
  const spy = defineAdapter({ ...css, print: (m, core, ctx) => ((model = m), css.print(m, core, ctx)) });
  const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css: spy } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return { css: (r.outputs["css"]?.["theme.css"] ?? "") as string, model: model! };
}
/** The registry's modes that list values, in registry order. */
const valueModes = (m: ThemeModel): [string, { values: string[]; default: string }][] =>
  Object.entries(m.context.modes).flatMap(([name, info]) => (info.kind === "values" ? [[name, { values: [...info.values], default: info.default }] as [string, { values: string[]; default: string }]] : []));

/** The tokens layer's rules by selector, each as its declarations in order (the binding rule inside @media included under its own selector). */
function rulesOf(sheet: string): Map<string, string[][]> {
  const out = new Map<string, string[][]>();
  postcss.parse(sheet).walkRules((r) => {
    if (r.parent?.type === "atrule" && (r.parent as postcss.AtRule).name === "keyframes") return;
    const decls = r.nodes.filter((n): n is postcss.Declaration => n.type === "decl").map((d) => `${d.prop}: ${d.value}`);
    out.set(r.selector, [...(out.get(r.selector) ?? []), decls]);
  });
  return out;
}
const toggles = (decls: string[], prefix: string, mode: string): string[] => decls.filter((d) => d.startsWith(`--${prefix}-${mode}-`) && /: (initial|var\(--_,\))$/.test(d)); // a toggle line only: `--df-sizes-control-md` is a layout.sizes token (Q1013)

describe("Q825 on the worked example (every registry mode, whatever a token reads)", () => {
  it("the root and every block of a mode print one toggle line per value of that mode: the block's own value initial, the others var(--_,)", async () => {
    const w = await worked();
    const rules = rulesOf(w.css);
    const modes = valueModes(w.model);
    expect(modes.map(([m]) => m)).toEqual(["theme", "tone", "size"]);
    const root = rules.get(":root")![0]!;
    for (const [mode, info] of modes) {
      const line = (v: string, on: string): string => `--df-${mode}-${v}: ${v === on ? "initial" : "var(--_,)"}`;
      // the root: at the mode's default
      expect(toggles(root, "df", mode), `:root ${mode}`).toEqual(info.values.map((v) => line(v, info.default)));
      for (const value of info.values) {
        const block = rules.get(`[data-df-${mode}="${value}"]`);
        expect(block, `${mode}=${value} has a block`).toBeDefined();
        expect(toggles(block![0]!, "df", mode), `${mode}=${value}`).toEqual(info.values.map((v) => line(v, value)));
      }
    }
  });
  it("the @media bound block repeats the bound value's toggle lines (theme: dark initial, light var(--_,)), as the dark block does", async () => {
    const w = await worked();
    const bound = rulesOf(w.css).get(":root:not(:where([data-df-theme]))");
    expect(bound, "the binding rule").toBeDefined();
    expect(toggles(bound![0]!, "df", "theme")).toEqual(["--df-theme-light: var(--_,)", "--df-theme-dark: initial"]);
    expect(bound![0]).toEqual(rulesOf(w.css).get('[data-df-theme="dark"]')![0]);
  });
  it("a mode prints no other mode's toggle lines in its blocks", async () => {
    const w = await worked();
    const rules = rulesOf(w.css);
    for (const mode of ["theme", "tone", "size"])
      for (const other of ["theme", "tone", "size"].filter((m) => m !== mode))
        for (const [selector, [decls]] of rules) if (selector.startsWith(`[data-df-${mode}=`)) expect(toggles(decls!, "df", other), `${selector}`).toEqual([]);
  });
});

describe("Q825 on themes with modes no token reads, and the generated one", () => {
  const files = async (theme: Record<string, unknown>, themes: Record<string, unknown>[]): Promise<Record<string, string>> => {
    const r = await build(theme as never, { prefix: "df", themes, adapters: ["css"] } as never, { adapters: { css }, theme: String(themes[0]!["name"]) } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    return (r.outputs["css"] ?? {}) as Record<string, string>;
  };
  it("a mode with one value, a flip: false mode and an on/off mode print their lines although no token varies by them", async () => {
    const t = { format: 2, modes: { theme: ["light", "dark"], solo: ["only"], still: { values: ["a", "b"], flip: false }, dense: [true] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, plain: "#336699" } };
    const sheet = (await files(t, [{ name: "main", theme: t }]))["theme.css"]!;
    const root = rulesOf(sheet).get(":root")![0]!;
    expect(toggles(root, "df", "solo")).toEqual(["--df-solo-only: initial"]);
    expect(toggles(root, "df", "still")).toEqual(["--df-still-a: initial", "--df-still-b: var(--_,)"]);
    expect(toggles(root, "df", "dense")).toEqual(["--df-dense-on: var(--_,)", "--df-dense-off: initial"]);
  });
  it("the generated brand mode prints its lines only where a declaration reads them", async () => {
    const t = { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } } };
    const brand = (route: string): Record<string, unknown> => ({ name: "acme", theme: { format: 2, extends: t, colors: { ink: { base: "#222222", modes: { theme: { dark: "#dddddd" } } } } }, route });
    expect((await files(t, [{ name: "main", theme: t }, brand("island")]))["theme.css"]).not.toContain("--df-brand-");
    expect((await files(t, [{ name: "main", theme: t }, brand("mode")]))["theme.css"]).toMatch(/--df-brand-\w+: /);
  });
  it("the worked example's brand island changes nothing in theme.css (goal 6): its toggle lines are the same with and without it", async () => {
    const theme = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as Record<string, unknown>;
    const blue = (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default;
    const alone = (await files(theme, [{ name: "diffract", theme }]))["theme.css"]!;
    const withIsland = (await files(theme, [{ name: "diffract", theme }, { name: "blue", theme: blue, route: "island" }]))["theme.css"]!;
    expect(withIsland).toBe(alone);
  });
});
