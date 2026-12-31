// An island's styles as one component, `styled/scopes/<name>`: the rules of `scopes/<name>.css`, from the shared printer, loaded only by a page that imports them (ADR 0010 decision 8).
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { fixtures } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import { golden } from "@theme-registry/theme-fixtures";
import { sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import { build as esbuild } from "esbuild";
import { chromium } from "playwright-core";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE } from "./render.js";
import type { App } from "./render.js";
import { linesOf, plain } from "./sheets.js";
import { safeSelector } from "../src/stylis.js";
import { typecheck } from "./tsc.js";

const BROWSER = existsSync(chromium.executablePath());
const LIST = [{ use: css }, { use: "styled-components" }];
const APP = [{ use: "css" }, { use: "styled-components" }];
const load = async (name: string): Promise<R> => ((await import(pathToFileURL(golden("theme", `${name}.ts`)).href)) as { default: R }).default;

/** Two nested islands: modes they change, a breakpoint value, the page colour, a font family and a face they add. */
function nested(): R {
  const theme = {
    format: 2,
    breakpoints: { mid: 700 },
    colors: { text: ["#111827", "#f3f4f6"], surface: ["#ffffff", "#0b1020"] },
    layout: { spacing: { base: 16 }, sizes: { hero: { base: 10, at: { mid: 20 } } } },
    typography: { fontFamily: { base: "Inter" } },
    globals: { themeSurface: { color: { ref: "colors.text" }, background: { ref: "colors.surface" } } },
  };
  const isle = { format: 2, extends: theme, colors: { text: ["#012345", "#abcdef"] }, layout: { spacing: { base: 5 }, sizes: { hero: { base: 12, at: { mid: 24 } } } }, typography: { fontFamily: { brandy: '"Brandy", serif' }, fontFaces: { Brandy: "/brandy.woff2" } } };
  const inner = { format: 2, extends: isle, colors: { surface: ["#eeeeee", "#222222"] } };
  const other = { format: 2, extends: theme, colors: { text: ["#550000", "#ffdddd"] } };
  return { theme, themes: [{ name: "main", theme }, { name: "isle", theme: isle, route: "island" }, { name: "innerOne", theme: inner, route: "island" }, { name: "year2025", theme: other, route: "island" }] };
}

/** Tokens the theme's mode blocks leave out and the island's changes reach: only the island's file says them. */
function leftOut(): R {
  const contrast = { ref: "colors.edge", modifiers: [{ contrast: [{ ref: "colors.white" }, { ref: "colors.black" }] }] };
  const theme = {
    format: 2,
    modes: { palette: ["standard", "pastel"] },
    colors: { white: "#ffffff", black: "#000000", edge: { base: "#336699", modes: { palette: { pastel: "#2a5580" } } }, on: contrast, label: { ref: "colors.on" }, tint: { base: "#101010", modes: { palette: { pastel: "#101010" } } }, tintAlias: { ref: "colors.tint" } },
  };
  const child = { format: 2, extends: theme, colors: { tint: { modes: { palette: { pastel: "#fefefe" } } } } };
  return { theme, themes: [{ name: "main", theme }, { name: "blue", theme: child, route: "island" }] };
}

const worked = await load("theme");
const fixture = (await fixtures()).find((f) => f.name === "islands")!;
const CASES: [name: string, c: R, more: R][] = [
  ["the islands fixture", { theme: fixture.theme, themes: fixture.themes }, {}],
  ["the worked example and its brand", { theme: worked, themes: [{ name: "diffract", theme: worked }, { name: "blue", theme: await load("brand-blue"), route: "island" }] }, {}],
  ["tokens the theme's blocks leave out", leftOut(), {}],
  ["nested islands", nested(), {}],
  ["nested islands, minified and without a prefix", nested(), { prefix: "", minify: true }],
];

const up = (s: string): string => s.replace(/(^|-)(\w)/g, (_, _d, c: string) => c.toUpperCase());
const component = (name: string): string => `${up(name)}GlobalStyle`;
const built = async (c: R, more: R = {}): Promise<R> => {
  const { minify, ...config } = more;
  const r = await run(LIST.map((a) => ({ ...a, ...(minify === true && { minify }) })), c["theme"], { themes: c["themes"], ...config }, {}, { theme: c["themes"][0]["name"] });
  expect(errors(r)).toEqual([]);
  return r;
};
const islandsOf = (r: R): string[] => Object.keys(r.outputs.css as R).filter((f) => f.startsWith("scopes/")).map((f) => f.slice(7, -4)).sort();

