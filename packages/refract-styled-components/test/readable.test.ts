// `readable`: the styled output says after each expression what theme.css says there, but never in a fragment or minified, and a page gets the same CSS as without it: styled-components drops the comments.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { describe, expect, it } from "vitest";
import { css } from "@refractkit/css";
import { build as esbuild } from "esbuild";
import { golden } from "@theme-registry/theme-fixtures";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE, render } from "./render.js";
import { sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import { MORE } from "./sheets.js";

const load = async (...path: string[]): Promise<R> => ((await import(pathToFileURL(golden(...path)).href)) as { default: R }).default;
const NOTE = / \/\* [=≈] (?:(?!\*\/).)*\*\//g;

interface Case {
  name: string;
  theme: R;
  config?: R;
  options?: R;
}
const STYLED = { use: "styled-components" };
const worked = await load("theme", "theme.ts");
const CASES: Case[] = [
  { name: "the worked example with a brand island", theme: worked, config: { themes: [{ name: "diffract", theme: worked }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }] }, options: { theme: "diffract" } },
  { name: "every condition", theme: MORE },
];
// the first three have comments in a component's block or in `GlobalStyle`, and go to the browser too
for (const n of ["extras", "harmony", "structures", "utilities"]) CASES.push({ name: `golden ${n}`, theme: { format: 2, ...(await load(n, "theme", `${n}.ts`)) } });

const built = async (c: Case, options: R, sheet: R = {}): Promise<R> => {
  const r = await run([{ use: css, ...sheet }, { ...STYLED, ...options }], c.theme, c.config ?? {}, {}, c.options ?? {});
  expect(errors(r), c.name).toEqual([]);
  return r;
};
const noted = (files: R, keep: (path: string) => boolean): string[] => Object.entries(files as Record<string, string>).filter(([p]) => keep(p)).flatMap(([, t]) => t.split("\n").flatMap((l) => (new RegExp(NOTE.source).test(l) ? [l.trim()] : []))).sort();

