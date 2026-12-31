// The printed frame loaded as an app loads it: plain Node ESM, CommonJS, Vitest; `tsc` on the declarations and on the `js: false` sources; a server render; and styled-components 5.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { css } from "@refractkit/css";
import { sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import { run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE, render } from "./render.js";
import type { App } from "./render.js";

const BOTH = [{ use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }];
let built: R;
let app: App;
beforeAll(async () => {
  built = await run([{ use: css }, ...BOTH]);
  app = appOf(built, [{ use: "css" }, ...BOTH]);
});
afterAll(() => app.remove());

describe("the printed module", () => {
  it("loads in plain Node ESM, by the package's exports", () => {
    const r = app.node("esm.mjs", `import * as m from "${PACKAGE}/styled";\nimport { LAYERS } from "${PACKAGE}/styled/_layers";\nawait import("${PACKAGE}/styled/components");\nif (m.LAYERS !== LAYERS) throw new Error("two constants");\nprocess.stdout.write(Object.keys(m).join());\n`);
    expect([r.status, r.stderr, r.stdout]).toEqual([0, "", "Button,ButtonIcon,GlobalStyle,LAYERS,Scope,alpha,buttonClass,buttonStyles,container,media,mix,mode,portalHost,portalProps,providerTheme,scope,state,theme,vars"]);
  });
  it("loads with `require` too: it is ESM, which this Node requires", () => {
    const r = app.node("cjs.cjs", `process.stdout.write(Object.keys(require("${PACKAGE}/styled")).join());\n`);
    expect([r.status, r.stderr, r.stdout]).toEqual([0, "", "Button,ButtonIcon,GlobalStyle,LAYERS,Scope,alpha,buttonClass,buttonStyles,container,media,mix,mode,portalHost,portalProps,providerTheme,scope,state,theme,vars"]);
  });
  it("loads in Vitest", async () => {
    const m = (await import(pathToFileURL(join(app.folder, "styled", "index.js")).href)) as { LAYERS: string };
    expect(m.LAYERS).toMatch(/^@layer refract\./);
  });
  it("gives a page that renders, the statement injected as theme.css has it", () => {
    const out = render(app, "h(component.div`\n  ${styled.LAYERS}\n  @layer refract.base.parts { color: red; }\n`, { id: \"x\" })");
    expect(out.html).toMatch(/^<div [^>]*id="x"/);
    expect(out.css.statements).toHaveLength(1);
    const theme = sheetOf(built["outputs"].css["theme.css"] as string).statements[0]!;
    // stylis writes a list without spaces
    expect(out.css.statements[0]!.replace(/ /g, "")).toBe(theme.replace(/ /g, ""));
    expect(out.css.rules.map((r) => [r.layer, r.declarations])).toEqual([["refract.base.parts", [["color", "red"]]]]);
  });
});

describe("types", () => {
  for (const [mode, options] of [
    ["NodeNext", { module: "NodeNext", moduleResolution: "NodeNext" }],
    ["Bundler", { module: "ESNext", moduleResolution: "Bundler" }],
  ] as const)
    it(`type-checks the declarations and the js: false sources (${mode})`, () => {
      writeFileSync(join(app.root, "use.ts"), `import { LAYERS } from "${PACKAGE}/styled";\nimport { LAYERS as constant } from "${PACKAGE}/styled/_layers";\nimport * as ts from "${PACKAGE}/styled-ts/styled";\nimport "${PACKAGE}/styled/components";\nimport "${PACKAGE}/styled-ts/styled/components";\nexport const all: string[] = [LAYERS, constant, ts.LAYERS];\n// @ts-expect-error the constant is a string, not any\nexport const n: number = ts.LAYERS;\n// @ts-expect-error and so is the declared one\nexport const m: number = LAYERS;\n`);
      writeFileSync(join(app.root, "tsconfig.json"), JSON.stringify({ compilerOptions: { ...options, target: "ES2022", strict: true, noUnusedLocals: true, noEmit: true, skipLibCheck: true, types: [] }, files: ["use.ts"] }));
      const r = spawnSync(process.execPath, [createRequire(import.meta.url).resolve("typescript/bin/tsc"), "-p", "tsconfig.json"], { cwd: app.root, encoding: "utf8" });
      expect([r.stdout, r.status]).toEqual(["", 0]);
    });
});

describe("another styled-components", () => {
  const stub = (version: string): Record<string, string> => ({
    "package.json": JSON.stringify({ name: "styled-components", version, main: "index.js" }),
    "index.js": `"use strict";\nObject.defineProperty(exports, "__esModule", { value: true });\nexports.default = () => ({ withConfig: () => ({ attrs: () => () => ({}) }) });\nexports.createGlobalStyle = () => () => null;\nexports.version = "${version}";\n`,
  });
  for (const version of ["5.0.0", "5.3.11", "6.1.5", "6.3.12"])
    it(`is an error naming it, for ${version}`, () => {
      const old = appOf(built, [{ use: "css" }, ...BOTH], stub(version));
      try {
        const r = old.node("esm.mjs", `await import("${PACKAGE}/styled");\n`);
        expect(r.status).not.toBe(0);
        expect(r.stderr).toContain(`this module needs styled-components 6.4.0 or later, and ${version} is installed: npm install styled-components@6`);
      } finally {
        old.remove();
      }
    });
  it("is an error when it doesn't say its version, as 4.x doesn't", () => {
    const silent = appOf(built, [{ use: "css" }, ...BOTH], { ...stub("4.4.1"), "index.js": '"use strict";\nexports.default = () => {};\n' });
    try {
      const r = silent.node("esm.mjs", `await import("${PACKAGE}/styled");\n`);
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain("this module needs styled-components 6.4.0 or later, and one that doesn't say its version is installed");
    } finally {
      silent.remove();
    }
  });
  for (const version of ["6.4.0", "6.10.0", "7.0.0-beta.1"])
    it(`loads with ${version}`, () => {
      const app = appOf(built, [{ use: "css" }, ...BOTH], stub(version));
      try {
        const r = app.node("esm.mjs", `await import("${PACKAGE}/styled");\n`);
        expect([r.stderr, r.status]).toEqual(["", 0]);
      } finally {
        app.remove();
      }
    });
});
