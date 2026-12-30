// `retheme.apply(target, seeds, { brand })` in an engine: the computed values inside the brand equal the engine's computed values of a fresh build with the same seeds written in that brand (an iframe of the same page), the other brand and the page outside keep
// theirs, and flipping the brand attribute away and back follows with no second call.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { ENGINES, withPage } from "../src/index.ts";
import type { Page } from "../src/index.ts";
import { fixtureDir, sheetsOf } from "../src/retheme.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...path: string[]): Promise<R> => (await import(pathToFileURL(golden(...path)).href)) as R;

const SEEDS = { colors: { violet: { base: "oklch(56% 0.16 200)" }, edge: { base: ["#cc3366", "#ffaacc"] } }, layout: { spacing: { base: 6 } } };
/** The worked example with a pair and two brands; `fresh` writes SEEDS in acme. */
async function themes(): Promise<{ theme: R; fresh: R }> {
  const base = (await load("theme", "theme.ts"))["default"] as R;
  const { alpha, ref } = (await load("types", "builders.ts")) as R;
  const theme = {
    ...base,
    colors: { ...base["colors"], edge: { base: ["#336699", "#99ccff"], soft: alpha("colors.edge", 0.5) } },
    brands: { acme: { colors: { violet: { base: "oklch(58% 0.19 150)" }, focus: { base: ref("colors.blue.400"), modes: { theme: { dark: ref("colors.blue.300") } } } } }, zed: { colors: { violet: { base: "oklch(55% 0.2 340)" } } } },
  };
  const acme = { ...theme.brands.acme, colors: { ...theme.brands.acme.colors, ...SEEDS.colors }, layout: SEEDS.layout };
  return { theme, fresh: { ...theme, brands: { ...theme.brands, acme } } };
}

type Chain = Record<string, string>[];
const A = { "data-df-brand": "acme" };
const Z = { "data-df-brand": "zed" };
const TREES: { name: string; chain: Chain; moves: boolean }[] = (["light", "dark", undefined] as const).flatMap((v) => {
  const m: Record<string, string> = v === undefined ? {} : { "data-df-theme": v };
  const at = v ?? "the system's";
  return [
    { name: `${at}: the brand on the root`, chain: [{ ...A, ...m }], moves: true },
    { name: `${at}: the brand on the root, the mode on a section`, chain: [A, m], moves: true },
    { name: `${at}: the mode on the root, the brand on a section`, chain: [m, A], moves: true },
    { name: `${at}: the brand and the mode on a section`, chain: [{}, { ...A, ...m }], moves: true },
    { name: `${at}: the mode on a section inside the brand's`, chain: [{}, A, m, { "data-df-tone": "danger" }], moves: true },
    { name: `${at}: the brand inside the other brand`, chain: [Z, A, m], moves: true },
    { name: `${at}: the other brand beside it`, chain: [{}, Z, m], moves: false },
    { name: `${at}: the other brand inside it`, chain: [A, m, Z, m], moves: false },
    { name: `${at}: the default brand inside it`, chain: [A, { "data-df-brand": "default" }, m], moves: false },
    { name: `${at}: the page outside`, chain: [{}, m], moves: false },
  ];
});

