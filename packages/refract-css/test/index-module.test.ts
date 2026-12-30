// M1.T6.S13 (step 173), run 1: `index.js|d.ts` (ADR 0005 decision 4, Q345): theme data, `scope`, `elements`, the portal helpers and the `createHelpers` re-export,
// printed by core into the class side writer's folder. Equality with the golden: both texts through prettier, then string equality (Q228).
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { format } from "prettier";
import ts from "typescript";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";


type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type F = R & ((...args: any[]) => any); // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)) as R;
const gold = (...p: string[]): string => readFileSync(golden(...p), "utf8");
const run = async (theme: R, prefix: string, adapters: (Record<string, unknown> | string)[] = [{ use: "css" }], themes?: unknown[]) => {
  const r = await build(theme as never, { prefix, themes: themes ?? [{ name: "t", theme }], adapters } as never, { adapters: { css }, theme: "t" } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return { files: r.outputs["css"] as Record<string, string>, manifest: JSON.parse(r.files["manifest.json"] as string) as R };
};
const worked = async (adapters: (Record<string, unknown> | string)[]) => {
  const theme = (await load("theme", "theme.ts"))["default"];
  const blue = (await load("theme", "brand-blue.ts"))["default"];
  const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: blue, route: "island" }], adapters } as never, { adapters: { css }, theme: "diffract" } as never);
  return r.outputs["css"] as Record<string, string>;
};
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";

import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";
const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
/** The printed files written to a folder (the modules, the runtime, the index), for importing. */
const written = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-index-"));
  dirs.push(dir);
  for (const [path, text] of Object.entries(files)) {
    if (!/\.(js|d\.ts)$/.test(path)) continue;
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
};
const importIndex = async (files: Record<string, string>): Promise<R> => {
  const dir = written(files);
  return (await import(pathToFileURL(join(dir, "index.js")).href)) as R;
};

const examplesDir = [process.env["REFRACT_EXAMPLES_DIR"], join(__dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "layout")));

describe("run 1: index.js and index.d.ts", () => {
  for (const [label, adapters, folder] of [["css-only", [{ use: "css", forcedColors: true }], "css-only"], ["full (the css instance beside the others)", [{ use: "css", forcedColors: true }, "scss", "styled-components"], "full"]] as const) {
    it(`${label}: equal to the golden through prettier`, async () => {
      const f = await worked(adapters as never);
      for (const [file, parser] of [["index.js", "babel"], ["index.d.ts", "typescript"]] as const)
        expect(await format(f[file]!, { parser }), file).toBe(await format(gold("expected", folder, file), { parser }));
    });
  }
  it("byte for byte too, and the golden holds the same files in each folder", async () => {
    for (const [adapters, folder] of [[[{ use: "css", forcedColors: true }], "css-only"], [[{ use: "css", forcedColors: true, files: "components" }], "css-components"]] as const) {
      const f = await worked(adapters as never);
      for (const file of ["index.js", "index.d.ts", "_runtime.d.ts"]) expect(f[file] === gold("expected", folder, file), `${folder}/${file}`).toBe(true);
    }
  });
  it("css-components: the same files in that folder", async () => {
    const f = await worked([{ use: "css", forcedColors: true, files: "components" }]);
    expect(Object.keys(f)).toContain("index.js");
    expect(f["index.js"]).toBe((await worked([{ use: "css", forcedColors: true }]))["index.js"]);
  });
});

