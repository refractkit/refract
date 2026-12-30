// M1.T4.S11 part 2, item 3 (ADR 0003 open point 15, decision 7): the worked example's island file `scopes/blue.css` loaded before and after `theme.css` (and before and after a `retheme` sheet), identical computed values in three engines. The layer statement
// is the first thing in every file, so the cascade order of the layers is fixed by whichever file loads first, whatever the order of the rest. The oracle is the model of the island as its own root theme (`extends` the parent with the brand's changes).
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { golden } from "@theme-registry/theme-fixtures";
import { built } from "../src/fixture.ts";
import { deltaE, parseComputed } from "../src/colour.ts";
import type { Sheet } from "../src/fixture.ts";
import { ENGINES, withPage } from "../src/index.ts";
import { colourProbes, inForce, modesIn } from "../src/sections.ts";
import type { Attrs } from "../src/sections.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (f: string): Promise<R> => ((await import(pathToFileURL(golden("theme", f)).href)) as R)["default"] as R;

async function files(): Promise<{ css: string; island: string; module: string; parent: Sheet; blue: Sheet }> {
  const theme = await load("theme.ts"), blue = await load("brand-blue.ts");
  const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: blue, route: "island" }], adapters: ["css"] } as never, { adapters: { css }, theme: "diffract" } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const f = r.outputs["css"] as Record<string, string>;
  return { css: f["theme.css"]!, island: f["scopes/blue.css"]!, module: f["derivations.js"]!, parent: await built(theme, "df"), blue: await built({ format: 2, extends: theme, colors: blue["colors"] }, "df") };
}

interface Sec {
  name: string;
  chain: Attrs[];
  island: boolean;
}
const BLUE = { brand: "blue" };
const SECS: Sec[] = [
  { name: "plain", chain: [{}], island: false },
  { name: "island", chain: [BLUE], island: true },
  { name: "island > dark", chain: [BLUE, { theme: "dark" }], island: true },
  { name: "dark > island", chain: [{ theme: "dark" }, BLUE], island: true },
  { name: "island > danger > lg", chain: [BLUE, { tone: "danger" }, { size: "lg" }], island: true },
  { name: "island and dark on one element", chain: [{ brand: "blue", theme: "dark" }], island: true },
];
const VARIANTS = [
  { name: "theme.css, then the island", links: ["theme.css", "blue.css"], retheme: "none" },
  { name: "the island, then theme.css", links: ["blue.css", "theme.css"], retheme: "none" },
  { name: "theme.css, the island, then a retheme sheet on the root", links: ["theme.css", "blue.css"], retheme: "root" },
  { name: "the island, theme.css, then a retheme sheet on the root", links: ["blue.css", "theme.css"], retheme: "root" },
] as const;
const SEEDS = { colors: { violet: { base: "oklch(56% 0.16 200)" } } };

describe.each(ENGINES)("the island file before and after theme.css, %s", (engine) => {
  it("every colour token of every section computes the same in the four loads; without the retheme sheet it equals the model (the island as its own root theme)", async () => {
    const f = await files();
    const dir = mkdtempSync(join(tmpdir(), "refract-island-"));
    writeFileSync(join(dir, "theme.css"), f.css);
    writeFileSync(join(dir, "blue.css"), f.island);
    writeFileSync(join(dir, "derivations.js"), f.module);
    const probes = colourProbes(f.parent);
    const names = (m: string): string => f.parent.core.modeAttributeName(m, { prefix: "df" });
    const markup = SECS.map((s) => `${s.chain.map((a) => `<div ${Object.entries(a).map(([m, v]) => `${names(m)}="${v}"`).join(" ")}>`).join("")}<i data-sec="${s.name}"></i>${"</div>".repeat(s.chain.length)}`).join("");
    const reads: string[][][] = [];
    for (const v of VARIANTS) {
      writeFileSync(join(dir, `${v.links.join("-")}-${v.retheme}.html`), `<!doctype html><html><head><meta charset="utf-8">${v.links.map((l) => `<link rel="stylesheet" href="${l}">`).join("")}<style>*{transition:none!important}</style></head><body>${markup}<script type="module">import * as m from "./derivations.js"; ${v.retheme === "root" ? `m.retheme.apply(document, ${JSON.stringify(SEEDS)});` : ""} window.ready = true;</script></body></html>`);
      for (const scheme of ["light", "dark"] as const)
        reads.push(await withPage(engine, { dir, entry: `${v.links.join("-")}-${v.retheme}.html` }, async (page) => {
          await page.waitForFunction(() => (window as unknown as { ready?: boolean }).ready === true);
          return page.evaluate(([secs, vars]) => (secs as string[]).map((n) => (vars as string[]).map((x) => {
            const el = document.querySelector(`[data-sec="${n}"]`) as HTMLElement;
            el.style.setProperty("background-color", `var(${x})`);
            const r = getComputedStyle(el).getPropertyValue("background-color");
            el.style.removeProperty("background-color");
            return r;
          })), [SECS.map((s) => s.name), probes.map((p) => p.variable)] as const);
        }, { colorScheme: scheme }));
    }
    // the two orders agree, with and without the retheme sheet, in both OS schemes (reads are variant x scheme)
    for (const sc of [0, 1]) {
      expect(reads[1 * 2 + sc], `no retheme, ${sc ? "dark" : "light"}: island first vs theme first`).toEqual(reads[0 * 2 + sc]);
      expect(reads[3 * 2 + sc], `retheme, ${sc ? "dark" : "light"}: island first vs theme first`).toEqual(reads[2 * 2 + sc]);
      // the retheme sheet is not vacuous: it moved the plain section's violet tree
      expect(reads[2 * 2 + sc]![0], "plain").not.toEqual(reads[0 * 2 + sc]![0]);
    }
    // the model is the oracle without the retheme sheet: the parent for a plain section, the island as its own root theme where the island is in force
    const bad: string[] = [];
    for (const sc of [0, 1]) {
      const os = { scheme: sc ? "dark" : "light", contrast: "no-preference" } as const;
      SECS.forEach((sec, si) => {
        const combo = inForce(f.parent, os, {}, sec.chain);
        const sheet = sec.island ? f.blue : f.parent;
        probes.forEach((p, i) => {
          const want = sheet.core.spell(sheet.core.entryAt(sheet.model, p.path, modesIn(sheet.model, { ...combo, brand: "default" }))!.value!, "oklch");
          const got = reads[sc]![si]![i]!;
          if (deltaE(parseComputed(got), parseComputed(want)) >= 0.05) bad.push(`${sec.name} (${os.scheme}) ${p.path}: ${got} vs the model ${want}`);
        });
      });
    }
    expect(bad.slice(0, 10)).toEqual([]);
    expect(SECS.filter((s) => s.island).length).toBeGreaterThanOrEqual(4);
  });
});

