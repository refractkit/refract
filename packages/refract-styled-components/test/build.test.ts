// The adapter in a build: its files and subpaths, the family (beside `css` and `scss`, and alone), a second instance, the layer statement on every conformance fixture, and `peers`.
import { describe, expect, it } from "vitest";
import { defineAdapter } from "@refractkit/core/adapter";
import { fixtures } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import styled, { styledComponents, styledComponentsAdapter } from "../src/index.js";
import { errors, run, THEME } from "./built.js";
import type { R } from "./built.js";

const JS = ["styled/_layers.d.ts", "styled/_layers.js", "styled/components.d.ts", "styled/components.js", "styled/index.d.ts", "styled/index.js"];
const TS = ["styled/_layers.ts", "styled/components.ts", "styled/index.ts"];
/** What the family's first member brings: core's modules and the derivations module. */
const SHARED = ["_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts", "components/button.js", "components/button.d.ts"];
const own = (files: R): string[] => Object.keys(files).filter((f) => f.startsWith("styled/")).sort();
const statement = (text: string): string => /@layer [^{;]*;/.exec(text)![0];

describe("the adapter", () => {
  it("is one object under the default export and both names", () => {
    expect([styledComponentsAdapter, styledComponents]).toEqual([styled, styled]);
    expect([styled.name, styled.api]).toEqual(["styled-components", 1]);
    expect(styled.capabilities).toMatchObject({ cascade: "layers", family: "css", strategies: ["composed"], rules: true, utilities: false, instanceParts: true, pseudoElements: true });
  });
  it("supplied, wins over the not-yet row, and prints the frame", async () => {
    const r = await run([{ use: "styled-components" }]);
    expect(errors(r)).toEqual([]);
    expect(own(r.outputs.styled)).toEqual(JS);
    expect(JSON.parse(r.files["manifest.json"]).outputs.styled).toMatchObject({ subpath: "./styled", subpaths: ["./styled", "./styled/*"], options: { js: true } });
  });
  it("directs: components is a client module, the index and the layers are not, and the layers import nothing", async () => {
    const { outputs } = await run([{ use: "styled-components" }]);
    expect(outputs.styled["styled/components.js"]).toMatch(/^"use client";\n/);
    for (const f of ["styled/index.js", "styled/_layers.js"]) expect(outputs.styled[f], f).not.toContain("use client");
    expect(outputs.styled["styled/_layers.js"]).not.toMatch(/\bimport\b\s*[{*"\w]|\bfrom\s+["']/);
  });
  it("with `js: false` prints the TypeScript sources", async () => {
    const r = await run([{ use: "styled-components", js: false }]);
    expect(errors(r)).toEqual([]);
    expect(own(r.outputs.styled)).toEqual(TS);
    expect(JSON.parse(r.files["manifest.json"]).outputs.styled).toMatchObject({ subpath: "./styled", subpaths: ["./styled", "./styled/*"] });
  });
  it("puts the banner above each file, the directive staying first", async () => {
    const r = await run([{ use: "styled-components", banner: "mine" }]);
    for (const f of JS) expect(r.outputs.styled[f], f).toMatch(/^\/\*[\s\S]*?mine[\s\S]*?\*\/\n/);
    expect(r.outputs.styled["styled/components.js"]).toMatch(/\*\/\n"use client";/);
  });
  it("minified, has no notes, and its statement is the minified theme.css's", async () => {
    const r = await run([{ use: css, minify: true }, { use: "styled-components", minify: true }]);
    expect(errors(r)).toEqual([]);
    for (const f of JS) expect(r.outputs.styled[f], f).not.toMatch(/^\s*(\/\/|\/\*)/m);
    expect(r.outputs.styled["styled/components.js"]).toMatch(/^"use client";\n/);
    expect(statement(r.outputs.styled["styled/_layers.js"])).toBe(statement(r.outputs.css["theme.css"]));
  });
  it("says that the theme's utilities are left out, until it prints them", async () => {
    const r = await run([{ use: "styled-components" }], { ...THEME, utilities: true });
    expect(r.messages.filter((m: R) => m.code === "build.not-yet").map((m: R) => m.problem).join()).toContain("styled-components doesn't print them yet");
  });
  it("takes no option but its own", async () => {
    const r = await run([{ use: "styled-components", forcedColors: true }]);
    expect(errors(r).map((m) => [m.code, m.problem])).toEqual([["config.adapter-option", 'styled-components takes no option "forcedColors"']]);
  });
});

describe("the CSS family", async () => {
  // a theme with a button and derivations (`retheme` seeds)
  const seeded = (await fixtures()).find((f) => f.name === "worked-example")!.theme as R;
  it("alone, has the shared files, with the class strings a css build gives", async () => {
    const a = await run([{ use: css }], seeded);
    const b = await run([{ use: "styled-components" }], seeded);
    for (const f of [...SHARED, "derivations.js", "derivations.d.ts"]) {
      expect(a.outputs.css[f], f).toBeDefined();
      expect(b.outputs.styled[f], f).toBe(a.outputs.css[f]);
    }
    expect(JSON.parse(b.files["manifest.json"]).components).toEqual(JSON.parse(a.files["manifest.json"]).components);
  });
  it("beside css and scss, the first member writes the shared files once", async () => {
    for (const list of [[{ use: css }, { use: "scss", out: "s" }, { use: "styled-components" }], [{ use: "styled-components" }, { use: css, out: "c" }, { use: "scss", out: "s" }]]) {
      const r = await run(list, seeded);
      expect(errors(r)).toEqual([]);
      const all = Object.values(r.outputs as Record<string, R>).flatMap((files) => Object.keys(files));
      for (const f of [...SHARED, "derivations.js", "derivations.d.ts"]) expect(all.filter((x) => x === f), f).toHaveLength(1);
      expect(own(r.outputs.styled)).toEqual(JS);
    }
  });
  it("prints a second instance under its own subpath", async () => {
    const r = await run([{ use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }]);
    expect(errors(r)).toEqual([]);
    expect(own(r.outputs.styled)).toEqual(JS);
    expect(Object.keys(r.outputs["styled-ts"]).sort()).toEqual(TS);
    expect(r.layout.exports["styled-ts"]).toEqual({ "./styled": "styled/index.ts", "./styled/*": "styled/*.ts" });
    expect(JSON.parse(r.files["manifest.json"]).outputs["styled-ts"]).toMatchObject({ subpath: "./styled-ts/styled", subpaths: ["./styled-ts/styled", "./styled-ts/styled/*"] });
  });
});

describe("peers", () => {
  it("lists styled-components and react in the manifest", async () => {
    const r = await run([{ use: "styled-components" }]);
    expect(JSON.parse(r.files["manifest.json"]).peers).toEqual({ react: ">=18.0.0", "styled-components": "^6.1.5" });
  });
  it("fails the later instance when no version of styled-components is in both ranges", async () => {
    const old = defineAdapter({ name: "old-sc", capabilities: { kinds: ["color"], cascade: "tokens" }, peers: { "styled-components": "^5" }, print: () => [{ path: "old.js", contents: "" }] });
    const r = await run([{ use: "styled-components" }, { use: "old-sc" }], undefined, {}, { "old-sc": old });
    expect(errors(r).map((m) => m.code)).toEqual(["adapter.peer-clash"]);
  });
});

describe("the conformance fixtures", async () => {
  for (const f of await fixtures())
    it(`${f.name}: builds, and the layer constant is theme.css's statement`, async () => {
      const r = await run([{ use: css }, { use: "styled-components" }], f.theme, f.themes === undefined ? {} : { themes: f.themes });
      expect(errors(r)).toEqual([]);
      const sheets = Object.values(r.outputs as Record<string, R>).flatMap((files) => (files["theme.css"] === undefined ? [] : [files["theme.css"] as string]));
      const layers = Object.values(r.outputs as Record<string, R>).flatMap((files) => (files["styled/_layers.js"] === undefined ? [] : [files["styled/_layers.js"] as string]));
      expect(layers.length).toBeGreaterThan(0);
      expect(layers.map((t) => /`([^`]*)`/.exec(t)![1])).toEqual(sheets.map(statement));
    });
});