const OKLCH = /^oklch\(([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)$/;
const words = (t: string): string => t.replace(/\s+/g, " ").trim();
/** Colours within 0.05 dE, anything else the same words. */
function near(a: string, b: string): boolean {
  if (words(a) === words(b)) return true;
  const [x, y] = [OKLCH.exec(words(a)), OKLCH.exec(words(b))];
  if (x === null || y === null) return false;
  const lab = (m: RegExpExecArray): number[] => [+m[1]!, +m[2]! * Math.cos((+m[3]! * Math.PI) / 180), +m[2]! * Math.sin((+m[3]! * Math.PI) / 180)];
  return 100 * Math.hypot(...lab(x).map((v, i) => v - lab(y)[i]!)) <= 0.05 && Math.abs(+(x[4] ?? 1) - +(y[4] ?? 1)) <= 0.005;
}

const ready = (page: Page) => page.waitForFunction(() => (window as any).rt !== undefined && (document.getElementById("ref") as HTMLIFrameElement).contentDocument?.readyState === "complete"); // eslint-disable-line @typescript-eslint/no-explicit-any
/** Every token's computed text at the end of each tree: before the call, after it, and in the fresh build's page. */
const readTrees = (page: Page, names: string[]) =>
  page.evaluate(
    ([trees, tokens, seeds]) => {
      const rt = (window as any).rt; // eslint-disable-line @typescript-eslint/no-explicit-any
      const fresh = (document.getElementById("ref") as HTMLIFrameElement).contentDocument!;
      const at = (doc: Document, chain: Record<string, string>[]): string[] => {
        const root = doc.documentElement;
        for (const a of [...root.attributes]) root.removeAttribute(a.name);
        for (const e of [...doc.body.querySelectorAll("div")]) e.remove();
        let el: HTMLElement = root;
        chain.forEach((attrs, i) => {
          if (i > 0) el = (el === root ? doc.body : el).appendChild(doc.createElement("div"));
          for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        });
        const s = doc.defaultView!.getComputedStyle(el);
        return tokens.map((n) => s.getPropertyValue(n).trim());
      };
      return trees.map((t) => {
        const before = at(document, t.chain);
        const remove = rt.retheme.apply(document, seeds, { brand: "acme" });
        const after = at(document, t.chain);
        remove();
        return { before, after, want: at(fresh, t.chain) };
      });
    },
    [TREES, names, SEEDS] as const,
  );

describe.each(ENGINES)("retheme.apply(target, seeds, { brand }), %s", (engine) => {
  it("equals the fresh build with the seeds in the brand: on the root, on a section, light and dark, beside and inside another brand", async () => {
    const { theme, fresh } = await themes();
    const dir = fixtureDir(await sheetsOf(theme), await sheetsOf(fresh));
    await withPage(engine, { dir }, async (page) => {
      await ready(page);
      const names = (await page.evaluate(() => Object.values((window as any).rt.data.tokens).map((t: any) => t.variable))) as string[]; // eslint-disable-line @typescript-eslint/no-explicit-any
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        const rows = await readTrees(page, names);
        const bad = rows.flatMap((r, i) => names.flatMap((n, k) => (near(r.after[k]!, r.want[k]!) ? [] : [`${scheme} / ${TREES[i]!.name}: ${n} is ${r.after[k]}, the build computes ${r.want[k]}`])));
        expect(bad.slice(0, 6)).toEqual([]);
        // the call moved the brand, and nothing else
        for (const [i, r] of rows.entries()) expect(r.after.some((v, k) => v !== r.before[k]), `${scheme} / ${TREES[i]!.name}`).toBe(TREES[i]!.moves);
      }
    });
  });

  const ZED = { colors: { neutral: { base: "oklch(45% 0.05 60)" }, edge: { base: ["#225588", "#bbddff"] } }, layout: { spacing: { base: 5 } } };
  const PAGE = { colors: { violet: { base: "oklch(50% 0.2 20)" }, edge: { base: ["#553300", "#ffeeaa"] } }, layout: { spacing: { base: 7 } } };
  it("a sheet for the page and one for each of two brands, in either order, by apply and as text in the head, equal the fresh build", async () => {
    const { theme, fresh } = await themes();
    const brands = { acme: fresh["brands"].acme, zed: { colors: { ...theme["brands"].zed.colors, ...ZED.colors }, layout: ZED.layout } };
    const all = { ...theme, colors: { ...theme["colors"], violet: { ...theme["colors"].violet, ...PAGE.colors.violet }, edge: { ...theme["colors"].edge, ...PAGE.colors.edge } }, layout: { ...theme["layout"], spacing: { ...theme["layout"].spacing, base: 7 } }, brands };
    const dir = fixtureDir(await sheetsOf(theme), await sheetsOf(all));
    await withPage(engine, { dir }, async (page) => {
      await ready(page);
      const names = (await page.evaluate(() => Object.values((window as any).rt.data.tokens).map((t: any) => t.variable))) as string[]; // eslint-disable-line @typescript-eslint/no-explicit-any
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        const rows = await page.evaluate(
          ([trees, tokens, calls]) => {
            const { retheme } = (window as any).rt; // eslint-disable-line @typescript-eslint/no-explicit-any
            const at = (doc: Document, chain: Record<string, string>[]): string[] => {
              const root = doc.documentElement;
              for (const a of [...root.attributes]) root.removeAttribute(a.name);
              for (const e of [...doc.body.querySelectorAll("div")]) e.remove();
              let el: HTMLElement = root;
              chain.forEach((attrs, i) => {
                if (i > 0) el = (el === root ? doc.body : el).appendChild(doc.createElement("div"));
                for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
              });
              const s = doc.defaultView!.getComputedStyle(el);
              return tokens.map((n) => s.getPropertyValue(n).trim());
            };
            const want = trees.map((t) => at((document.getElementById("ref") as HTMLIFrameElement).contentDocument!, t.chain));
            const got: Record<string, string[][]> = {};
            for (const [name, order] of [["in order", calls], ["reversed", [...calls].reverse()]] as const) {
              const off = order.map((c) => retheme.apply(document, c.seeds, c.brand === undefined ? undefined : { brand: c.brand }));
              got[`apply, ${name}`] = trees.map((t) => at(document, t.chain));
              for (const f of off) f();
              const style = document.head.appendChild(document.createElement("style"));
              style.textContent = order.map((c) => retheme(c.seeds, c.brand === undefined ? undefined : { brand: c.brand }).css).join("");
              got[`text, ${name}`] = trees.map((t) => at(document, t.chain));
              style.remove();
            }
            return { want, got };
          },
          [TREES, names, [{ seeds: PAGE }, { seeds: SEEDS, brand: "acme" }, { seeds: ZED, brand: "zed" }] as { seeds: unknown; brand?: string }[]] as const,
        );
        const bad = Object.entries(rows.got).flatMap(([how, trees]) => trees.flatMap((r, i) => names.flatMap((n, k) => (near(r[k]!, rows.want[i]![k]!) ? [] : [`${how} / ${scheme} / ${TREES[i]!.name}: ${n} is ${r[k]}, the build computes ${rows.want[i]![k]}`]))));
        expect(bad.slice(0, 6)).toEqual([]);
      }
    });
  });

  it("a brand with a selector of its own is re-themed there, beside a sheet for the page, in either order", async () => {
    const { theme } = await themes();
    const child = { extends: theme, colors: { violet: { base: "oklch(58% 0.1 100)" } } };
    const files = await sheetsOf(theme, [{ name: "partner", theme: child, route: "mode", selector: ".partner" }]);
    await withPage(engine, { dir: fixtureDir(files, files, `<p id="plain">x</p><section class="partner"><p id="in">y</p><p id="zed" data-df-brand="zed">z</p></section><p id="both" class="partner" data-df-brand="zed">w</p>`) }, async (page) => {
      await ready(page);
      const r = await page.evaluate(() => {
        const { retheme } = (window as any).rt; // eslint-disable-line @typescript-eslint/no-explicit-any
        const calls = [[{ colors: { violet: { base: "oklch(0.3 0.1 30)" } } }, undefined], [{ colors: { violet: { base: "oklch(0.4 0.1 30)" } } }, { brand: "partner" }]] as const;
        return [calls, [...calls].reverse()].map((order) => {
          const off = order.map(([s, o]) => retheme.apply(document, s, o));
          const now = ["plain", "in", "zed", "both"].map((id) => getComputedStyle(document.getElementById(id)!).getPropertyValue("--df-color-violet").trim().split(" ")[0]);
          for (const f of off) f();
          return now;
        });
      });
      expect(r).toEqual([["oklch(0.3", "oklch(0.4", "oklch(0.55", "oklch(0.55"], ["oklch(0.3", "oklch(0.4", "oklch(0.55", "oklch(0.55"]]);
    });
  });

  it("flipping the brand attribute away and back follows the attribute, with no second call", async () => {
    const { theme } = await themes();
    const files = await sheetsOf(theme);
    await withPage(engine, { dir: fixtureDir(files, files) }, async (page) => {
      await ready(page);
      const r = await page.evaluate((seeds) => {
        const root = document.documentElement;
        const read = (brand: string | null): string => {
          if (brand === null) root.removeAttribute("data-df-brand");
          else root.setAttribute("data-df-brand", brand);
          return getComputedStyle(root).getPropertyValue("--df-color-violet").trim();
        };
        const walk = ["acme", "zed", null, "acme"];
        const before = walk.map(read);
        const remove = (window as any).rt.retheme.apply(document, seeds, { brand: "acme" }); // eslint-disable-line @typescript-eslint/no-explicit-any
        const after = walk.map(read);
        remove();
        return { before, after, gone: walk.map(read) };
      }, SEEDS);
      expect(r.after[0]).toMatch(/^oklch\(0\.56 /);
      expect(r.after[3]).toBe(r.after[0]);
      expect(r.after[0]).not.toBe(r.before[0]);
      expect(r.after.slice(1, 3)).toEqual(r.before.slice(1, 3));
      expect(r.gone).toEqual(r.before);
    });
  });

  it("on one target a sheet for a brand and one without stand side by side, in either order; each replaces only its own kind; the element's mark goes with the last", async () => {
    const { theme } = await themes();
    const files = await sheetsOf(theme);
    await withPage(engine, { dir: fixtureDir(files, files, `<section id="s"><p id="plain">x</p><p id="acme" data-df-brand="acme">y</p></section><p id="out" data-df-brand="acme">z</p>`) }, async (page) => {
      await ready(page);
      const r = await page.evaluate(() => {
        const { retheme } = (window as any).rt; // eslint-disable-line @typescript-eslint/no-explicit-any
        const s = document.getElementById("s")!;
        const violet = (l: number): unknown => ({ colors: { violet: { base: `oklch(${l} 0.1 30)` } } });
        const now = (): (string | number | boolean)[] => [...["plain", "acme", "out"].map((id) => getComputedStyle(document.getElementById(id)!).getPropertyValue("--df-color-violet").trim().split(" ")[0]!), document.adoptedStyleSheets.length, s.hasAttribute("data-df-retheme")];
        const log = [now()];
        const brand = retheme.apply(s, violet(0.3), { brand: "acme" });
        log.push(now());
        const plain = retheme.apply(s, violet(0.4));
        log.push(now());
        const again = retheme.apply(s, violet(0.35), { brand: "acme" });
        log.push(now());
        brand(); // spent
        retheme.apply(document, violet(0.7), { brand: "acme" });
        log.push(now());
        again();
        log.push(now());
        plain();
        log.push(now());
        let error = "";
        try {
          retheme.apply(s, violet(0.3), { brand: "nope" });
        } catch (e) {
          error = (e as Error).message;
        }
        return { log, error, after: now() };
      });
      const [P, B] = ["oklch(0.56", "oklch(0.58"];
      expect(r.log).toEqual([
        [P, B, B, 0, false],
        [P, "oklch(0.3", B, 1, true],
        ["oklch(0.4", "oklch(0.3", B, 2, true],
        ["oklch(0.4", "oklch(0.35", B, 2, true],
        ["oklch(0.4", "oklch(0.35", "oklch(0.7", 3, true],
        ["oklch(0.4", "oklch(0.7", "oklch(0.7", 2, true],
        [P, "oklch(0.7", "oklch(0.7", 1, false],
      ]);
      expect(r.error).toBe('retheme: "nope" is not a brand of this theme, which has acme, zed');
      expect(r.after).toEqual(r.log[6]);
    });
  });
});
