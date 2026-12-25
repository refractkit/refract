// Step 265 round 1 (M1.T9.S33, the review's M1-M4): a token's own breakpoint values (`at`) under combinations of modes. Truth tables read `getComputedStyle(...).getPropertyValue("--acme-gutter")` per width and combination
// in three engines, against values written out by hand from the cascade rule (ADR 0001 decision 3 / the `Override` doc: the combination first, then a single mode whatever its width, then the top-level `at`, then the base;
// the narrower width wins). Cases: a token on two modes (density, and a theme bound to the OS) with the attributes on one element, split across html and div, and from the OS; a brand and a mode; an island's later window.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { ENGINES, withPage } from "../src/index.ts";
import type { Page } from "../src/index.ts";
import { pageOf } from "../src/worked.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const VAR = "--acme-gutter";
const WIDTHS = [600, 800, 1100];

async function files(theme: R, themes?: R[]): Promise<Record<string, string>> {
  const r = await build(theme as never, { prefix: "acme", adapters: ["css"], ...(themes && { themes }) } as never, { adapters: { css }, ...(themes && { theme: "main" }) } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.outputs["css"] as Record<string, string>;
}

interface Case {
  w: number;
  os?: "light" | "dark";
  html?: string;
  /** The attributes of a `section` around the div: where a test puts an island's scope element. */
  sec?: string;
  div?: string;
  want: string;
}
/** One page per engine; each case sets the attributes, the width and the OS scheme, then reads the variable on the div. */
async function wrong(engine: (typeof ENGINES)[number], sheet: string, cases: Case[], variable = VAR, body = (c: Case) => (c.sec === undefined ? `<div id="t" ${c.div ?? ""}></div>` : `<section ${c.sec}><div id="t" ${c.div ?? ""}></div></section>`)): Promise<string[]> {
  return withPage(engine, pageOf(sheet, ""), async (page: Page) => {
    const bad: string[] = [];
    for (const c of cases) {
      await page.setViewportSize({ width: c.w, height: 600 });
      await page.emulateMedia({ colorScheme: c.os ?? "light" });
      await page.evaluate(([html, inner]) => {
        const root = document.documentElement;
        for (const a of [...root.attributes]) if (a.name.startsWith("data-")) root.removeAttribute(a.name);
        for (const pair of html!.split(" ").filter(Boolean)) { const [k, v] = pair.split("="); root.setAttribute(k!, v!); }
        document.body.innerHTML = inner!;
      }, [c.html ?? "", body(c)] as [string, string]);
      const got = await page.evaluate(([v]) => getComputedStyle(document.getElementById("t")!).getPropertyValue(v!).trim(), [variable] as [string]);
      if (got !== c.want) bad.push(`${c.w}px ${c.os ?? "light"} html[${c.html ?? ""}] section[${c.sec ?? ""}] div[${c.div ?? ""}] ${variable}: want ${c.want}, got ${got}`);
    }
    return bad;
  });
}

// ---- a token on two modes ----
const twoModes = (): R => ({
  format: 2,
  breakpoints: { md: 768, lg: 1024 },
  modes: { density: ["comfortable", "compact"], theme: { values: ["light", "dark"], default: "light", bind: { dark: "(prefers-color-scheme: dark)" } } },
  layout: {
    gutters: {
      base: 16,
      at: { md: 24 },
      modes: { density: { compact: { base: 8, at: { lg: 12 } } }, theme: { dark: { base: 18, at: { md: 20 }, modes: { density: { compact: { base: 9, at: { md: 13 } } } } } } },
    },
  },
});
/** The cascade by hand: compact+dark (13 from md), compact (12 from lg), dark (20 from md), else the default (24 from md). */
const wantTwo = (density: string, theme: string, w: number): string =>
  `${density === "compact" && theme === "dark" ? (w >= 768 ? 13 : 9) : density === "compact" ? (w >= 1024 ? 12 : 8) : theme === "dark" ? (w >= 768 ? 20 : 18) : w >= 768 ? 24 : 16}px`;

const twoCases = (): Case[] => {
  const out: Case[] = [];
  for (const w of WIDTHS)
    for (const density of ["comfortable", "compact"])
      for (const theme of ["light", "dark"]) {
        const a = `data-acme-density=${density}`, b = `data-acme-theme=${theme}`;
        const want = wantTwo(density, theme, w);
        out.push({ w, html: `${a} ${b}`, want }); // both on one element
        out.push({ w, html: a, div: b, want }); // density outside, theme inside
        out.push({ w, html: b, div: a, want }); // theme outside, density inside
        out.push({ w, div: `${a} ${b}`, want }); // both on the inner element
      }
  for (const w of WIDTHS)
    for (const density of ["comfortable", "compact"]) {
      out.push({ w, os: "dark", html: `data-acme-density=${density}`, want: wantTwo(density, "dark", w) }); // the OS says dark
      out.push({ w, os: "dark", div: `data-acme-density=${density}`, want: wantTwo(density, "dark", w) });
      out.push({ w, os: "light", div: `data-acme-density=${density}`, want: wantTwo(density, "light", w) });
      out.push({ w, os: "dark", html: `data-acme-density=${density} data-acme-theme=light`, want: wantTwo(density, "light", w) }); // an attribute beats the OS
    }
  for (const w of WIDTHS) {
    out.push({ w, want: wantTwo("comfortable", "light", w) });
    out.push({ w, os: "dark", want: wantTwo("comfortable", "dark", w) });
  }
  return out;
};

// ---- a brand and a mode ----
const withBrand = (): R => ({
  format: 2,
  breakpoints: { md: 768, lg: 1024 },
  modes: { density: ["comfortable", "compact"] },
  layout: { gutters: { base: 16, at: { md: 24 }, modes: { density: { compact: { base: 8, at: { lg: 12 } } } } } },
  brands: { roomy: { layout: { gutters: { base: 20, at: { md: 32 } } } } },
});
/** The brand roomy writes the plain gutter (20, 32 from md); the density cell it leaves alone is the parent's, whatever the brand: compact is 8, 12 from lg. */
const wantBrand = (brand: string, density: string, w: number): string =>
  `${density === "compact" ? (w >= 1024 ? 12 : 8) : brand === "roomy" ? (w >= 768 ? 32 : 20) : w >= 768 ? 24 : 16}px`;
const brandCases = (): Case[] => {
  const out: Case[] = [];
  for (const w of WIDTHS)
    for (const brand of ["default", "roomy"])
      for (const density of ["comfortable", "compact"]) {
        const a = `data-acme-brand=${brand}`, b = `data-acme-density=${density}`;
        const want = wantBrand(brand, density, w);
        out.push({ w, html: `${a} ${b}`, want });
        out.push({ w, html: a, div: b, want });
        out.push({ w, html: b, div: a, want });
      }
  return out;
};

// ---- an island's later window ----
const parent = (): R => ({
  format: 2,
  breakpoints: { md: 768, lg: 1024 },
  modes: { density: ["comfortable", "compact"] },
  layout: { gutters: { base: 16, at: { md: 24 }, modes: { density: { compact: { base: 8, at: { lg: 12 } } } } } },
});
const child = (): R => ({ format: 2, extends: parent(), layout: { gutters: { base: 20, at: { md: 32 }, modes: { density: { compact: { base: 9 } } } } } });
/** Inside the island: its own 20 (32 from md); its compact cell is 9, and keeps the parent's width-written 12 from lg. */
const wantIsland = (density: string, w: number): string => `${density === "compact" ? (w >= 1024 ? 12 : 9) : w >= 768 ? 32 : 20}px`;

// ---- an island on a token of two modes ----
const islandParent = (): R => ({
  format: 2,
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  modes: { density: ["comfortable", "compact"], theme: { values: ["light", "dark"], default: "light", bind: { dark: "(prefers-color-scheme: dark)" } } },
  layout: {
    gutters: { base: 16, at: { md: 24 }, modes: { density: { compact: { base: 8, at: { lg: 12 } } }, theme: { dark: { base: 18, at: { md: 20 }, modes: { density: { compact: { base: 9, at: { md: 13 } } } } } } } },
  },
});
const islandChild = (): R => ({
  format: 2,
  extends: islandParent(),
  layout: { gutters: { base: 40, at: { sm: 41, lg: 44 }, modes: { theme: { dark: { base: 50, modes: { density: { compact: { at: { lg: 60 } } } } } } } } },
});
/** The island merges the parent's table with its own: 40 (41 from sm, 24 from md, 44 from lg); compact 8 (12 from lg); dark 50 (20 from md); compact+dark 9 (13 from md, 60 from lg). */
const wantIslandTwo = (density: string, theme: string, w: number): string =>
  `${density === "compact" && theme === "dark" ? (w >= 1024 ? 60 : w >= 768 ? 13 : 9) : density === "compact" ? (w >= 1024 ? 12 : 8) : theme === "dark" ? (w >= 768 ? 20 : 50) : w >= 1024 ? 44 : w >= 768 ? 24 : w >= 640 ? 41 : 40}px`;

// ---- a window that reads another token ----
const refsTheme = (): R => ({
  format: 2,
  breakpoints: { md: 768, lg: 1024 },
  modes: { density: ["comfortable", "compact"], theme: { values: ["light", "dark"], default: "light", bind: { dark: "(prefers-color-scheme: dark)" } } },
  layout: {
    spacing: { sm: 4, lg: { base: 40, modes: { density: { compact: { base: 30, at: { lg: 31 } } } } }, xl: 64 },
    gutters: { base: 16, at: { md: { ref: "layout.spacing.lg" } }, modes: { theme: { dark: { base: { ref: "layout.spacing.sm" }, at: { lg: { ref: "layout.spacing.xl" } } } } } },
  },
});
/** The gutter: 16, spacing.lg from md (the density's: 40, compact 30, 31 from lg); dark: spacing.sm (4), spacing.xl (64) from lg. */
const wantRefs = (density: string, theme: string, w: number): string => {
  const lg = density === "compact" ? (w >= 1024 ? 31 : 30) : 40;
  return `${theme === "dark" ? (w >= 1024 ? 64 : 4) : w >= 768 ? lg : 16}px`;
};

describe.each(ENGINES)("a token's breakpoint values under combinations of modes, %s", (engine) => {
  it("two modes (density, and a theme bound to the OS): every width and combination, attributes on one element and split", async () => {
    const f = await files(twoModes());
    expect(await wrong(engine, f["theme.css"]!, twoCases())).toEqual([]);
  });
  it("a brand and a mode", async () => {
    const f = await files(withBrand());
    expect(await wrong(engine, f["theme.css"]!, brandCases())).toEqual([]);
  });
  it("an island: its own windows, and the parent's earlier window where the island writes none", async () => {
    const f = await files(parent(), [{ name: "main", theme: parent() }, { name: "roomy", theme: child(), route: "island" }]);
    const sheet = `${f["theme.css"]}\n${f["scopes/roomy.css"]}`;
    const cases: Case[] = [];
    for (const w of WIDTHS) {
      for (const density of ["comfortable", "compact"]) {
        const b = `data-acme-density=${density}`;
        cases.push({ w, div: `data-acme-brand=roomy ${b}`, want: wantIsland(density, w) });
        cases.push({ w, html: b, div: "data-acme-brand=roomy", want: wantIsland(density, w) });
      }
      cases.push({ w, div: "data-acme-brand=roomy", want: wantIsland("comfortable", w) });
      cases.push({ w, want: wantTwoParent("comfortable", w) }); // outside the island: the parent
    }
    expect(await wrong(engine, sheet, cases)).toEqual([]);
  });
  it("an island on a token of two modes, the mode attribute on an element inside the island: every width and combination (M1)", async () => {
    const f = await files(islandParent(), [{ name: "main", theme: islandParent() }, { name: "roomy", theme: islandChild(), route: "island" }]);
    const sheet = `${f["theme.css"]}\n${f["scopes/roomy.css"]}`;
    const cases: Case[] = [];
    for (const w of [500, 700, 800, 1100])
      for (const density of ["comfortable", "compact"])
        for (const theme of ["light", "dark"]) {
          const a = `data-acme-density=${density}`, b = `data-acme-theme=${theme}`;
          const want = wantIslandTwo(density, theme, w);
          const island = "data-acme-brand=roomy";
          cases.push({ w, sec: island, div: `${a} ${b}`, want }); // both on the element inside the island
          cases.push({ w, sec: `${island} ${a}`, div: b, want }); // one on the island, one inside
          cases.push({ w, sec: `${island} ${b}`, div: a, want });
          cases.push({ w, html: a, sec: island, div: b, want }); // one outside the island, one inside
          cases.push({ w, html: b, sec: island, div: a, want });
          cases.push({ w, html: `${a} ${b}`, sec: island, want }); // both outside
          cases.push({ w, sec: `${island} ${a} ${b}`, want }); // both on the island
        }
    for (const w of [500, 700, 800, 1100])
      for (const density of ["comfortable", "compact"]) {
        cases.push({ w, os: "dark", sec: "data-acme-brand=roomy", div: `data-acme-density=${density}`, want: wantIslandTwo(density, "dark", w) }); // the OS says dark
        cases.push({ w, os: "light", sec: "data-acme-brand=roomy", div: `data-acme-density=${density}`, want: wantIslandTwo(density, "light", w) });
      }
    expect(await wrong(engine, sheet, cases)).toEqual([]);
  });
  it("a window that reads another token by var(): the mode attribute on an inner element says its own (M2)", async () => {
    const f = await files(refsTheme());
    const cases: Case[] = [];
    for (const w of [500, 800, 1100])
      for (const density of ["comfortable", "compact"])
        for (const theme of ["light", "dark"]) {
          const a = `data-acme-density=${density}`, b = `data-acme-theme=${theme}`;
          const want = wantRefs(density, theme, w);
          cases.push({ w, html: `${a} ${b}`, want });
          cases.push({ w, html: a, div: b, want });
          cases.push({ w, html: b, div: a, want });
          cases.push({ w, div: `${a} ${b}`, want });
        }
    for (const w of [500, 800, 1100])
      for (const density of ["comfortable", "compact"]) {
        cases.push({ w, os: "dark", div: `data-acme-density=${density}`, want: wantRefs(density, "dark", w) });
        cases.push({ w, os: "dark", html: `data-acme-density=${density}`, want: wantRefs(density, "dark", w) });
      }
    expect(await wrong(engine, f["theme.css"]!, cases)).toEqual([]);
    // the same with the window on a token that has no table of its own on the mode: only the density attribute inside decides
    const g = await files({ format: 2, breakpoints: { md: 768 }, modes: { density: ["comfortable", "compact"] }, layout: { spacing: { lg: { base: 40, modes: { density: { compact: { base: 30 } } } } }, sizes: { box: { base: 100, at: { md: { ref: "layout.spacing.lg" } } } } } });
    const box: Case[] = [];
    for (const w of [500, 800])
      for (const density of ["comfortable", "compact"]) box.push({ w, div: `data-acme-density=${density}`, want: `${w >= 768 ? (density === "compact" ? 30 : 40) : 100}px` });
    expect(await wrong(engine, g["theme.css"]!, box, "--acme-sizes-box")).toEqual([]);
  });
});
const wantTwoParent = (density: string, w: number): string => `${density === "compact" ? (w >= 1024 ? 12 : 8) : w >= 768 ? 24 : 16}px`;
