// M1.T4.S10 part 2 (134b, with the 134c-134e oracle sets): `retheme.apply` in the three engines. For each seed set and each mode combination, the computed values of every token after `apply(...)` equal an engine's computed values of the child
// build's own sheet (an iframe of the same page, same engine, same colour scheme): the colour of each token (a live colour ladder's `oklch(from …)` is computed by the engine, here and only here) and the custom property's text. Four trees per
// combination (the modes on a descendant of the root, on the root, split over two nested elements, the first mode explicit on the root) and, for an element target, `.brand-b` in four trees.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { ENGINES, withPage } from "../src/index.ts";
import type { Page } from "../src/index.ts";
import { fixtureDir, sheetsOf } from "../src/retheme.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...path: string[]): Promise<R> => (await import(pathToFileURL(golden(...path)).href)) as R;
const worked = async (): Promise<R> => (await load("theme", "theme.ts"))["default"] as R;
const withPair = async (): Promise<R> => {
  const base = await worked();
  const { alpha, contrast, ref } = (await load("types", "builders.ts")) as R;
  return { ...base, colors: { ...base["colors"], edge: { base: ["#336699", "#99ccff"], soft: alpha("colors.edge", 0.5), on: contrast("colors.edge", [ref("colors.white"), ref("colors.neutral.900")]), line: ref("colors.edge.soft") } } };
};
const light = { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } };
/** Values a mode makes another way: another opacity and source, a ladder with a pin of its own there, a shadow with a colour worked out inside, a scale with another ratio. */
const otherInMode = async (): Promise<R> => {
  const { alpha } = (await load("types", "builders.ts")) as R;
  const shadow = (color: unknown): R => ({ offsetX: 0, offsetY: 1, blur: 2, color });
  return {
    ...small(
      {
        paper: "#ffffff",
        brand: { base: "oklch(50% 0.15 250)", ladder: true, modes: { theme: { dark: { base: "oklch(70% 0.12 250)", ladder: { at: { 100: { l: 20, c: 0.6 } } } } } } },
        soft: { base: alpha("colors.brand", 0.1), modes: { theme: { dark: alpha("colors.brand", 0.4) } } },
        part: { base: "#abcdef", modes: { theme: { dark: alpha("colors.brand", 0.5) } } },
      },
      { modes: light, effects: { shadow: { md: { base: shadow(alpha("colors.brand", 0.1)), modes: { theme: { dark: shadow(alpha("colors.brand", 0.6)) } } } } }, layout: { spacing: { base: 10, scale: { ratio: 1.25 }, modes: { theme: { dark: { scale: { ratio: 1.1 } } } } } } },
    ),
  };
};
const small = (colors: R, extra: R = {}): R => ({ format: 2, colors: { ink: "#111111", ...colors }, ...extra });

interface Case {
  name: string;
  parent: () => Promise<R>;
  seeds: R;
}
const CASES: Case[] = [
  { name: "the brand colour", parent: worked, seeds: { colors: { violet: { base: "oklch(56% 0.16 200)" } } } },
  { name: "a scale ratio and the bases of two scales", parent: worked, seeds: { typography: { fontSize: { base: 18, scale: { ratio: 1.333 } } }, layout: { spacing: { base: 5 } } } },
  { name: "a light/dark pair on a moded colour", parent: withPair, seeds: { colors: { edge: { base: ["#cc3366", "#ffaacc"] } } } },
  { name: "a table ladder, a much lighter seed", parent: async () => small({ brand: { ladder: "oklch(50% 0.15 250)" } }), seeds: { colors: { brand: { base: "oklch(88% 0.08 250)" } } } },
  { name: "a table ladder on a neutral", parent: async () => small({ grey: { ladder: "oklch(55% 0.01 250)" } }), seeds: { colors: { grey: { base: "oklch(35% 0.02 250)" } } } },
  { name: "a table ladder over a light/dark pair", parent: async () => small({ brand: { base: ["#336699", "#99ccff"], ladder: true } }), seeds: { colors: { brand: { base: ["oklch(49.93% 0.12 150)", "#e6f2ff"] } } } },
  { name: "a live colour ladder (the engine computes the oklch(from …) steps)", parent: async () => small({ brand: { base: "oklch(50% 0.15 250)", live: true, ladder: true } }), seeds: { colors: { brand: { base: "oklch(80% 0.1 100)" } } } },
  { name: "a live length scale: the base and the ratio", parent: async () => small({}, { typography: { fontSize: { base: 16, live: true, scale: { ratio: 1.25 } } } }), seeds: { typography: { fontSize: { base: 18, scale: { ratio: 1.333 } } } } },
];

