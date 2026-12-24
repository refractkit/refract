// Step 252 (M1.T9.S25, Q1376): a mode's blocks hold only what a change of that mode can reach. Computed values, three engines: a theme with pruned tokens (equal table values, aliases of them, a contrast pick that coincides at build time),
// every nesting of two attributes on a chain of three, against the model's own resolved value (`core.entryAt` under the nearest value of each mode), for the main sheet and for an island file that leans on the main sheet's blocks.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { contrast, ref } from "@theme-registry/refract";
import { css } from "@theme-registry/refract-css";
import { built } from "../src/fixture.ts";
import type { Sheet } from "../src/fixture.ts";
import { ENGINES, withPage } from "../src/index.ts";
import { pageOf } from "../src/worked.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const two = (v: string): R => ({ base: v, modes: { palette: { pastel: v } } });
const parent = (): R => ({
  format: 2,
  modes: { palette: ["standard", "pastel"], theme: ["light", "dark"] },
  colors: {
    white: "#ffffff",
    black: "#000000",
    edge: ["#336699", "#2a5580"],
    on: contrast("colors.edge", [ref("colors.white"), ref("colors.black")]), // white on both sides: leaves the theme blocks
    label: ref("colors.on"),
    label2: ref("colors.label"), // a second hop
    tint: two("#101010"),
    tintAlias: ref("colors.tint"),
    pal: { base: "#202020", modes: { palette: { pastel: "#e0e0e0" } } },
    palAlias: ref("colors.pal"),
    mixed: { base: ref("colors.pal"), modes: { theme: { dark: "#ffffff" } } },
  },
});
const child = (): R => ({ format: 2, extends: parent(), colors: { edge: ["#003366", "#ffee88"], tint: { modes: { palette: { pastel: "#fefefe" } } } } });

type Attrs = Record<string, string>;
const SETTINGS: Attrs[] = [{ theme: "dark" }, { theme: "light" }, { palette: "pastel" }, { palette: "standard" }, { theme: "dark", palette: "pastel" }];
const attrText = (a: Attrs): string => Object.entries(a).map(([k, v]) => `data-df-${k}="${v}"`).join(" ");
/** Every chain of `depth` settings as nested divs, each with an id naming its chain; the chain's own modes in force are the nearest of each. */
function nest(prefix: string, depth: number, chain: Attrs[] = []): { html: string; ids: [string, Attrs[]][] } {
  if (depth === 0) return { html: "", ids: [] };
  let html = "";
  const ids: [string, Attrs[]][] = [];
  SETTINGS.forEach((s, i) => {
    const c = [...chain, s], id = `${prefix}${c.map((_, j) => SETTINGS.indexOf(c[j]!)).join("-")}`;
    const inner = nest(prefix, depth - 1, c);
    html += `<div id="${id}" ${attrText(s)}>${inner.html}</div>`;
    ids.push([id, c], ...inner.ids);
    void i;
  });
  return { html, ids };
}
const force = (chain: Attrs[]): Attrs => Object.assign({}, ...chain) as Attrs; // the nearest value of each mode is the last one written

async function mismatches(sheet: Sheet, sheets: string[], body: string, ids: [string, Attrs[]][], paths: string[], engine: (typeof ENGINES)[number], inForce: (chain: Attrs[]) => Attrs): Promise<string[]> {
  const want = new Map(ids.map(([id, chain]) => [id, paths.map((p) => [sheet.core.variableName(p, { prefix: "df" }), sheet.core.spell(sheet.core.entryAt(sheet.model, p, inForce(chain))!.value!, "oklch")] as const)]));
  return withPage(engine, pageOf(sheets.join("\n"), body, "<style>*{transition:none!important}</style>"), (page) =>
    page.evaluate((rows) => {
      const bad: string[] = [];
      for (const [id, list] of rows as [string, [string, string][]][]) {
        const cs = getComputedStyle(document.getElementById(id)!);
        for (const [variable, lit] of list) { const got = cs.getPropertyValue(variable).replace(/\s+/g, " ").trim(); if (got !== lit) bad.push(`${id} ${variable}: engine ${got} vs model ${lit}`); }
      }
      return bad;
    }, [...want]),
  );
}