/** The sheet a server render of these islands' components (and `GlobalStyle`) gives, as style tags and as text. */
function sheet(app: App, names: readonly string[], global = false): { tags: string; text: string } {
  const r = app.node(
    "i.mjs",
    `${names.map((n, i) => `import * as m${i} from "${PACKAGE}/styled/scopes/${n}";\n`).join("")}import { GlobalStyle } from "${PACKAGE}/styled";
import * as sc from "styled-components";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
const sheet = new sc.ServerStyleSheet();
renderToString(sheet.collectStyles(h("div", null, ${global ? "h(GlobalStyle), " : ""}${names.map((n, i) => `h(m${i}["${component(n)}"], { key: ${i} })`).join(", ")})));
process.stdout.write(sheet.getStyleTags());
`,
  );
  expect([r.stderr, r.status]).toEqual(["", 0]);
  return { tags: r.stdout, text: r.stdout.replace(/<\/?style[^>]*>/g, "") };
}
/** One line per selector item, in order, and the layer statement: what a sheet says. */
const said = (text: string, theirs = false): { statements: string[]; lines: string[] } => {
  const s = sheetOf(text);
  const rules = s.rules.filter((x) => !x.selector.startsWith("data-styled")).map((x) => (theirs ? { ...x, selector: safeSelector(x.selector) } : x));
  return { statements: [...new Set(s.statements.map(plain))], lines: linesOf({ ...s, rules }).map((x) => x.line(x.item)) };
};

describe.each(CASES)("%s", async (_name, c, more) => {
  const r = await built(c, more);
  const names = islandsOf(r);

  it("has a module for each island, with the rules of scopes/<name>.css", () => {
    expect(names.length).toBeGreaterThan(0);
    const out = r.outputs.styled as R;
    expect(Object.keys(out).filter((f) => f.startsWith("styled/scopes/")).sort()).toEqual(names.flatMap((n) => [`styled/scopes/${n}.d.ts`, `styled/scopes/${n}.js`]).sort());
    const app = appOf(r, APP);
    try {
      for (const n of names) {
        const want = said(r.outputs.css[`scopes/${n}.css`] as string, true);
        expect(want.lines.length, n).toBeGreaterThan(0);
        expect(said(sheet(app, [n]).text), n).toEqual(want);
        expect(out[`styled/scopes/${n}.js`], n).toMatch(/^"use client";\n/);
      }
      // two on one page, and all of them: each rule once, and nothing else
      const all = said(sheet(app, names).text);
      expect([...all.lines].sort()).toEqual(names.flatMap((n) => said(r.outputs.css[`scopes/${n}.css`] as string, true).lines).sort());
    } finally {
      app.remove();
    }
  });

  it.skipIf(!BROWSER)("in Chromium has the CSS output's winners, in either order of the two sheets", async () => {
    const app = appOf(r, APP);
    const browser = await chromium.launch();
    try {
      const cssText = r.outputs.css["theme.css"] as string;
      const islands = names.map((n) => r.outputs.css[`scopes/${n}.css`] as string);
      const variables = [...new Set([cssText, ...islands].join("\n").match(/--[\w-]+(?=\s*:)/g))];
      const manifest = JSON.parse(r.files["manifest.json"]) as R;
      // every island in every other, and in every mode
      const modes = Object.values(manifest["modes"] as R).flatMap((m: R) => (m["values"] as string[]).map((v) => `${m["attribute"]}="${v}"`));
      const attributes = [...names.map((n) => `${Object.keys(manifest["scopes"][Object.keys(manifest["scopes"])[0]!]["attributes"])[0]}="${n}"`), ...modes];
      const body = attributes.map((a) => `<div ${a}>${attributes.map((b) => `<div ${b}></div>`).join("")}</div>`).join("");
      const winners = async (head: string, width: number): Promise<string[][]> => {
        const page = await browser.newPage({ viewport: { width, height: 600 } });
        await page.setContent(`<!doctype html><html><head>${head}</head><body>${body}</body></html>`);
        const out = await page.evaluate((list) => [document.documentElement, ...document.querySelectorAll("div")].map((e) => { const s = getComputedStyle(e); return [s.color, s.backgroundColor, ...list.map((v) => s.getPropertyValue(v).replace(/\s+/g, ""))]; }), variables);
        await page.close();
        return out;
      };
      const styles = (list: readonly string[]): string => list.map((t) => `<style>${t}</style>`).join("");
      for (const width of [400, 900]) {
        const want = await winners(styles([cssText, ...islands]), width);
        expect(new Set(want.map((x) => x.join())).size).toBeGreaterThan(2);
        expect(await winners(sheet(app, names, true).tags, width), `${width}px`).toEqual(want);
        expect(await winners(`${sheet(app, [...names].reverse()).tags}${sheet(app, [], true).tags}`, width), `${width}px, islands first`).toEqual(want);
      }
    } finally {
      await browser.close();
      app.remove();
    }
  });
});

