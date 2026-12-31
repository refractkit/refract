// Each component is a client module of its own, so a bundler that keeps a client module whole (Turbopack does) takes one component and its library, not all of them.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build as esbuild } from "esbuild";
import { css } from "@refractkit/css";
import { sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import { afterAll, describe, expect, it } from "vitest";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE } from "./render.js";
import type { App } from "./render.js";

const LIB = { element: { import: "@ui/dialog", export: "Content" } };
const THEME: R = {
  format: 2,
  colors: { ink: "#111111" },
  components: {
    "tool-tip": { element: "button", css: { color: { ref: "colors.ink" } } },
    dialog: { parts: { root: { ...LIB, css: { color: "red" } }, title: { css: { color: "blue" } } } },
    note: { css: { color: "green" } },
  },
};
const MODULES = ["tool-tip", "dialog", "note"];
const LIST = [{ use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }];

/** A library whose `Content` leaves a mark in a bundle. */
function install(app: App): void {
  const folder = join(app.root, "node_modules", "@ui", "dialog");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "package.json"), '{ "name": "@ui/dialog", "version": "1.0.0", "type": "module", "sideEffects": false, "exports": "./index.js" }');
  writeFileSync(join(folder, "index.js"), 'export const Content = (props) => `library-mark ${props.id}`;\n');
}

describe("the layout", async () => {
  const r = await run([{ use: css }, ...LIST], THEME);
  it("is `_part`, a module for each component and a barrel in the theme's order, with declarations and as sources", () => {
    expect(errors(r)).toEqual([]);
    for (const [dir, ext, files] of [["styled", "js", ["js", "d.ts"]], ["styled-ts", "ts", ["ts"]]] as const) {
      const out = r.outputs[dir] as R;
      for (const e of files) {
        for (const m of ["_part", ...MODULES.map((c) => `components/${c}`)]) expect(out[`styled/${m}.${e}`], `${m}.${e}`).toBeDefined();
        const barrel = (out[`styled/components.${e}`] as string).split("\n").filter((l) => l.startsWith("export"));
        const global = 'export { GlobalStyle } from "./_part.js";';
        const types = 'export type { PartComponent, LibraryPart } from "./_part.js";';
        const from = (names: string[], type = ""): string[] => names.map((n, i) => `export ${type}{ ${n} } from "./components/${MODULES[i]}.js";`);
        const values = from(["ToolTip", "Dialog, DialogTitle", "Note"]);
        const expected = {
          js: [global, ...values],
          "d.ts": [global, types, ...MODULES.map((c) => `export * from "./components/${c}.js";`)],
          ts: [global, types, ...values, ...from(["ToolTipProps", "DialogProps, DialogTitleProps", "NoteProps"], "type ")],
        };
        expect(barrel).toEqual(expected[e]);
      }
      // a client module each, and only the one that wraps a library imports it
      for (const m of ["_part", ...MODULES.map((c) => `components/${c}`)]) expect(out[`styled/${m}.${ext}`], m).toMatch(/^"use client";\n/);
      expect(out[`styled/components.${ext}`]).not.toContain("use client");
      expect(["_part", ...MODULES.map((c) => `components/${c}`)].filter((m) => (out[`styled/${m}.${ext}`] as string).includes("@ui/dialog\""))).toEqual(["components/dialog"]);
      const declared = Object.entries(out).filter(([p, t]) => p.startsWith("styled/") && /(?:^| )type (?:PartComponent|LibraryPart)</m.test(t as string)).map(([p]) => p);
      expect(declared).toEqual(ext === "js" ? ["styled/_part.d.ts"] : ["styled/_part.ts"]);
    }
  });
  it("lets a client module kept whole keep one component, and its library only", async () => {
    const app = appOf(r, [{ use: "css" }, ...LIST]);
    install(app);
    try {
      const whole = async (name: string): Promise<string> => {
        writeFileSync(join(app.root, "one.js"), `export * from "${PACKAGE}/styled/components/${name}";\n`);
        const out = await esbuild({ entryPoints: [join(app.root, "one.js")], bundle: true, write: false, format: "esm", external: ["styled-components", "react"] });
        return out.outputFiles[0]!.text;
      };
      for (const name of MODULES) {
        const text = await whole(name);
        expect(MODULES.filter((m) => text.includes(`"df-${m}"`)), name).toEqual([name]);
        expect(text.includes("library-mark"), name).toBe(name === "dialog");
      }
    } finally {
      app.remove();
    }
  });
});

