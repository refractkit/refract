// M1.T4.S11 part 2, items 1 and 2 (ADR 0003 decision 9 and open point 10; P1 step 11 fixture 4): a runtime scope on the real `retheme.apply`. The worked example with two brand-mode brands (`a` changes violet, `b` changes red), and a scope S (`[data-s]`) that
// `retheme.apply` gives two seeds (blue; no brand changes it). Sections: S alone, a mode inside S, S and a mode on one element, S inside a toned card, S inside a brand, a brand inside S (the known limit), under a light and a dark OS.
// The oracle is the model: S's value is the model of S as its own root theme (`extends` the parent with the seeds), the brand's the parent's model under the brand in force. Per section: how many colour tokens equal S's, how many the brand's, how many neither.
import { pathToFileURL } from "node:url";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { built } from "../src/fixture.ts";
import type { Sheet } from "../src/fixture.ts";
import { deltaE, parseComputed } from "../src/colour.ts";
import { ENGINES, withPage } from "../src/index.ts";
import { colourProbes, inForce } from "../src/sections.ts";
import type { Attrs, Os } from "../src/sections.ts";
import { sheetsOf } from "../src/retheme.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const worked = async (): Promise<R> => ((await import(pathToFileURL(golden("theme", "theme.ts")).href)) as R)["default"] as R;
// S moves violet and blue, as fixture 4's did: violet is also a seed brand `a` changes (a contested seed), blue is read by the brand's `colors.focus` table. `retheme` computes every token at the default brand (Q857, reading A), so the brand-mode brand does not stop it.
const SEEDS = { colors: { violet: { base: "oklch(56% 0.16 200)" }, blue: { base: "oklch(60% 0.15 100)" } } };
// brand a also puts a table on `colors.focus` that reads blue steps (fixture 4's `colors.focus.ring`: blue.400, dark blue.300): a token S's blue moves and a brand re-declares
const BRANDS = { a: { colors: { violet: { base: "oklch(58% 0.19 150)" }, focus: { base: { ref: "colors.blue.400" }, modes: { theme: { dark: { ref: "colors.blue.300" } } } } } }, b: { colors: { red: { base: "oklch(55% 0.2 340)" } } } };

interface Level {
  attrs: Attrs;
  s?: true;
}
interface Sec {
  name: string;
  chain: Level[];
  /** The sections that must show S: every token equals S's model. */
  must: boolean;
}
const A = { brand: "a" }, B = { brand: "b" }, DARK = { theme: "dark" }, S = { attrs: {}, s: true } as Level;
const L = (attrs: Attrs): Level => ({ attrs });
const SECS: Sec[] = [
  { name: "S alone", chain: [S], must: true },
  { name: "S > dark", chain: [S, L(DARK)], must: true },
  { name: "S > danger", chain: [S, L({ tone: "danger" })], must: true },
  { name: "S > dark > sm", chain: [S, L(DARK), L({ size: "sm" })], must: true },
  { name: "S > lg > danger > dark", chain: [S, L({ size: "lg" }), L({ tone: "danger" }), L(DARK)], must: true },
  { name: "S and dark on one element", chain: [{ attrs: DARK, s: true }], must: true },
  { name: "a toned card > S", chain: [L({ tone: "danger" }), S], must: true },
  { name: "dark > S", chain: [L(DARK), S], must: true },
  { name: "a > S", chain: [L(A), S], must: true },
  { name: "a > S > dark", chain: [L(A), S, L(DARK)], must: true },
  // the brand inside S: the known limit (counts are recorded, not asserted to be 0)
  { name: "S > a", chain: [S, L(A)], must: false },
  { name: "S > a > dark", chain: [S, L(A), L(DARK)], must: false },
  { name: "S > b > danger", chain: [S, L(B), L({ tone: "danger" })], must: false },
  { name: "S > a > lg", chain: [S, L(A), L({ size: "lg" })], must: false },
  // outside every S: the scope leaks nowhere
  { name: "no S", chain: [L({})], must: false },
  { name: "no S > dark", chain: [L(DARK)], must: false },
  { name: "no S > a > danger", chain: [L(A), L({ tone: "danger" })], must: false },
  { name: "no S > b > dark > lg", chain: [L(B), L(DARK), L({ size: "lg" })], must: false },
];

export interface Count {
  name: string;
  os: string;
  tokens: number;
  equalS: number;
  equalBrand: number;
  neither: string[];
  /** The `neither` tokens whose value is the brand's table read over S's moved seeds (the model of S built on top of the brand's own seeds and tables). */
  explained: string[];
  /** Tokens S and the brand give the same value, which tell nothing. */
  same: number;
  /** For `no S`: tokens that differ from the parent. */
  wrongForPlain: number;
  /** For a brand inside S: the tokens read, those both S moved and the brand re-declares (contested), and those that are not what reading A says. */
  inside: number;
  contested: number;
  wrongInside: string[];
}