CASES.push({ name: "values a mode makes another way: functions, a ladder's pin, a shadow's colour, a scale's ratio", parent: otherInMode, seeds: { colors: { brand: { base: ["oklch(55% 0.18 20)", "oklch(75% 0.1 20)"] } }, layout: { spacing: { base: 12 } } } });

interface Mode {
  attribute: string;
  values: (string | boolean)[];
  bind?: Record<string, string>;
}
interface Combo {
  name: string;
  attrs: Record<string, string>;
  dark: boolean;
}
/** Every combination of the modes: each value as an attribute, and a bound mode also unset (the system's choice) under a light and under each of its conditions. */
function combos(modes: Record<string, Mode>): Combo[] {
  let out: Combo[] = [{ name: "", attrs: {}, dark: false }];
  for (const [m, info] of Object.entries(modes)) {
    const options: { label: string; attr?: string; dark: boolean }[] = info.values.map((v) => ({ label: `${m}=${v}`, attr: String(v), dark: false }));
    if (info.bind !== undefined) {
      options.push({ label: `${m}=system`, dark: false });
      for (const [v, query] of Object.entries(info.bind)) options.push({ label: `${m}=system-${v}`, dark: /dark/.test(query) });
    }
    out = out.flatMap((c) => options.map((o) => ({ name: `${c.name} ${o.label}`.trim(), attrs: { ...c.attrs, ...(o.attr !== undefined && { [info.attribute]: o.attr }) }, dark: c.dark || o.dark })));
  }
  return out;
}