describe("readable", () => {
  let said = 0;
  for (const c of CASES)
    it(`has theme.css's comments and nothing else new: ${c.name}`, async () => {
      const plain = await built(c, {});
      const r = await built(c, { readable: true }, { readable: true });
      const own = noted(r.outputs["styled"], (p) => p === "styled/_part.js" || p.startsWith("styled/components/"));
      expect(own).toEqual(noted(r.outputs.css, (p) => p === "theme.css"));
      expect(noted(r.outputs["styled"], (p) => p.startsWith("styled/scopes/"))).toEqual(noted(r.outputs.css, (p) => p.startsWith("scopes/")));
      said += own.length;
      expect(Object.fromEntries(Object.entries(r.outputs["styled"] as Record<string, string>).map(([p, t]) => [p, t.replace(NOTE, "")]))).toEqual(plain.outputs["styled"]);
      expect(r.outputs["styled"]["styled/styles.js"]).toBe(plain.outputs["styled"]["styled/styles.js"]);
    });
  it("had comments to compare", () => expect(said).toBeGreaterThan(20));

  it("a value that holds the end of a comment keeps the component's rules", async () => {
    const theme = { format: 2, modes: { theme: ["light", "dark"] }, components: { button: { element: "button", css: { color: "red" }, pseudo: { before: { css: { content: '"A */ b"' }, when: [{ if: { mode: { theme: "dark" } }, css: { content: '"D */ e"' } }] } } } } };
    const rules = async (readable: boolean): Promise<[styled: unknown, css: unknown]> => {
      const r = await run([{ use: css, readable }, { ...STYLED, readable }], theme);
      expect(errors(r)).toEqual([]);
      if (readable) expect(r.outputs.css["theme.css"]).toMatch(/\/\* = .*\*\\\/ b/);
      const app = appOf(r, [{ use: "css" }, { use: "styled-components" }]);
      try {
        const page = render(app, `h(styled.Button)`);
        expect(page.stderr).toBe("");
        return [page.css.rules.map((x) => x.declarations), sheetOf(r.outputs.css["theme.css"]).rules.map((x) => x.declarations)];
      } finally {
        app.remove();
      }
    };
    const plain = await rules(false);
    expect((plain[0] as unknown[]).length).toBeGreaterThan(1);
    expect(await rules(true)).toEqual(plain);
  });

  it("says nothing with minify", async () => {
    for (const c of CASES.slice(0, 3)) {
      const small = await built(c, { minify: true });
      const both = await built(c, { minify: true, readable: true });
      expect(both.outputs["styled"], c.name).toEqual(small.outputs["styled"]);
    }
  });

  it.skipIf(!existsSync(chromium.executablePath()))("injects the same CSS, in development and in production", async () => {
    const browser = await chromium.launch();
    try {
      for (const c of CASES.slice(0, 3)) {
        const injected = async (readable: boolean, mode: string): Promise<string[]> => {
          const r = await built(c, { readable }, {});
          const app = appOf(r, [{ use: "css" }, { use: "styled-components" }]);
          try {
            const entry = `import * as styled from "${PACKAGE}/styled";\nimport { createElement as h } from "react";\nimport { createRoot } from "react-dom/client";\nimport { flushSync } from "react-dom";\nconst parts = Object.entries(styled).filter(([n, v]) => /^[A-Z]/.test(n) && v && v.styledComponentId);\nflushSync(() => createRoot(document.body).render(h("div", null, h(styled.GlobalStyle), parts.map(([n, P]) => h(P, { key: n, "data-n": n })))));\n`;
            const code = (await esbuild({ stdin: { contents: entry, resolveDir: app.root }, bundle: true, write: false, format: "iife", define: { "process.env.NODE_ENV": `"${mode}"` } })).outputFiles[0]!.text;
            const page = await browser.newPage();
            try {
              const threw: string[] = [];
              page.on("pageerror", (e) => threw.push(e.message));
              await page.setContent("<!doctype html><html><head></head><body></body></html>");
              await page.addScriptTag({ content: code });
              const got = await page.evaluate(() => {
                // the second class is a hash of the CSS as written, comments and all: the part's own class stands for it
                const own = [...document.querySelectorAll("[data-n]")].map((e) => [...e.classList].slice(0, 2) as [string, string]);
                const rules = [...document.styleSheets].flatMap((s) => [...s.cssRules]).map((x) => x.cssText);
                return { own, rules };
              });
              expect(threw).toEqual([]);
              expect(got.own.length, c.name).toBeGreaterThan(0);
              return got.rules.map((t) => got.own.reduce((text, [anchor, hash]) => text.split(`.${hash}`).join(`.~${anchor}`), t));
            } finally {
              await page.close();
            }
          } finally {
            app.remove();
          }
        };
        for (const mode of ["development", "production"]) {
          const plain = await injected(false, mode);
          expect(plain.length, c.name).toBeGreaterThan(3);
          expect(await injected(true, mode), `${c.name}, ${mode}`).toEqual(plain);
        }
      }
    } finally {
      await browser.close();
    }
  });
});

const EXAMPLES = [process.env["REFRACT_EXAMPLES_DIR"], join(import.meta.dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
describe.skipIf(EXAMPLES === undefined)("readable, every example theme", () => {
  it("adds only comments", async () => {
    let compared = 0;
    for (const folder of readdirSync(EXAMPLES!, { withFileTypes: true }).filter((x) => x.isDirectory()))
      for (const file of readdirSync(join(EXAMPLES!, folder.name)).filter((f) => /^\d\d.*\.ts$/.test(f))) {
        const theme = ((await import(/* @vite-ignore */ pathToFileURL(join(EXAMPLES!, folder.name, file)).href)) as R)["default"] as R | undefined;
        if (theme === undefined || typeof theme !== "object") continue;
        const plain = await run([STYLED], structuredClone(theme), {});
        if (plain.outputs["styled"] === undefined) continue;
        const r = await run([{ ...STYLED, readable: true }], structuredClone(theme), {});
        expect(Object.fromEntries(Object.entries(r.outputs["styled"] as Record<string, string>).map(([p, t]) => [p, t.replace(NOTE, "")])), file).toEqual(plain.outputs["styled"]);
        compared++;
      }
    expect(compared).toBeGreaterThan(100);
  });
});