describe("the modules", async () => {
  const r = await built(nested());
  const app = appOf(r, APP);

  it("are exported by ./styled/scopes/*, and the manifest's file of a styled-only build is one", async () => {
    expect(JSON.parse(r.files["manifest.json"]).outputs.styled.subpaths).toContain("./styled/scopes/*");
    const only = await run([{ use: "styled-components" }], nested()["theme"], { themes: nested()["themes"] }, {}, { theme: "main" });
    expect(JSON.parse(only.files["manifest.json"]).scopes.innerOne.file).toBe("./styled/scopes/inner-one");
    const plainTheme = await run(LIST, { format: 2, colors: { ink: "#111111" } });
    expect(JSON.parse(plainTheme.files["manifest.json"]).outputs.styled.subpaths).not.toContain("./styled/scopes/*");
  });
  it("declare the font family an island adds; its face is in styled/fonts.css with the theme's", () => {
    const out = r.outputs.styled as R;
    expect(out["styled/tokens.js"]).toContain("var(--df-font-brandy)");
    expect(out["styled/scopes/isle.js"]).toContain("--df-font-brandy:");
    expect(out["styled/scopes/isle.js"]).not.toContain("@font-face");
    expect(out["styled/fonts.css"]).toContain('font-family: "Brandy"');
  });
  it("are not in a bundle that does not import them, and one does not bring another", async () => {
    const bundle = async (source: string): Promise<string> => {
      writeFileSync(join(app.root, "one.js"), source);
      return (await esbuild({ entryPoints: [join(app.root, "one.js")], bundle: true, write: false, format: "esm", external: ["styled-components", "react"], define: { "process.env.NODE_ENV": '"production"' } })).outputFiles[0]!.text;
    };
    expect(await bundle(`export * from "${PACKAGE}/styled";\n`)).not.toContain('[data-df-brand="');
    const one = await bundle(`export { IsleGlobalStyle } from "${PACKAGE}/styled/scopes/isle";\n`);
    expect(one, "its display name").toMatch(/,\s*"IsleGlobalStyle"\s*\)/);
    expect(one).toContain('[data-df-brand="isle"]');
    expect(one).not.toContain('[data-df-brand="inner-one"]');
    expect(one).not.toContain("--df-color-surface: light-dark(#ffffff");
  });
  for (const [mode, options] of [
    ["NodeNext", { module: "NodeNext", moduleResolution: "NodeNext" }],
    ["Bundler", { module: "ESNext", moduleResolution: "Bundler" }],
  ] as const)
    it(`type-check, declarations and js: false sources (${mode})`, async () => {
      const list = [{ use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }];
      const both = await run([{ use: css }, ...list], nested()["theme"], { themes: nested()["themes"] }, {}, { theme: "main" });
      const typed = appOf(both, [{ use: "css" }, ...list]);
      try {
        const use = (from: string): string => `import { IsleGlobalStyle } from "${from}/scopes/isle";\nimport { Year2025GlobalStyle } from "${from}/scopes/year2025";\nexport const ok = [<IsleGlobalStyle />, <Year2025GlobalStyle />];\n// @ts-expect-error it takes no props\nexport const wrong = <IsleGlobalStyle a={1} />;\n`;
        writeFileSync(join(typed.root, "use.tsx"), use(`${PACKAGE}/styled`));
        writeFileSync(join(typed.root, "use-ts.tsx"), use(`${PACKAGE}/styled-ts/styled`));
        expect(typecheck(typed.root, ["use.tsx"], options)).toEqual([]);
        expect(typecheck(typed.root, ["use-ts.tsx"], options)).toEqual([]);
      } finally {
        typed.remove();
      }
    });
  it("there is none for an island that changes nothing", async () => {
    const theme = { format: 2, colors: { ink: "#111111" } };
    const same = await run(LIST, theme, { themes: [{ name: "main", theme }, { name: "same", theme: { format: 2, extends: theme }, route: "island" }] }, {}, { theme: "main" });
    expect(Object.keys(same.outputs.styled as R).filter((f) => f.startsWith("styled/scopes/"))).toEqual([]);
  });
  it("have no comments when minified", async () => {
    const small = await run([{ use: "styled-components", minify: true }, { use: "styled-components", name: "src", js: false, minify: true }], nested()["theme"], { themes: nested()["themes"] }, {}, { theme: "main" });
    let seen = 0;
    for (const dir of ["styled", "src"])
      for (const [path, text] of Object.entries(small.outputs[dir] as R))
        if (path.includes("/scopes/")) {
          seen++;
          expect(text as string, path).not.toMatch(/\/\/|\/\*(?!#__PURE__)/);
        }
    expect(seen).toBe(9);
  });
});