describe.each(ENGINES)("pruned blocks read the model's values, %s", (engine) => {
  it("the main sheet, every nesting of five settings three deep", async () => {
    const sheet = await built(parent(), "df");
    const { html, ids } = nest("m", 3);
    const paths = sheet.core.values(sheet.model).filter((e) => e.kind === "color").map((e) => e.path);
    expect(paths.length).toBeGreaterThan(8);
    expect(await mismatches(sheet, [sheet.css], html, ids, paths, engine, force)).toEqual([]);
  });
  it("an island file: inside [data-df-brand=blue], every nesting of the settings, against the island as its own root theme", async () => {
    const r = await build(parent() as never, { prefix: "df", themes: [{ name: "main", theme: parent() }, { name: "blue", theme: child(), route: "island" }], adapters: ["css"] } as never, { adapters: { css }, theme: "main" } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const f = r.outputs["css"] as Record<string, string>;
    const oracle = await built(child(), "df");
    const { html, ids } = nest("i", 3);
    const inside = `<div data-df-brand="blue">${html}</div>`;
    const paths = oracle.core.values(oracle.model).filter((e) => e.kind === "color").map((e) => e.path);
    expect(await mismatches(oracle, [f["theme.css"]!, f["scopes/blue.css"]!], inside, ids, paths, engine, force)).toEqual([]);
  });
});

// ---- retheme over a pruned sheet with a brand-mode brand on the page (round 2, B1 and B2): computed values against the seeds built into the theme ----
const brandTheme = (c: string): R => ({
  format: 2,
  modes: { palette: ["standard", "pastel"] },
  colors: { white: "#ffffff", black: "#000000", plain: "#123456", on: contrast("colors.plain", [ref("colors.white"), ref("colors.black")]), label: ref("colors.on"), red: "#cc0000", c: two(c), accent: ref("colors.c"), link: ref("colors.accent") },
  brands: { acme: { colors: { plain: "#221133", accent: ref("colors.red") } } },
});
const SEED_CASES: [string, R, (c: string, plain: string) => R][] = [
  ["a seed under the brand-varying token (c)", { colors: { c: "#abcdef" } }, (c) => brandTheme(c)],
  ["a seed whose dependents coincide across brands (plain)", { colors: { plain: "#ffee88" } }, (_c, plain) => ({ ...brandTheme("#222222"), colors: { ...brandTheme("#222222")["colors"], plain } })],
];
const CHAINS: Attrs[][] = [[{}], [{ brand: "acme" }], [{ brand: "acme" }, { palette: "pastel" }], [{ palette: "standard" }, { brand: "acme" }], [{ brand: "acme" }, { palette: "standard" }, { palette: "pastel" }], [{ palette: "pastel" }]];

describe.each(ENGINES)("retheme with a brand-mode brand over a pruned sheet reads the seeds built into the theme, %s", (engine) => {
  it.each(SEED_CASES)("%s", async (_name, seeds, oracleTheme) => {
    const sheet = await built(brandTheme("#222222"), "df");
    const dir = mkdtempSync(join(tmpdir(), "bt252-"));
    writeFileSync(join(dir, "package.json"), '{"type":"module"}');
    const r = await build(brandTheme("#222222") as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    writeFileSync(join(dir, "derivations.js"), (r.outputs["css"] as Record<string, string>)["derivations.js"]!);
    const mod = (await import(pathToFileURL(join(dir, "derivations.js")).href)) as { retheme: (s: R) => { css: string } };
    const patch = mod.retheme(seeds).css;
    const oracle = await built(oracleTheme("#abcdef", "#ffee88"), "df");
    const paths = ["colors.plain", "colors.on", "colors.label", "colors.accent", "colors.link"];
    const ids: [string, Attrs[]][] = CHAINS.map((c, i) => [`r${i}`, c]);
    const body = ids.map(([id, chain]) => chain.reduceRight((inner, a) => `<div ${attrText(a)}>${inner}</div>`, `<p id="${id}"></p>`)).join("");
    const want = new Map(ids.map(([id, chain]) => [id, paths.map((p) => [oracle.core.variableName(p, { prefix: "df" }), oracle.core.spell(oracle.core.entryAt(oracle.model, p, { palette: "standard", brand: "default", ...force(chain) })!.value!, "oklch")] as const)]));
    const bad = await withPage(engine, pageOf(`${sheet.css}\n${patch}`, body, "<style>*{transition:none!important}</style>"), (page) =>
      page.evaluate((rows) => {
        const out: string[] = [];
        for (const [id, list] of rows as [string, [string, string][]][]) {
          const cs = getComputedStyle(document.getElementById(id)!);
          for (const [variable, lit] of list) { const got = cs.getPropertyValue(variable).replace(/\s+/g, " ").trim(); if (got !== lit) out.push(`${id} ${variable}: engine ${got} vs seeds-built-in ${lit}`); }
        }
        return out;
      }, [...want]),
    );
    expect(bad).toEqual([]);
  });
});