describe("the order of the rules", async () => {
  const r = await run([{ use: css }, { use: "styled-components" }], THEME);
  const app = appOf(r, [{ use: "css" }, { use: "styled-components" }]);
  install(app);
  afterAll(() => app.remove());
  /** A server render of `page`, whose imports are `imports`: the sheet's text. */
  const rendered = async (imports: string, page: string, mode: string, bundled: boolean): Promise<string> => {
    writeFileSync(
      join(app.root, "page.js"),
      `${imports}
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import * as sc from "styled-components";
const sheet = new sc.ServerStyleSheet();
renderToString(sheet.collectStyles(${page}));
process.stdout.write(sheet.getStyleTags());
`,
    );
    if (!bundled) writeFileSync(join(app.root, "run.mjs"), `process.env.NODE_ENV = "${mode}";\nawait import("./page.js");\n`);
    else {
      // react-dom/server asks for Node's own modules with `require`
      const out = await esbuild({ entryPoints: [join(app.root, "page.js")], bundle: true, write: false, format: "esm", platform: "node", define: { "process.env.NODE_ENV": `"${mode}"` }, banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
      writeFileSync(join(app.root, "run.mjs"), out.outputFiles[0]!.text);
    }
    const out = app.node("start.mjs", `await import("./run.mjs");\n`);
    expect(out.stderr).toBe("");
    return out.stdout;
  };
  /** The colours of the part rules, in the sheet's order. */
  const colours = (text: string): string[] => sheetOf(text.replace(/<\/?style[^>]*>/g, "")).rules.filter((x) => x.layer === "refract.base.parts").flatMap((x) => x.declarations.filter(([p]) => p === "color").map(([, v]) => v!));
  const PART_FIRST = `import { ToolTip } from "${PACKAGE}/styled/components/tool-tip";\nimport { GlobalStyle } from "${PACKAGE}/styled";`;

  for (const mode of ["development", "production"])
    for (const bundled of [false, true])
      it(`has GlobalStyle before a part imported first (${mode}${bundled ? ", bundled" : ""})`, async () => {
        const text = await rendered(PART_FIRST, 'h("div", null, h(ToolTip), h(GlobalStyle))', mode, bundled);
        const token = text.indexOf("--df-color-ink:");
        const part = text.search(/\.[\w-]+\{color:/);
        expect(token).toBeGreaterThan(-1);
        expect(part).toBeGreaterThan(token);
      });

  // two parts on one element tie, and styled-components orders by definition: the barrel gives the theme's order, as theme.css has it, and modules imported one by one give theirs
  it("between components is the theme's from the index, and the order of the imports for modules imported one by one", async () => {
    const theme = colours(`<style>${(r.outputs.css["theme.css"] as string)}</style>`);
    const names = 'h("div", null, h(GlobalStyle), h(ToolTip, { as: Note }))';
    const index = await rendered(`import { GlobalStyle, ToolTip, Note } from "${PACKAGE}/styled";`, names, "production", false);
    expect(colours(index)).toEqual(theme.filter((c) => c !== "red" && c !== "blue"));
    const apart = await rendered(`import { Note } from "${PACKAGE}/styled/components/note";\nimport { ToolTip } from "${PACKAGE}/styled/components/tool-tip";\nimport { GlobalStyle } from "${PACKAGE}/styled";`, names, "production", false);
    expect(colours(apart)).toEqual([...colours(index)].reverse());
  });
});

it("two styled outputs with several modules each say it once", async () => {
  const list = [{ use: "styled-components" }, { use: "styled-components", name: "small" }];
  const app = appOf(await run(list, THEME), list);
  install(app);
  try {
    const out = app.node("two.mjs", `globalThis.document = {};\nawait import("${PACKAGE}/styled");\nawait import("${PACKAGE}/small/styled");\n`);
    expect(out.status, out.stderr).toBe(0);
    expect(out.stderr.match(/refract: .*/g)).toHaveLength(1);
  } finally {
    app.remove();
  }
});