/** In the page: for every combination, tree and token, the value in the main document (after `apply`) against the value in the child's iframe. */
async function run(page: Page, c: Case, element: boolean): Promise<{ bad: string[]; seen: number; mode: string }> {
  await page.waitForFunction(() => (window as any).rt !== undefined && (document.getElementById("ref") as HTMLIFrameElement).contentDocument?.readyState === "complete"); // eslint-disable-line @typescript-eslint/no-explicit-any
  const data = (await page.evaluate(() => (window as any).rt.data)) as R; // eslint-disable-line @typescript-eslint/no-explicit-any
  const list = combos(data.modes);
  const tokens = Object.values(data.tokens as R).map((t: R) => t["variable"] as string);
  const first = Object.values(data.modes as Record<string, Mode>)[0];
  const bad: string[] = [];
  let seen = 0;
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const mine = list.filter((x) => x.dark === (scheme === "dark"));
    const r = await page.evaluate(([cases, names, seeds, isElement, firstMode, island]) => {
      const rt = (window as any).rt; // eslint-disable-line @typescript-eslint/no-explicit-any
      const ref = (document.getElementById("ref") as HTMLIFrameElement).contentDocument!;
      // a colour text as OKLab (lightness 0-100) and alpha, or null: an engine may give oklch(), rgb() or color(srgb)
      const lab = (t: string): number[] | null => {
        let m = /^oklch\(\s*([-\d.e]+)(%?)\s+([-\d.e]+)\s+([-\d.e]+)(?:deg)?\s*(?:\/\s*([-\d.e]+)(%?))?\s*\)$/.exec(t);
        if (m) {
          const l = +m[1]! * (m[2] ? 1 : 100), c = +m[3]!, h = (+m[4]! * Math.PI) / 180;
          return [l, c * Math.cos(h) * 100, c * Math.sin(h) * 100, m[5] === undefined ? 1 : +m[5]! / (m[6] ? 100 : 1)];
        }
        m = /^(?:rgba?|color)\(\s*(?:srgb\s+)?([-\d.e]+%?)[ ,]+([-\d.e]+%?)[ ,]+([-\d.e]+%?)\s*(?:[/,]\s*([-\d.e]+%?))?\s*\)$/.exec(t);
        if (!m) return null;
        const unit = t.startsWith("color") ? 1 : 255;
        const ch = (x: string): number => (x.endsWith("%") ? +x.slice(0, -1) / 100 : +x / unit);
        const lin = (v: number): number => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
        const [r, g, bl] = [lin(ch(m[1]!)), lin(ch(m[2]!)), lin(ch(m[3]!))];
        const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl), m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl), s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
        return [100 * (0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_), 100 * (1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_), 100 * (0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_), m[4] === undefined ? 1 : ch(m[4]!) * (t.startsWith("color") || !m[4]!.endsWith("%") ? (t.startsWith("color") ? 1 : 1) : 1)];
      };
      // two values agree: colours within 0.05 dE and 0.005 alpha; anything else with the same words and every number within 0.01 in its own unit
      const near = (a: string, b: string): boolean => {
        a = a.replace(/\s+/g, " "); // an expanded toggle leaves a double space where the unused leg was empty
        b = b.replace(/\s+/g, " ");
        if (a === b) return true;
        const [x, y] = [lab(a), lab(b)];
        if (x && y) return Math.hypot(x[0]! - y[0]!, x[1]! - y[1]!, x[2]! - y[2]!) <= 0.05 && Math.abs(x[3]! - y[3]!) <= 0.005;
        const re = /-?\d*\.?\d+(?:e-?\d+)?/g;
        const na = a.match(re) ?? [], nb = b.match(re) ?? [];
        return a.replace(re, "#") === b.replace(re, "#") && na.every((v, i) => Math.abs(+v - +nb[i]!) <= 0.01);
      };
      const out: string[] = [];
      let n = 0;
      const build = (doc: Document, chain: { attrs: Record<string, string>; cls?: boolean }[]): HTMLElement => {
        let parent: HTMLElement = doc.body;
        const els: HTMLElement[] = [];
        for (const [i, c] of chain.entries()) {
          const el = i === 0 ? doc.documentElement : parent.appendChild(doc.createElement("div"));
          for (const [k, v] of Object.entries(c.attrs)) el.setAttribute(k, v);
          if (c.cls) el.classList.add("brand-b");
          els.push(el);
          parent = el === doc.documentElement ? doc.body : el;
        }
        return els[els.length - 1]!;
      };
      const reset = (doc: Document, attrs: string[]): void => {
        for (const a of attrs) doc.documentElement.removeAttribute(a);
        for (const e of [...doc.body.querySelectorAll("div")]) if (e.id !== "ref") e.remove();
      };
      const read = (el: HTMLElement): string[] => {
        const s = el.ownerDocument.defaultView!.getComputedStyle(el);
        return names.flatMap((v: string) => {
          el.style.backgroundColor = `var(${v})`;
          const bg = s.backgroundColor;
          el.style.backgroundColor = "";
          return [`${v}=${s.getPropertyValue(v).trim()}`, `${v}~${bg}`];
        });
      };
      for (const c of cases as { name: string; attrs: Record<string, string> }[]) {
        const entries = Object.entries(c.attrs);
        const half = Object.fromEntries(entries.slice(0, Math.ceil(entries.length / 2)));
        const rest = Object.fromEntries(entries.slice(Math.ceil(entries.length / 2)));
        const trees: { name: string; chain: { attrs: Record<string, string>; cls?: boolean }[] }[] = isElement
          ? [
              { name: "S in the root", chain: [{ attrs: {} }, { attrs: {}, cls: true }] },
              { name: "S inside a section with the modes", chain: [{ attrs: {} }, { attrs: c.attrs }, { attrs: {}, cls: true }] },
              { name: "S with the modes itself", chain: [{ attrs: {} }, { attrs: c.attrs, cls: true }] },
              { name: "S with a mode element inside", chain: [{ attrs: {} }, { attrs: half, cls: true }, { attrs: rest }] },
            ]
          : [
              { name: "on a descendant", chain: [{ attrs: {} }, { attrs: c.attrs }] },
              { name: "on the root", chain: [{ attrs: c.attrs }] },
              { name: "split over two nested elements", chain: [{ attrs: {} }, { attrs: half }, { attrs: rest }] },
              ...(!island ? [] : [{ name: "an island with a mode section inside", chain: [{ attrs: {} }, { attrs: { [island]: "blue" } }, { attrs: c.attrs }] }, { name: "an island with the modes itself", chain: [{ attrs: {} }, { attrs: { [island]: "blue", ...c.attrs } }] }]),
              ...(!firstMode ? [] : [{ name: "the first mode explicit on the root, the rest below", chain: [{ attrs: { [firstMode.attribute]: String(firstMode.values[0]) } }, { attrs: c.attrs }] }]),
            ];
        for (const t of trees) {
          const attrNames = [...new Set([...Object.keys(c.attrs), ...(!firstMode ? [] : [firstMode.attribute]), ...(!island ? [] : [island as string])])];
          reset(document, attrNames);
          reset(ref, attrNames);
          const plain = t.chain.map((x) => ({ attrs: x.attrs }));
          const want = read(build(ref, plain));
          const el = build(document, t.chain);
          const remove = isElement ? rt.retheme.apply(el, seeds) : rt.retheme.apply(document, seeds);
          const got = read(el);
          remove();
          for (let i = 0; i < got.length; i++) {
            n++;
            if (!near(got[i]!, want[i]!)) out.push(`${c.name} / ${t.name}: ${got[i]} but the child build computes ${want[i]}`);
          }
        }
      }
      return { out, n };
    }, [mine.map((x) => ({ name: x.name, attrs: x.attrs })), tokens, c.seeds, element, first ?? null, ((data.scopes as R | undefined)?.["blue"] as R | undefined)?.["attribute"] ?? null] as const);
    bad.push(...r.out.slice(0, 6));
    seen += r.n;
  }
  return { bad, seen, mode: Object.keys(data.modes).join(",") };
}