const check = (files: Record<string, string>, sample: string): string[] => {
  const dir = written(files);
  writeFileSync(join(dir, "sample.ts"), sample);
  const program = ts.createProgram([join(dir, "sample.ts")], { noEmit: true, strict: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, lib: ["lib.es2022.d.ts"], types: [], skipLibCheck: false });
  return ts.getPreEmitDiagnostics(program).map((d) => `${d.file?.fileName.split("/").pop() ?? ""}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
};
const warnings: string[] = [];
const quiet = (): void => void vi.spyOn(console, "warn").mockImplementation((m: string) => void warnings.push(m));

describe("run 1: scope, elements, portal helpers and createHelpers", () => {
  it("scope writes brands and modes; a value no table names writes nothing and warns", async () => {
    const index = await importIndex(await worked([{ use: "css" }]));
    quiet();
    warnings.length = 0;
    expect(index["scope"]({ theme: "dark" })).toEqual({ "data-df-theme": "dark" });
    expect(index["scope"]("blue")).toEqual({ "data-df-brand": "blue" });
    expect(index["scope"]({ brand: "blue", tone: "danger" })).toEqual({ "data-df-brand": "blue", "data-df-tone": "danger" });
    expect(index["scope"]({ theme: "light" })).toEqual({ "data-df-theme": "light" }); // the default is written too
    expect(index["scope"]()).toEqual({});
    expect(warnings).toEqual([]);
    expect(index["scope"]({ theme: "purple" })).toEqual({});
    expect(index["scope"]("nope")).toEqual({});
    expect(warnings[warnings.length - 1]).toContain('scope: unknown brand "nope" (known: blue)');
    expect(index["scope"]({ colour: "x" })).toEqual({});
    expect(warnings).toHaveLength(3);
    expect(index["portalHost"]({ scope: "blue", modes: { theme: "dark" } })).toEqual({ "data-df-brand": "blue", "data-df-theme": "dark" });
    expect(index["theme"]).toMatchObject({ name: "diffract", prefix: "df", strategy: "composed", root: ":root" });
    expect(index["elements"]).toEqual({});
  });
  it("M1: a number matches a mode value of the same text", async () => {
    const theme = { format: 2, modes: { cols: ["2", "3"], theme: ["light", "dark"] }, colors: { ink: "#111111" } };
    const { files, manifest } = await run(theme, "df");
    const index = await importIndex(files);
    quiet();
    warnings.length = 0;
    expect(index["scope"]({ cols: 2 })).toEqual({ "data-df-cols": "2" });
    expect(index["createHelpers"](manifest).scope({ cols: 3 })).toEqual({ "data-df-cols": "3" });
    expect(index["scope"]({ cols: 4 })).toEqual({});
    expect(warnings).toHaveLength(1);
  });
  it.skipIf(!examplesDir)("H1: a theme with brands and no modes accepts scope({ brand }) and rejects an unknown key (corpus brands/05-which-route)", async () => {
    expect(examplesDir).toBeDefined();
    const theme = (await importFile(examplesDir!, "brands/05-which-route.ts"))["default"] as R;
    const { files, manifest } = await run(theme, "df");
    expect(manifest["modes"]).toEqual({});
    expect(Object.keys(manifest["scopes"]).sort()).toEqual(["default", "lake", "ocean"]); // `default` is a value of the brand attribute too (R5)
    expect(check(files, `import { scope, portalHost } from "./index.js";
const a = scope({ brand: "ocean" });
const b = scope("lake");
const b2 = scope("default");
const c = scope({ brand: undefined });
const d = portalHost({ scope: "ocean", modes: {} });
const e = portalHost({ scope: undefined, modes: undefined });
void [a, b, b2, c, d, e];
// @ts-expect-error an unknown brand
scope({ brand: "river" });
// @ts-expect-error there is no mode
scope({ theme: "dark" });
// @ts-expect-error there is no mode for portalHost
portalHost({ modes: { theme: "dark" } });
`)).toEqual([]);
    const index = await importIndex(files);
    expect(index["scope"]({ brand: "ocean" })).toEqual({ "data-df-brand": "ocean" });
    expect(index["scope"]("default")).toEqual({ "data-df-brand": "default" });
  });
  it("M2 and Q985: index re-exports toAttrs, toHtml and apply, which take a scope() or elements.x() result", async () => {
    const theme: R = { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: "#111111" }, globals: { elements: { a: { name: "nav-link", axes: { kind: { default: {}, subtle: { css: { textDecoration: "none" } } } }, css: { textDecoration: "underline" } } } } };
    const { files } = await run(theme, "rf");
    expect(check(files, `import { scope, elements, toAttrs, toHtml, apply } from "./index.js";
const a = toAttrs(scope({ theme: "dark" }));
const b = toHtml(elements.navLink({ kind: "subtle" }));
const host = { closest: () => null, getAttribute: () => null, classList: { add: () => {} }, setAttribute: () => {}, removeAttribute: () => {} };
apply(host, scope({ theme: "light" }));
void [a, b];
// @ts-expect-error the key is camelCase
elements["nav-link"];
`)).toEqual([]);
    const index = await importIndex(files);
    quiet();
    warnings.length = 0;
    expect(index["toAttrs"](index["scope"]({ theme: "dark" }))).toEqual({ "data-rf-theme": "dark" });
    expect(index["toHtml"](index["elements"]["navLink"]({ kind: "subtle" }))).toBe('data-rf-nav-link-kind="subtle"');
    expect(index["elements"]["navLink"]({ kind: "x" })).toEqual({});
    expect(warnings[0]).toContain("nav-link"); // the theme's name stays in the warning
    expect(Object.keys(index["elements"])).toEqual(["navLink"]);
  });
  it("portalProps copies the trigger's nearest scope and mode values", async () => {
    const index = await importIndex(await worked([{ use: "css" }]));
    expect(Object.keys(index).sort()).toEqual(["apply", "createHelpers", "elements", "portalHost", "portalProps", "scope", "selector", "theme", "toAttrs", "toHtml"]);
    const trigger = { closest: (sel: string) => (sel === "[data-df-theme]" ? { getAttribute: () => "dark" } : sel === "[data-df-brand]" ? { getAttribute: () => "blue" } : null) };
    expect(index["portalProps"](trigger)).toEqual({ "data-df-theme": "dark", "data-df-brand": "blue" });
    expect(index["portalProps"](null)).toEqual({});
  });
  it("createHelpers is re-exported and builds the same scope and portal helpers from the manifest", async () => {
    const theme = (await load("theme", "theme.ts"))["default"] as R;
    const { files, manifest } = await run(theme, "df", [{ use: "css" }], [{ name: "t", theme }, { name: "blue", theme: (await load("theme", "brand-blue.ts"))["default"], route: "island" }]);
    const index = await importIndex(files);
    const made = index["createHelpers"](manifest);
    for (const input of [undefined, "blue", { theme: "dark" }, { brand: "blue", size: "lg" }, { theme: "x" }]) {
      quiet();
      expect(made.scope(input)).toEqual(index["scope"](input));
    }
    expect(made.portalHost({ scope: "blue" })).toEqual(index["portalHost"]({ scope: "blue" }));
  });
  it("a brand-mode child with a selector adds its class; an on/off mode takes a boolean", async () => {
    const theme = (await load("theme", "theme.ts"))["default"] as R;
    const blue = (await load("theme", "brand-blue.ts"))["default"] as R;
    const withDense = { ...theme, modes: { ...theme["modes"], dense: { values: [true] } } };
    const { files, manifest } = await run(withDense, "df", [{ use: "css" }], [{ name: "t", theme: withDense }, { name: "acme", theme: blue, route: "mode", selector: ".acme" }]);
    expect(manifest["scopes"]["acme"]).toMatchObject({ route: "mode" });
    const index = await importIndex(files);
    expect(index["scope"]("acme")).toEqual(expect.objectContaining({ className: "acme" }));
    expect(index["scope"]({ dense: true })).toEqual({ "data-df-dense": "" });
    expect(index["scope"]({ dense: false })).toEqual({ "data-df-dense": "false" });
    expect(check(files, `import { scope } from "./index.js";\nscope({ dense: true });\nscope("acme");\n// @ts-expect-error a number is no on/off value\nscope({ dense: 1 });\n`)).toEqual([]);
  });
  it("types: brand names and mode values are checked; a value no table names is a type error; the empty forms compile", async () => {
    const { files } = await run((await load("theme", "theme.ts"))["default"] as R, "df", [{ use: "css" }], [{ name: "t", theme: (await load("theme", "theme.ts"))["default"] }, { name: "blue", theme: (await load("theme", "brand-blue.ts"))["default"], route: "island" }]);
    expect(check(files, `
import { scope, portalHost, portalProps, theme, elements, createHelpers } from "./index.js";
import type { ScopeName } from "./index.js";
const a = scope({ theme: "dark" });
const b = scope("blue");
const c = scope({ brand: "blue", tone: "danger", size: "lg" });
const d = portalHost({ scope: "blue", modes: { theme: "dark" } });
const e = portalProps(null);
const f: ScopeName = "blue";
const g: "df" = theme.prefix;
const h = createHelpers({}).components["button"]!.root({}).className;
const i = createHelpers({}).scope("x");
void [a, b, c, d, e, f, g, h, i, elements];
// @ts-expect-error a mode value no table names
scope({ theme: "purple" });
// @ts-expect-error a brand no scope names
scope("green");
// @ts-expect-error an unknown mode
scope({ colour: "dark" });
// @ts-expect-error the brand key takes a brand
scope({ brand: "light" });
// @ts-expect-error portalHost checks them too
portalHost({ scope: "green" });
`)).toEqual([]);
  });
  it("a theme with no brands, no modes and no elements prints the empty forms", async () => {
    const { files, manifest } = await run({ format: 2, colors: { ink: "#111111" } }, "x");
    expect(manifest["modes"]).toEqual({});
    expect(files["index.js"]).toContain("const registry = {};");
    expect(files["index.js"]).toContain("const scopes = {};");
    expect(files["index.js"]).toContain("export const elements = {};");
    expect(files["index.d.ts"]).toContain("export type ScopeName = never;");
    expect(files["index.d.ts"]).toContain("export type ScopeInput = ScopeName | { readonly brand?: ScopeName | undefined };");
    expect(files["_runtime.d.ts"]).toContain("export interface ModeValues {}");
    const index = await importIndex(files);
    expect(index["scope"]()).toEqual({});
    expect(index["portalHost"]()).toEqual({});
    expect(check(files, `import { scope } from "./index.js";\nscope();\nscope({});\n// @ts-expect-error there is no brand\nscope("a");\n// @ts-expect-error there is no mode\nscope({ theme: "dark" });\n`)).toEqual([]);
  });
  it("global elements with axes: elements.<name>(props) writes attributes only, typed", async () => {
    const theme: R = { format: 2, colors: { ink: "#111111" }, globals: { elements: { a: { name: "link", axes: { kind: { default: {}, subtle: { css: { textDecoration: "none" } } } }, css: { textDecoration: "underline" } } } } };
    const { files, manifest } = await run(theme, "rf");
    expect(Object.keys(manifest["elements"])).toEqual(["link"]);
    const index = await importIndex(files);
    quiet();
    warnings.length = 0;
    expect(index["elements"]["link"]({ kind: "subtle" })).toEqual({ "data-rf-link-kind": "subtle" });
    expect(index["elements"]["link"]({ kind: "default" })).toEqual({});
    expect(index["elements"]["link"]()).toEqual({});
    expect(index["elements"]["link"].attributes).toEqual(["data-rf-link-kind"]);
    expect(index["elements"]["link"]({ kind: "x" })).toEqual({});
    expect(warnings).toHaveLength(1);
    expect(check(files, `import { elements } from "./index.js";\nconst a = elements.link({ kind: "subtle" });\nvoid a;\n// @ts-expect-error a value the axis lacks\nelements.link({ kind: "loud" });\n// @ts-expect-error an element no theme names\nelements.nav();\n`)).toEqual([]);
  });
});

