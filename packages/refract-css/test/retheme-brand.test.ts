// Step 135c (Q857, ADR 0003 decision 9): `retheme`'s base is always the root theme, at the default brand. The derivation data of a theme with brand-mode brands names no mode it does not define (the generated `brand` mode is in none of `modes`,
// `tokens[].dep`, `tokens[].text`, `resolved[].cells[].modes`), and `retheme` of every colour seed gives the same rules as for the theme without the brands, then the rules that keep each brand's own values: it prints no brand toggle.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { loadModule } from "./load-module.ts";
import { textsOf } from "@theme-registry/theme-fixtures/token-text";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const worked = async (): Promise<R> => ((await import(pathToFileURL(golden("theme", "theme.ts")).href)) as R)["default"] as R;
const BRANDS = { a: { colors: { violet: { base: "oklch(58% 0.19 150)" }, focus: { base: { ref: "colors.blue.400" }, modes: { theme: { dark: { ref: "colors.blue.300" } } } } } }, b: { colors: { red: { base: "oklch(55% 0.2 340)" } } } };
const filesOf = async (theme: R): Promise<Record<string, string>> => {
  const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.outputs["css"] as Record<string, string>;
};
const SEEDS: R = {
  neutral: { colors: { neutral: { base: "oklch(51% 0.02 200)" } } },
  violet: { colors: { violet: { base: "oklch(56% 0.16 200)" } } },
  red: { colors: { red: { base: "oklch(60% 0.2 20)" } } },
  white: { colors: { white: "#fafafa" } },
  blue: { colors: { blue: { base: "oklch(60% 0.15 100)" } } },
  "violet and blue": { colors: { violet: { base: "oklch(56% 0.16 200)" }, blue: { base: "oklch(60% 0.15 100)" } } },
};

describe("the derivation data of a theme with brand-mode brands", () => {
  it("names no mode that `modes` does not define, anywhere", async () => {
    const m = await loadModule(await filesOf({ ...(await worked()), brands: BRANDS }));
    const data = m["data"] as R;
    const known = new Set(Object.keys(data.modes));
    expect(known.has("brand")).toBe(false);
    const named = new Set<string>();
    for (const t of Object.values<R>(data.tokens)) {
      for (const d of t.dep as string[]) named.add(d);
      for (const v of textsOf(t)) expect(v).not.toContain("-brand-");
    }
    for (const r of Object.values<R>(data.resolved)) for (const c of r.cells as R[]) for (const k of Object.keys(c.modes ?? {})) named.add(k);
    expect([...named].filter((x) => !known.has(x))).toEqual([]);
    expect(named.size).toBeGreaterThan(0);
  });
});

describe.each([":root", ".x"])("retheme(seeds, { selector: %s }) on a theme with brand-mode brands", (selector) => {
  it.each(Object.keys(SEEDS))("%s: the rules of the theme without the brands (the base is the root theme), then the brands'", async (name) => {
    const plain = await loadModule(await filesOf(await worked()));
    const branded = await loadModule(await filesOf({ ...(await worked()), brands: BRANDS }));
    const full = (branded["retheme"] as (s: R, o: R) => { css: string })(SEEDS[name], { selector }).css;
    const b = (plain["retheme"] as (s: R, o: R) => { css: string })(SEEDS[name], { selector }).css;
    // the rules of the theme without the brands come first, as they are (under a selector, its own rule is in the layer of its own, `part`); what follows is for elements with a brand (each brand keeps its own values), and no value holds a brand toggle
    const inner = b.slice(b.indexOf("\n") + 1, b.lastIndexOf("\n}"));
    const rules = inner.split("\n\n");
    const layerOf = (name: string): string => new RegExp(`@layer refract\\.scopes\\.runtime\\.${name} \\{\\n([\\s\\S]*?)\\n\\}\\n`).exec(full)?.[1] ?? "";
    expect(full).toMatch(/^@layer [^;{]*;\n@layer /);
    expect(rules[0]).toContain(`${selector} {`);
    if (selector === ":root") expect(layerOf("page").startsWith(inner)).toBe(true);
    else {
      expect(layerOf("part").startsWith(rules[0]!)).toBe(true);
      expect(layerOf("inner").startsWith(rules.slice(1).join("\n\n"))).toBe(true);
    }
    expect(full).toContain("[data-df-brand]");
    expect(full.match(/--[a-z]+-brand-/)).toBeNull();
  });
});