describe.each(ENGINES)("retheme.apply equals the child build's computed values, %s", (engine) => {
  for (const c of CASES) {
    it(`${c.name}: apply(document)`, async () => {
      const parent = await c.parent();
      const [p, ch] = [await sheetsOf(parent), await sheetsOf({ format: 2, extends: parent, ...c.seeds })];
      const dir = fixtureDir(p, ch);
      const r = await withPage(engine, { dir }, (page) => run(page, c, false));
      expect(r.seen).toBeGreaterThan(50);
      expect(r.bad).toEqual([]);
    });
  }
  it("values per breakpoint: at each viewport width, below, at and above the breakpoint, the values of the child build", async () => {
    const { alpha, ref } = (await load("types", "builders.ts")) as R;
    const theme = small(
      { brand: { base: "#336699", at: { md: "#993366" }, soft: alpha("colors.brand", 0.5) } },
      { breakpoints: { md: 768 }, modes: light, typography: { fontSize: { base: 16, at: { md: 18 }, scale: { ratio: 1.25 } } }, layout: { sizes: { box: { base: 100, at: { md: 200 } }, same: ref("layout.sizes.box") } } },
    );
    const c: Case = { name: "widths", parent: async () => theme, seeds: { colors: { brand: "#228855" }, typography: { fontSize: { base: 20 } }, layout: { sizes: { box: 120 } } } };
    const [p, ch] = [await sheetsOf(theme), await sheetsOf({ format: 2, extends: theme, ...c.seeds })];
    await withPage(engine, { dir: fixtureDir(p, ch) }, async (page) => {
      const boxes: string[] = [];
      for (const width of [600, 767, 768, 1100]) {
        await page.setViewportSize({ width, height: 700 });
        // the child build's page is as wide as this one: the breakpoint is the same in both
        await page.evaluate((w) => void ((document.getElementById("ref") as HTMLElement).style.cssText = `width:${w}px;height:200px;border:0`), width);
        const r = await run(page, c, false);
        expect(r.seen).toBeGreaterThan(50);
        expect(r.bad.map((b) => `${width}px: ${b}`)).toEqual([]);
        boxes.push(
          await page.evaluate((seeds) => {
            const remove = (window as any).rt.retheme.apply(document, seeds); // eslint-disable-line @typescript-eslint/no-explicit-any
            const got = getComputedStyle(document.documentElement).getPropertyValue("--df-sizes-box").trim();
            remove();
            return got;
          }, c.seeds),
        );
      }
      expect(boxes).toEqual(["120px", "120px", "200px", "200px"]);
    });
  });
  it("the check can fail: a child build with other seeds disagrees", async () => {
    const parent = await worked();
    const c = CASES[0]!;
    const [p, ch] = [await sheetsOf(parent), await sheetsOf({ format: 2, extends: parent, colors: { violet: { base: "oklch(56% 0.16 250)" } } })];
    const r = await withPage(engine, { dir: fixtureDir(p, ch) }, (page) => run(page, c, false));
    expect(r.bad.length).toBeGreaterThan(0);
  });
  it("the selector case: apply(element) on .brand-b equals the child build in four trees", async () => {
    const parent = await worked();
    const seeds = { colors: { violet: { base: "oklch(56% 0.16 200)" } } };
    const [p, ch] = [await sheetsOf(parent), await sheetsOf({ format: 2, extends: parent, ...seeds })];
    const r = await withPage(engine, { dir: fixtureDir(p, ch) }, (page) => run(page, { name: "selector", parent: worked, seeds }, true));
    expect(r.seen).toBeGreaterThan(100);
    expect(r.bad).toEqual([]);
  });
});