/** The page of the island and theme files with a retheme sheet on the root; `swap` puts `refract.scopes.runtime` after the islands' layers in the statement (the mutation). */
async function underRetheme(engine: (typeof ENGINES)[number], f: Awaited<ReturnType<typeof files>>, swap: boolean, scheme: "light" | "dark"): Promise<string[][]> {
  const dir = mkdtempSync(join(tmpdir(), "refract-island-rt-"));
  const statement = (t: string): string => (swap ? t.replace(/refract\.scopes\.runtime,(\s+)refract\.scopes\.d1/, "refract.scopes.d1,$1refract.scopes.runtime") : t);
  writeFileSync(join(dir, "theme.css"), statement(f.css));
  writeFileSync(join(dir, "blue.css"), statement(f.island));
  writeFileSync(join(dir, "derivations.js"), f.module);
  const names = (m: string): string => f.parent.core.modeAttributeName(m, { prefix: "df" });
  const markup = SECS.map((s) => `${s.chain.map((a) => `<div ${Object.entries(a).map(([m, v]) => `${names(m)}="${v}"`).join(" ")}>`).join("")}<i data-sec="${s.name}"></i>${"</div>".repeat(s.chain.length)}`).join("");
  writeFileSync(join(dir, "p.html"), `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="theme.css"><link rel="stylesheet" href="blue.css"><style>*{transition:none!important}</style></head><body>${markup}<script type="module">import * as m from "./derivations.js"; m.retheme.apply(document, ${JSON.stringify(SEEDS)}); window.ready = true;</script></body></html>`);
  const probes = colourProbes(f.parent);
  return withPage(engine, { dir, entry: "p.html" }, async (page) => {
    await page.waitForFunction(() => (window as unknown as { ready?: boolean }).ready === true);
    return page.evaluate(([secs, vars]) => (secs as string[]).map((n) => (vars as string[]).map((x) => {
      const el = document.querySelector(`[data-sec="${n}"]`) as HTMLElement;
      el.style.setProperty("background-color", `var(${x})`);
      const r = getComputedStyle(el).getPropertyValue("background-color");
      el.style.removeProperty("background-color");
      return r;
    })), [SECS.map((s) => s.name), probes.map((p) => p.variable)] as const);
  }, { colorScheme: scheme });
}

describe.each(ENGINES)("the island wins inside it under a root retheme (Q850), %s", (engine) => {
  it("every token the island re-declares keeps the island's model value; a swapped layer order is caught", async () => {
    const f = await files();
    const probes = colourProbes(f.parent);
    /** Per section, the probes the island re-declares (its model differs from the parent's for the modes in force), against the model of the island as its own root theme. */
    const check = async (swap: boolean): Promise<{ bad: string[]; owned: number }> => {
      const bad: string[] = [];
      let owned = 0;
      for (const scheme of ["light", "dark"] as const) {
        const reads = await underRetheme(engine, f, swap, scheme);
        const os = { scheme, contrast: "no-preference" } as const;
        SECS.forEach((sec, si) => {
          if (!sec.island) return;
          const combo = inForce(f.parent, os, {}, sec.chain);
          probes.forEach((p, i) => {
            const at = (s: Sheet): string => s.core.spell(s.core.entryAt(s.model, p.path, modesIn(s.model, { ...combo, brand: "default" }))!.value!, "oklch");
            const island = at(f.blue), parent = at(f.parent);
            if (deltaE(parseComputed(island), parseComputed(parent)) < 0.5) return; // not the island's: the retheme may move it
            owned++;
            const d = deltaE(parseComputed(reads[si]![i]!), parseComputed(island));
            if (d >= 0.05) bad.push(`${sec.name} (${scheme}) ${p.path}: ${reads[si]![i]} vs the island's model ${island} (${d.toFixed(2)})`);
          });
        });
      }
      return { bad, owned };
    };
    const ok = await check(false);
    expect(ok.owned, "the island re-declares tokens in these sections").toBeGreaterThan(20);
    expect(ok.bad).toEqual([]);
    const mutated = await check(true);
    // with the runtime layer after the islands' the retheme wins inside the island: the check must see it
    expect(mutated.bad.length, `mismatches with the layers swapped, of ${mutated.owned} island tokens`).toBeGreaterThan(0);
  });
});
