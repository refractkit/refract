// M1.T4.S11 part 2, items 1 and 2 (ADR 0003 decision 9 and open point 10; P1 step 11 fixture 4): a runtime scope on the real `retheme.apply`. The worked example with two brand-mode brands (`a` changes violet, `b` changes red), and a scope S (`[data-s]`) that
// `retheme.apply` gives two seeds (blue; no brand changes it). Sections: S alone, a mode inside S, S and a mode on one element, S inside a toned card, S inside a brand, a brand inside S, under a light and a dark OS.
// The oracle is the model: S's value is the model of S as its own root theme (`extends` the parent with the seeds), a brand's inside S the model of that brand written over S (a seed the brand sets keeps its value, every other one moves). Per section: how many colour tokens equal S's, how many the brand's, how many neither.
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
import { colourProbes, inForce, modesIn } from "../src/sections.ts";
import type { Attrs, Os } from "../src/sections.ts";
import { sheetsOf } from "../src/retheme.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const worked = async (): Promise<R> => ((await import(pathToFileURL(golden("theme", "theme.ts")).href)) as R)["default"] as R;
// S moves violet and blue, as fixture 4's did: violet is also a seed brand `a` changes (a contested seed), blue is read by the brand's `colors.focus` table. A brand keeps the seeds it writes itself and follows S in every other one.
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
  // a brand inside S: every token equals a build of the brand over S's seeds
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
  /** Tokens S and the brand give the same value, which tell nothing. */
  same: number;
  /** For `no S`: tokens that differ from the parent. */
  wrongForPlain: number;
  /** For a brand inside S: the tokens read, and those that are not what a build of the brand over S's seeds gives. */
  inside: number;
  wrongInside: string[];
}

const near = (x: string, y: string): boolean => deltaE(parseComputed(x), parseComputed(y)) < 0.5;
const OSES: Os[] = [{ scheme: "light", contrast: "no-preference" }, { scheme: "dark", contrast: "no-preference" }];

async function setup(): Promise<{ dir: string; parent: Sheet; scoped: Sheet; inBrand: Record<string, Sheet>; probes: ReturnType<typeof colourProbes> }> {
  const base = await worked();
  const withBrands = { ...base, brands: BRANDS };
  const files = await sheetsOf(withBrands);
  const parent = await built(withBrands, "df");
  const scoped = await built({ format: 2, extends: base, ...SEEDS }, "df");
  // a brand of a theme whose own seeds are S's
  const inBrand: Record<string, Sheet> = {};
  for (const [b, brand] of Object.entries(BRANDS)) inBrand[b] = await built({ format: 2, extends: { format: 2, extends: base, ...SEEDS }, ...brand }, "df");
  const dir = mkdtempSync(join(tmpdir(), "refract-scopes-"));
  writeFileSync(join(dir, "theme.css"), files.css);
  writeFileSync(join(dir, "derivations.js"), files.module);
  return { dir, parent, scoped, inBrand, probes: colourProbes(parent) };
}
const attrName = (s: Sheet, m: string): string => s.core.modeAttributeName(m, { prefix: "df" });
function html(parent: Sheet, secs: Sec[]): string {
  const body = secs.map((sec) => `${sec.chain.map((l, i) => `<div data-lvl="${sec.name}:${i}" ${l.s ? "data-s " : ""}${Object.entries(l.attrs).map(([m, v]) => `${attrName(parent, m)}="${v}"`).join(" ")}>`).join("")}<i data-sec="${sec.name}"></i>${"</div>".repeat(sec.chain.length)}`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="theme.css"><style>*{transition:none!important}</style></head><body>${body}<script type="module">import * as m from "./derivations.js"; window.rt = m; document.querySelectorAll("[data-s]").forEach((e) => m.retheme.apply(e, ${JSON.stringify(SEEDS)})); window.ready = true;</script></body></html>`;
}

async function count(engine: (typeof ENGINES)[number]): Promise<Count[]> {
  const { dir, parent, scoped, inBrand, probes } = await setup();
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
      const c: Count = { name: sec.name, os: os.scheme, tokens: probes.length, equalS: 0, equalBrand: 0, neither: [], same: 0, wrongForPlain: 0, inside: 0, wrongInside: [] };
      probes.forEach((p, i) => {
        const engineValue = got[si]![i]!;
        const brandText = parent.core.spell(parent.core.entryAt(parent.model, p.path, modesIn(parent.model, combo))!.value!, "oklch");
        // S's expectation: S as its own root theme at the default brand, also with a brand outside S (reading A: S's base is the root theme, so S replaces the outer brand's values, the brand's tables included)
        const sText = scoped.core.spell(scoped.core.entryAt(scoped.model, p.path, modesIn(scoped.model, sCombo))!.value!, "oklch");
        if (!sec.chain.some((l) => l.s)) {
          if (!near(engineValue, brandText)) c.wrongForPlain++;
          return;
        }
        // a brand inside S: a seed the brand writes keeps the brand's value, every other token follows S
        const inside = sec.chain.slice(sec.chain.findIndex((l) => l.s)).map((l) => l.attrs["brand"]).find((x) => x != null);
        if (inside != null) {
          c.inside++;
          const sheet = inBrand[inside]!;
          const want = sheet.core.spell(sheet.core.entryAt(sheet.model, p.path, modesIn(sheet.model, sCombo))!.value!, "oklch");
          if (!near(engineValue, want)) c.wrongInside.push(`${p.path}: ${engineValue} vs ${want}`);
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
  it("the sections that must show S show S in every token (0 wrong), light and dark OS; outside S nothing moves; a brand inside S shows a build of the brand over S", async () => {
    const counts = await count(engine);
    const bad: string[] = [];
    for (const c of counts) {
      const sec = SECS.find((s) => s.name === c.name)!;
      if (sec.must && (c.equalS !== c.tokens - c.same || c.neither.length > 0)) bad.push(`${c.name} (${c.os}): ${c.equalS} of ${c.tokens - c.same} show S, ${c.equalBrand} the brand's, neither: ${c.neither.join(", ")}`);
      if (c.name.startsWith("no S") && c.wrongForPlain > 0) bad.push(`no S (${c.os}): ${c.wrongForPlain} tokens differ from the parent`);
    }
    expect(bad).toEqual([]);
    expect(counts.length).toBe(SECS.length * 2);
    const inside = counts.filter((c) => /^S > [ab]/.test(c.name));
    expect(inside.length).toBe(8);
    expect(inside.every((c) => c.inside === c.tokens)).toBe(true);
    expect(inside.flatMap((c) => c.wrongInside.map((w) => `${c.name} (${c.os}): ${w}`))).toEqual([]);
    // a brand outside S (`a > S`), reading A: S's base is the root theme at the default brand, so S shows in every token, the brand's `colors.focus` table included (the outer brand is replaced inside S)
    for (const c of counts.filter((x) => x.name.startsWith("a > S"))) expect([c.name, c.os, c.neither], "a > S").toEqual([c.name, c.os, []]);
  });
});