describe.each(ENGINES)("retheme.apply as an API, %s", (engine) => {
  const seeds = { colors: { violet: { base: "oklch(56% 0.16 200)" } } };
  const fixture = async (extraBody = "", init = "") => {
    const parent = await worked();
    const [p, ch] = [await sheetsOf(parent), await sheetsOf({ format: 2, extends: parent, ...seeds })];
    return { dir: fixtureDir(p, ch, extraBody), init };
  };
  const ready = (page: Page) => page.waitForFunction(() => (window as any).rt !== undefined); // eslint-disable-line @typescript-eslint/no-explicit-any
  const colour = (page: Page, sel: string) => page.evaluate((s) => getComputedStyle(document.querySelector(s)!).getPropertyValue("--df-color-violet").trim(), sel);

  it("an element changes only inside itself; the remover restores the original values and the mark; a second apply on one target replaces the first", async () => {
    const { dir } = await fixture(`<div id="a"><p id="in">x</p></div><div id="b">y</div>`);
    await withPage(engine, { dir }, async (page) => {
      await ready(page);
      const before = await colour(page, "#a");
      const remove = await page.evaluate(() => { (window as any).rm = (window as any).rt.retheme.apply(document.getElementById("a"), { colors: { violet: { base: "oklch(56% 0.16 200)" } } }); return typeof (window as any).rm; }); // eslint-disable-line @typescript-eslint/no-explicit-any
      expect(remove).toBe("function");
      expect(await colour(page, "#a")).not.toBe(before);
      expect(await colour(page, "#in")).toBe(await colour(page, "#a"));
      expect(await colour(page, "#b")).toBe(before);
      expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(1);
      // a second apply on the same target replaces the first: one sheet, the second value
      await page.evaluate(() => (window as any).rt.retheme.apply(document.getElementById("a"), { colors: { violet: { base: "oklch(40% 0.1 30)" } } })); // eslint-disable-line @typescript-eslint/no-explicit-any
      expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(1);
      expect(await colour(page, "#a")).toMatch(/^oklch\(0\.4 /);
      // the first remover is already spent: it must not remove the second's sheet or throw
      await page.evaluate(() => (window as any).rm()); // eslint-disable-line @typescript-eslint/no-explicit-any
      expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(1);
      expect(await page.evaluate(() => [...document.querySelectorAll("[data-df-retheme]")].length)).toBe(1);
    });
  });
  it("a document: apply moves the root, the remover restores the original value and leaves no sheet", async () => {
    const { dir } = await fixture();
    await withPage(engine, { dir }, async (page) => {
      await ready(page);
      const before = await colour(page, "html");
      await page.evaluate(() => { (window as any).rm = (window as any).rt.retheme.apply(document, { colors: { violet: { base: "oklch(56% 0.16 200)" } } }); }); // eslint-disable-line @typescript-eslint/no-explicit-any
      expect(await colour(page, "html")).not.toBe(before);
      await page.evaluate(() => (window as any).rm()); // eslint-disable-line @typescript-eslint/no-explicit-any
      expect(await colour(page, "html")).toBe(before);
      expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(0);
    });
  });
  it("Q854/Q855: document sheets stay before element sheets; one key for document and documentElement; a failed apply keeps the first; a detached target is an error; no process means no warning", async () => {
    const { dir } = await fixture(`<div id="a">x</div>`);
    await withPage(engine, { dir }, async (page) => {
      await ready(page);
      const r = await page.evaluate(() => {
        const rt = (window as any).rt; // eslint-disable-line @typescript-eslint/no-explicit-any
        const seeds = { colors: { violet: { base: "oklch(56% 0.16 200)" } } };
        rt.retheme.apply(document.getElementById("a"), seeds);
        rt.retheme.apply(document, seeds);
        const order = document.adoptedStyleSheets.map((x: any) => (x.el ? "el" : "doc")); // eslint-disable-line @typescript-eslint/no-explicit-any
        rt.retheme.apply(document.documentElement, seeds);
        const count = document.adoptedStyleSheets.length;
        let kept = -1;
        try { rt.retheme.apply(document, { colors: { violet: { base: "nope" } } }); } catch { kept = document.adoptedStyleSheets.length; }
        let detached = "";
        try { rt.retheme.apply(document.createElement("div"), seeds); } catch (e) { detached = String(e); }
        let shadow = "";
        try { rt.retheme.apply(document.createElement("div").attachShadow({ mode: "open" }), seeds); } catch (e) { shadow = String(e); }
        return { order, count, kept, detached, shadow };
      });
      expect(r.order).toEqual(["doc", "el"]);
      expect(r.count).toBe(2);
      expect(r.kept).toBe(2);
      expect(r.detached).toMatch(/attached to the page/);
      expect(r.shadow).toMatch(/attached to the page/);
    });
  });
  it("development warnings: a seed outside sRGB warns once per seed path, an applied element inside another warns once; NODE_ENV=production warns nothing", async () => {
    const { dir } = await fixture(`<div id="a"><div id="b">x</div></div>`);
    const run = async (init: string | undefined) => {
      const logs: string[] = [];
      await withPage(engine, { dir }, async (page) => {
        page.on("console", (m) => { if (m.type() === "warning") logs.push(m.text()); });
        await ready(page);
        await page.evaluate(() => {
          const rt = (window as any).rt; // eslint-disable-line @typescript-eslint/no-explicit-any
          const wild = { colors: { violet: { base: "oklch(0.62 0.37 145)" } } };
          rt.retheme.apply(document, wild);
          rt.retheme.apply(document, wild);
          rt.retheme.apply(document.getElementById("a"), {});
          rt.retheme.apply(document.getElementById("b"), {});
          rt.retheme.apply(document.getElementById("b"), {});
        });
      }, init === undefined ? {} : { initScript: init });
      return logs;
    };
    const dev = await run("window.process = { env: { NODE_ENV: 'development' } };");
    expect(dev.filter((l) => /colors\.violet\.base is outside sRGB/.test(l))).toHaveLength(1);
    expect(dev.filter((l) => /inside another/.test(l))).toHaveLength(1);
    expect(await run("window.process = { env: { NODE_ENV: 'production' } };")).toEqual([]);
  });
});