const near = (x: string, y: string): boolean => deltaE(parseComputed(x), parseComputed(y)) < 0.5;
const OSES: Os[] = [{ scheme: "light", contrast: "no-preference" }, { scheme: "dark", contrast: "no-preference" }];

async function setup(): Promise<{ dir: string; parent: Sheet; scoped: Sheet; over: Record<string, Sheet>; overSeeds: Record<string, Sheet>; probes: ReturnType<typeof colourProbes> }> {
  const base = await worked();
  const withBrands = { ...base, brands: BRANDS };
  const files = await sheetsOf(withBrands);
  const parent = await built(withBrands, "df");
  const scoped = await built({ format: 2, extends: base, ...SEEDS }, "df");
  // S read on top of a brand's own tables (the brand's table over S's moved seeds): the one value a brand's block can show that is neither S's nor the brand's
  const over: Record<string, Sheet> = {};
  for (const [b, brand] of Object.entries(BRANDS)) over[b] = await built({ format: 2, extends: base, colors: { ...(brand as R).colors, ...SEEDS.colors } }, "df");
  // and S's own mode tables (default brand) read over the brand's re-declared seeds: S's mode block inside the brand is pinned to the default brand, so it reads the brand's variables
  const overSeeds: Record<string, Sheet> = {};
  for (const [b, brand] of Object.entries(BRANDS)) overSeeds[b] = await built({ format: 2, extends: base, colors: { ...SEEDS.colors, ...Object.fromEntries(Object.entries((brand as R).colors).filter(([, v]) => (v as R).modes === undefined)) } }, "df");
  const dir = mkdtempSync(join(tmpdir(), "refract-scopes-"));
  writeFileSync(join(dir, "theme.css"), files.css);
  writeFileSync(join(dir, "derivations.js"), files.module);
  return { dir, parent, scoped, over, overSeeds, probes: colourProbes(parent) };
}
const attrName = (s: Sheet, m: string): string => s.core.modeAttributeName(m, { prefix: "df" });
function html(parent: Sheet, secs: Sec[]): string {
  const body = secs.map((sec) => `${sec.chain.map((l, i) => `<div data-lvl="${sec.name}:${i}" ${l.s ? "data-s " : ""}${Object.entries(l.attrs).map(([m, v]) => `${attrName(parent, m)}="${v}"`).join(" ")}>`).join("")}<i data-sec="${sec.name}"></i>${"</div>".repeat(sec.chain.length)}`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="theme.css"><style>*{transition:none!important}</style></head><body>${body}<script type="module">import * as m from "./derivations.js"; window.rt = m; document.querySelectorAll("[data-s]").forEach((e) => m.retheme.apply(e, ${JSON.stringify(SEEDS)})); window.ready = true;</script></body></html>`;
}

async function count(engine: (typeof ENGINES)[number]): Promise<Count[]> {
  const { dir, parent, scoped, over, overSeeds, probes } = await setup();
  writeFileSync(join(dir, "index.html"), html(parent, SECS));
  const out: Count[] = [];
  for (const os of OSES) {
    const got = await withPage(engine, { dir }, async (page) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      await page.reload();
      await page.waitForFunction(() => (window as unknown as { ready?: boolean }).ready === true, undefined, { timeout: 5000 }).catch((e: Error) => { throw new Error(`the page did not get ready: ${errors.join("; ")} ${e.message}`); });
      return page.evaluate(([names, vars]) => (names as string[]).map((n) => {
        const el = document.querySelector(`[data-sec="${n}"]`) as HTMLElement;
        return (vars as string[]).map((v) => {
          el.style.setProperty("background-color", `var(${v})`);
          const r = getComputedStyle(el).getPropertyValue("background-color");
          el.style.removeProperty("background-color");
          return r;
        });
      }), [SECS.map((s) => s.name), probes.map((p) => p.variable)] as const);
    }, { colorScheme: os.scheme });
    SECS.forEach((sec, si) => {
      const chain = sec.chain.map((l) => l.attrs);
      const combo = inForce(parent, os, {}, chain);
      const sCombo = { ...combo, brand: "default" };
      const c: Count = { name: sec.name, os: os.scheme, tokens: probes.length, equalS: 0, equalBrand: 0, neither: [], explained: [], same: 0, wrongForPlain: 0, inside: 0, contested: 0, wrongInside: [] };
      probes.forEach((p, i) => {
        const engineValue = got[si]![i]!;
        const brandText = parent.core.spell(parent.core.entryAt(parent.model, p.path, combo)!.value!, "oklch");
        // S's expectation: S as its own root theme at the default brand, also with a brand outside S (reading A: S's base is the root theme, so S replaces the outer brand's values, the brand's tables included)
        const sText = scoped.core.spell(scoped.core.entryAt(scoped.model, p.path, sCombo)!.value!, "oklch");
        if (!sec.chain.some((l) => l.s)) {
          if (!near(engineValue, brandText)) c.wrongForPlain++;
          return;
        }
        // a brand inside S (reading A of the records): a brand's block re-declares every token that varies by brand (any brand changes it), each at that brand's value on the element inside S, so those tokens show the brand's value and the rest S's;
        // the one other value is a brand table that reads a variable S moved (the table over S's seeds)
        const brandIn = sec.chain.findIndex((l) => l.attrs["brand"] !== undefined) > sec.chain.findIndex((l) => l.s);
        if (brandIn && sec.chain.some((l) => l.s)) {
          const at = (br: string): string => parent.core.spell(parent.core.entryAt(parent.model, p.path, { ...combo, brand: br })!.value!, "oklch");
          const varies = Object.keys(BRANDS).some((br) => !near(at(br), at("default")));
          c.inside++;
          if (varies && !near(sText, at("default"))) c.contested++;
          const brandName = sec.chain.map((l) => l.attrs["brand"]).find((x) => x !== undefined) as string;
          const tableOverS = over[brandName]!.core.spell(over[brandName]!.core.entryAt(over[brandName]!.model, p.path, { ...sCombo, brand: "default" })!.value!, "oklch");
          const seedsOverS = overSeeds[brandName]!.core.spell(overSeeds[brandName]!.core.entryAt(overSeeds[brandName]!.model, p.path, { ...sCombo, brand: "default" })!.value!, "oklch");
          if (varies && !near(engineValue, brandText) && ((near(engineValue, tableOverS) && !near(tableOverS, brandText)) || (near(engineValue, seedsOverS) && !near(seedsOverS, brandText)))) c.explained.push(p.path);
          else {
            const want = varies ? brandText : sText;
            if (!near(engineValue, want)) c.wrongInside.push(`${p.path}: ${engineValue} vs ${want}`);
          }
        }
        const isS = near(engineValue, sText), isB = near(engineValue, brandText);
        if (near(sText, brandText)) c.same++;
        else if (isS) c.equalS++;
        else if (isB) c.equalBrand++;
        else {
          c.neither.push(p.path);
        }
        if (near(sText, brandText) && !isS) c.neither.push(p.path);
      });
      out.push(c);
    });
  }
  return out;
}

describe.each(ENGINES)("a runtime scope on the real retheme.apply, %s", (engine) => {
  it("the sections that must show S show S in every token (0 wrong), light and dark OS; outside S nothing moves; the brand-inside-S counts are the known limit", async () => {
    const counts = await count(engine);
    const bad: string[] = [];
    for (const c of counts) {
      const sec = SECS.find((s) => s.name === c.name)!;
      if (sec.must && (c.equalS !== c.tokens - c.same || c.neither.length > 0)) bad.push(`${c.name} (${c.os}): ${c.equalS} of ${c.tokens - c.same} show S, ${c.equalBrand} the brand's, neither: ${c.neither.join(", ")}`);
      if (c.name.startsWith("no S") && c.wrongForPlain > 0) bad.push(`no S (${c.os}): ${c.wrongForPlain} tokens differ from the parent`);
    }
    expect(bad).toEqual([]);
    expect(counts.length).toBe(SECS.length * 2);
    // a brand inside S, reading A: the brand's block wins the tokens it re-declares, S shows in the rest; every token matches, and the contested tokens (S moved it and the brand re-declares it) are counted, identical in the three engines
    const limit = counts.filter((c) => /^S > [ab]/.test(c.name));
    expect(limit.flatMap((c) => c.wrongInside.map((w) => `${c.name} (${c.os}): ${w}`))).toEqual([]);
    expect(limit.every((c) => c.inside === c.tokens)).toBe(true);
    // the records' limit, as the sheet prints it: the brand's table over S's moved blue (`colors.focus`, brand a only), and S's violet lost to the brand block that re-declares it (the contested tokens)
    expect(limit.map((c) => [c.name, c.os, c.explained])).toEqual(["light", "dark"].flatMap((os) => [["S > a", os, ["colors.focus"]], ["S > a > dark", os, ["colors.focus"]], ["S > b > danger", os, []], ["S > a > lg", os, ["colors.focus"]]]));
    expect(limit.map((c) => [c.name, c.os, c.contested])).toEqual(["light", "dark"].flatMap((os) => ["S > a", "S > a > dark", "S > b > danger", "S > a > lg"].map((n) => [n, os, CONTESTED[n]!])));
    // a brand outside S (`a > S`), reading A: S's base is the root theme at the default brand, so S shows in every token, the brand's `colors.focus` table included (the outer brand is replaced inside S)
    for (const c of counts.filter((x) => x.name.startsWith("a > S"))) expect([c.name, c.os, c.neither], "a > S").toEqual([c.name, c.os, []]);
  });
});
const CONTESTED: Record<string, number> = { "S > a": 28, "S > a > dark": 28, "S > b > danger": 20, "S > a > lg": 28 }; // tokens S moved (violet tree, what reads it) that a brand block re-declares at its own value