// run 2: structures/<domain>.js|d.ts (ADR 0005 decision 8)
import { existsSync } from "node:fs";
const importFile = async (dir: string, file: string): Promise<R> => (await import(pathToFileURL(join(dir, file)).href)) as R;
/** Every helper of a structure module with its `path` (columns.col, container). */
const helpersOf = (mod: R): [string, F][] => Object.entries<F>(mod).flatMap(([k, v]) => (typeof v === "function" ? [[k, v] as [string, F]] : Object.entries<F>(v).map(([n, h]) => [`${k}.${n}`, h] as [string, F])));
/** The value choices of an axis, in the forms the module takes: plain, and per breakpoint. */
const cssOf = (files: Record<string, string>): string => Object.entries(files).filter(([n]) => n.endsWith(".css")).map(([, c]) => c).join("\n");
/** The conditions a structure's properties are written under (`span=1`, `sm:span=1`): what the printed rules select by (ADR 0005 decision 4, the manifest). */
const conditionsOf = (owner: R): Set<string> => new Set(Object.values<R>(owner.styles.properties).flatMap((p) => p["conditions"] as string[]));

describe("run 2: structures/<domain>.js|d.ts", () => {
  const prefix = "st";
  const structures = async () => {
    const theme = (await load("structures", "theme", "structures.ts"))["default"] as R;
    const { files, manifest } = await run(theme, prefix);
    return { files, manifest, dir: written(files) };
  };
  it("the structures golden: only the domain's module, with each owner of the manifest (anchor, class, attributes)", async () => {
    const { files, manifest, dir } = await structures();
    expect(Object.keys(files).filter((f) => f.startsWith("structures/"))).toEqual(["structures/layout.js", "structures/layout.d.ts"]);
    expect(Object.keys(files).some((f) => f.startsWith("components/"))).toBe(false);
    const layout = (await importFile(dir, "structures/layout.js"))["default"] as R;
    expect(Object.keys(layout)).toEqual(["columns", "grids", "stacks", "container"]);
    expect(Object.keys(layout["columns"])).toEqual(["row", "col"]);
    expect(Object.keys(layout["stacks"])).toEqual(["column", "bar", "chip"]);
    for (const [path, helper] of helpersOf(layout)) {
      const [setting, name] = path.split(".");
      const owner = name === undefined ? manifest["structures"]["layout"][setting!] : manifest["structures"]["layout"][setting!][name];
      expect([path, helper["anchor"], helper["className"], helper["attributes"]]).toEqual([path, owner.anchor, owner.className, owner.attributes]);
    }
    expect(layout["columns"]["row"]()).toEqual({ className: "st-row" });
    expect(layout["container"]()).toEqual({ className: "st-container" });
    expect(layout["stacks"]["bar"]({ className: "x" })).toEqual({ className: "st-stack-bar x" });
  });
  it("the printed module and types equal the golden's (prettier, then byte for byte)", async () => {
    const { files } = await structures();
    for (const [file, parser] of [["layout.js", "babel"], ["layout.d.ts", "typescript"]] as const) {
      expect(await format(files[`structures/${file}`]!, { parser }), file).toBe(await format(gold("structures", "expected", "structures", file), { parser }));
      expect(files[`structures/${file}`] === gold("structures", "expected", "structures", file), `${file} byte for byte`).toBe(true);
    }
  });
  it("the column props: a value, the Q979 per-breakpoint form, numbers as strings; a wrong value or breakpoint warns and writes nothing", async () => {
    const { dir } = await structures();
    const col = ((await importFile(dir, "structures/layout.js"))["default"] as R)["columns"]["col"] as F;
    quiet();
    warnings.length = 0;
    expect(col({ span: 3 })).toEqual({ className: "st-col", "data-st-col-span": "3" });
    expect(col({ span: "4", offset: 0 })).toEqual({ className: "st-col", "data-st-col-span": "4", "data-st-col-offset": "0" });
    expect(col({ span: { base: 4, md: 2 }, offset: { lg: 1 } })).toEqual({ className: "st-col", "data-st-col-span": "4", "data-st-col-span-md": "2", "data-st-col-offset-lg": "1" });
    expect(((await load("expected", "css-only", "_runtime.js"))["selector"] as F)(col, { span: 2 })).toBe('.st-col[data-st-col-span="2"]');
    expect(warnings).toEqual([]);
    expect(col({ span: 9 })).toEqual({ className: "st-col" });
    expect(col({ span: { xl: 1 } })).toEqual({ className: "st-col" });
    expect(col({ shade: 1 })).toEqual({ className: "st-col" });
    expect(warnings).toHaveLength(3);
  });
  it("module and CSS agree: every attribute a helper writes is selected by a printed rule, and every printed st-* attribute rule has a helper value", async () => {
    const { files, manifest, dir } = await structures();
    // the CSS adapter prints the structure rules (M1.T6.S32, step 235) and equals the hand-traced golden sheet, which is the reference
    const stylesheet = gold("structures", "expected", "theme.css");
    expect(cssOf(files)).toContain(".st-col");
    const layout = (await importFile(dir, "structures/layout.js"))["default"] as R;
    let checked = 0;
    for (const [path, helper] of helpersOf(layout)) {
      const owner = path.includes(".") ? manifest["structures"]["layout"][path.split(".")[0]!][path.split(".")[1]!] : manifest["structures"]["layout"][path];
      for (const [axis, def] of Object.entries<R>(owner.axes)) {
        for (const value of def["values"] as string[]) {
          const forms: [R, string][] = [[{ [axis]: value }, def["attribute"]], ...Object.entries<string>(def["responsive"] ?? {}).map(([bp, at]) => [{ [axis]: { [bp]: value } }, at] as [R, string])];
          for (const [props, attribute] of forms) {
            const written = helper(props) as R;
            expect(written[attribute], `${path} ${JSON.stringify(props)}`).toBe(value);
            expect(stylesheet, `${path} ${attribute}="${value}"`).toContain(`.${owner.className}:where([${attribute}="${value}"])`);
            checked++;
          }
        }
      }
    }
    expect(checked).toBe(2 * 4 * 4 + 1); // span and offset: 4 values, plain and sm, md, lg; the container's `wide` variant
    // the reverse: every attribute rule the sheet prints for a structure is one the helpers can write
    const written = new Set(helpersOf(layout).flatMap(([, h]) => h["attributes"] as string[]));
    for (const m of stylesheet.matchAll(/:where\(\[(data-st-[a-z-]+)="/g)) expect(written.has(m[1]!), m[1]).toBe(true);
  });
  it.skipIf(!examplesDir)("the corpus layout examples: columns, stacks and grids, the container; each helper's attributes are the conditions the manifest's rules are written under", async () => {
    expect(examplesDir, "the examples folder is next to the notes repo").toBeDefined();
    let modules = 0;
    let axisConditions = 0;
    let responsiveConditions = 0;
    for (const example of ["10-container", "11-columns", "12-stacks-and-grids"]) {
      const theme = (await importFile(examplesDir!, `layout/${example}.ts`))["default"] as R;
      const { files, manifest } = await run(theme, "ex");
      expect(Object.keys(files).filter((f) => f.startsWith("structures/")), example).toEqual(["structures/layout.js", "structures/layout.d.ts"]);
      const layout = (await importFile(written(files), "structures/layout.js"))["default"] as R;
      for (const [path, helper] of helpersOf(layout)) {
        const [setting, name] = path.split(".");
        const owner = name === undefined ? manifest["structures"]["layout"][setting!] : manifest["structures"]["layout"][setting!][name];
        const conditions = conditionsOf(owner);
        expect([path, helper["className"]]).toEqual([path, owner.className]);
        // every value of an axis is writable; every `axis=value` or `bp:axis=value` condition the rules are written under is one the helper writes
        for (const [axis, def] of Object.entries<R>(owner.axes)) {
          for (const value of def["values"] as string[]) {
            expect(helper({ [axis]: value })[def["attribute"]]).toBe(value);
            for (const [bp, at] of Object.entries<string>(def["responsive"] ?? {})) expect(helper({ [axis]: { [bp]: value } })[at]).toBe(value);
          }
          for (const c of conditions) {
            const m = /^(?:([a-z0-9]+):)?([a-zA-Z0-9-]+)=(.+)$/.exec(c);
            if (m === null || m[2] !== axis) continue;
            expect(def["values"], `${path} ${c}`).toContain(m[3]);
            // a plain axis (the container's `variant`) under a breakpoint is the plain attribute inside that `@media`; a responsive axis has an attribute of its own per breakpoint
            if (m[1] !== undefined && def["responsive"] !== undefined) {
              expect(def["responsive"][m[1]], `${path} ${c}: a breakpoint the axis has an attribute for`).toBeDefined();
              responsiveConditions++;
            }
            axisConditions++;
          }
        }
        modules++;
      }
    }
    expect(modules).toBeGreaterThanOrEqual(6);
    expect(axisConditions).toBeGreaterThan(20);
    expect(responsiveConditions).toBeGreaterThan(10); // the column spans and offsets under md and lg
  });
  it("the .d.ts: a right usage compiles; a wrong value, breakpoint, prop, stack name or setting is a type error", async () => {
    const { files } = await structures();
    expect(check(files, `
import layout from "./structures/layout.js";
const a = layout.columns.row();
const b = layout.columns.col({ span: 6 === 6 ? 3 : 1, offset: "2", className: "x" });
const c = layout.columns.col({ span: { base: 4, md: 2 }, offset: { lg: 1 } });
const d = layout.stacks.bar({ className: "y" });
const e = layout.grids.cards();
const f = layout.container();
const g: string = layout.columns.col.anchor;
void [a, b, c, d, e, f, g];
// @ts-expect-error a span the seed has no value for
layout.columns.col({ span: 9 });
// @ts-expect-error a breakpoint the axis has no attribute for
layout.columns.col({ span: { xl: 1 } });
// @ts-expect-error a stack takes no axis
layout.stacks.bar({ span: 1 });
// @ts-expect-error a stack no theme names
layout.stacks.nope();
// @ts-expect-error a setting layout has no hook for
layout.flex();
// @ts-expect-error a row has no span
layout.columns.row({ span: 1 });
// @ts-expect-error a structure helper takes no overrides
layout.stacks.bar({}, { instance: "x" });
// @ts-expect-error and has no varies
layout.stacks.bar.varies;
const q984 = layout.columns.col({ span: { base: 3, md: 4 }, offset: { md: 2 } });
void q984;
`)).toEqual([]);
  });
  it("a theme with no structures prints no structure module; a build without a class side prints none", async () => {
    const { files } = await run({ format: 2, colors: { ink: "#111111" } }, "x");
    expect(Object.keys(files).some((f) => f.startsWith("structures/"))).toBe(false);
    const r = await build((await load("structures", "theme", "structures.ts"))["default"] as never, { prefix: "st", themes: [{ name: "t", theme: (await load("structures", "theme", "structures.ts"))["default"] }], adapters: ["json"] } as never, { adapters: { css }, theme: "t" } as never);
    expect(Object.values(r.outputs).flatMap((o) => Object.keys(o as object)).some((k) => k.startsWith("structures/"))).toBe(false);
  });
});
