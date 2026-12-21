// M1.T6.S12 (step 172), run 1: the component modules `components/<kebab>.js|.d.ts` (ADR 0005 decision 4), printed by core into the class side writer's folder beside `_runtime.js`.
// Equality with the golden `button.js|d.ts`: both texts go through prettier (the root devDependency, default options) and then string equality (Q228); the printer also matches the golden byte for byte, asserted too.
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { format } from "prettier";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type F = R & ((...args: any[]) => any); // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)) as R;
const gold = (...p: string[]): string => readFileSync(golden(...p), "utf8");
const selector = async (): Promise<F> => (await load("expected", "css-only", "_runtime.js"))["selector"] as F; // the standalone `selector(part, props)` (Q1036)
const worked = async (adapters: (Record<string, unknown> | string)[] = [{ use: "css", forcedColors: true }]) => {
  const theme = (await load("theme", "theme.ts"))["default"];
  const blue = (await load("theme", "brand-blue.ts"))["default"];
  return build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: blue, route: "island" }], adapters } as never, { adapters: { css }, theme: "diffract" } as never);
};
const filesOf = (r: Awaited<ReturnType<typeof worked>>): Record<string, string> => r.outputs["css"] as Record<string, string>;

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
/** The printed modules and runtime written to a folder, and a module imported from it. */
export const written = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-modules-"));
  dirs.push(dir);
  mkdirSync(join(dir, "components"));
  for (const [path, text] of Object.entries(files)) if (path.startsWith("_runtime.") || path.startsWith("components/")) writeFileSync(join(dir, path), text);
  return dir;
};
const importFrom = async (dir: string, name: string): Promise<R> => (await import(pathToFileURL(join(dir, "components", `${name}.js`)).href)) as R;
const warnings: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  warnings.length = 0;
});

describe("the printer prints the golden button module and types", () => {
  for (const [label, adapters, folder] of [["css-only", [{ use: "css", forcedColors: true }], "css-only"], ["css-components", [{ use: "css", forcedColors: true, files: "components" }], "css-components"], ["full (the css instance beside the others)", [{ use: "css", forcedColors: true }, "scss", "styled-components"], "full"]] as const) {
    it(`${label}: equal through prettier and byte for byte`, async () => {
      const r = await worked(adapters as never);
      const f = filesOf(r);
      for (const [file, parser] of [["button.js", "babel"], ["button.d.ts", "typescript"]] as const) {
        const got = f[`components/${file}`]!;
        const want = gold("expected", folder, "components", file);
        expect(await format(got, { parser }), file).toBe(await format(want, { parser }));
        expect(got === want, `${file} byte for byte`).toBe(true);
      }
      expect(await format(f["_runtime.d.ts"]!, { parser: "typescript" })).toBe(await format(gold("expected", folder, "_runtime.d.ts"), { parser: "typescript" }));
      expect(f["_runtime.d.ts"] === gold("expected", folder, "_runtime.d.ts")).toBe(true);
      expect(Object.keys(f).filter((k) => k.startsWith("components/") && !k.endsWith(".css")).sort()).toEqual(["components/button.d.ts", "components/button.js"]);
    });
  }
  it("only the class side writer prints them, and the manifest lists no file for them", async () => {
    const r = await worked([{ use: "css", forcedColors: true }, { use: "css", name: "dark", out: "dark" }]);
    expect(Object.keys(r.outputs["dark"] ?? {}).some((k) => k.startsWith("components/"))).toBe(false);
    expect(JSON.stringify(JSON.parse(r.files["manifest.json"] as string).outputs)).not.toContain("components/button.js");
  });
  it("a build with no class side prints none (json alone)", async () => {
    const r = await worked(["json"]);
    expect(Object.values(r.outputs).flatMap((o) => Object.keys(o as object)).some((k) => k.startsWith("components/button"))).toBe(false);
  });
  it("an adapter that prints one of the files itself fails alone (a clash)", async () => {
    const { defineAdapter } = await import("@theme-registry/refract/adapter");
    const own = defineAdapter({ name: "css", capabilities: css.capabilities, markup: css.markup, exports: css.exports, print: async (m: never, c: never, x: never) => [...(await css.print(m, c, x)), { path: "components/button.js", contents: "mine" }] } as never);
    const theme = (await load("theme", "theme.ts"))["default"];
    const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }], adapters: [{ use: "css" }] } as never, { adapters: { css: own }, theme: "diffract" } as never);
    expect(r.messages.some((m) => m.level === "error" && /components\/button\.js/.test(String(m.problem)))).toBe(true);
    expect(Object.keys(JSON.parse(r.files["manifest.json"] as string).outputs)).toEqual([]); // the dropped instance is not listed as printed (L5)
  });
});

describe("the printed button module", () => {
  const modules = async () => {
    const dir = written(filesOf(await worked()));
    return (await importFrom(dir, "button"))["default"] as F;
  };
  it("its default export is callable as the root, and the parts and $ data are on it", async () => {
    const button = await modules();
    expect(typeof button).toBe("function");
    expect(button({ kind: "soft" })).toEqual(button.root({ kind: "soft" }));
    expect(button({ kind: "soft" })).toEqual({ className: "df-button", "data-df-button-kind": "soft" });
    expect(Object.keys(button)).toEqual(["root", "icon", "$axes", "$modes", "$part"]);
    expect(button.$part("icon")).toBe(button.icon);
    expect(button.$modes).toEqual({ theme: ["light", "dark"], tone: ["accent", "neutral", "danger"], size: ["sm", "md", "lg"] });
  });
  it("a className prop is appended after the part's classes; axes only (a mode as a prop warns and writes nothing)", async () => {
    const button = await modules();
    vi.spyOn(console, "warn").mockImplementation((m: string) => void warnings.push(m));
    expect(button({ kind: "soft", className: "wide" }).className).toBe("df-button wide");
    expect(button.icon({ className: "x" }).className).toBe("df-button-icon x");
    expect(button({ theme: "dark" })).toEqual({ className: "df-button" });
    expect(warnings).toEqual([expect.stringContaining('"theme" is a mode')]);
  });
  it("attribute rules: the default axis value writes none, another value its attribute; the data on the helper", async () => {
    const button = await modules();
    expect(button({ kind: "solid" })).toEqual({ className: "df-button" });
    expect(button({ position: "middle" })).toEqual({ className: "df-button", "data-df-button-position": "middle" });
    expect(button.root.anchor).toBe("df-button");
    expect(button.root.attributes).toEqual(["data-df-button-kind", "data-df-button-position", "data-df-theme", "data-df-tone", "data-df-size"]);
    const css = await selector();
    expect(css(button.root, { kind: "soft" })).toBe('.df-button[data-df-button-kind="soft"]');
    expect(css(button.root, { kind: "solid" })).toBe('.df-button:not([data-df-button-kind]), .df-button[data-df-button-kind="solid"]');
    expect(css(button, { kind: "soft" })).toBe('.df-button[data-df-button-kind="soft"]'); // a component is its root part
    expect("selector" in button.root).toBe(false); // one form: the function (Q1036)
  });
  it("varies: the properties a part varies by state or axis, the overlap folded into one key", async () => {
    const button = await modules();
    expect(button.root.varies["border-radius"]).toEqual(["position"]);
    expect(button.root.varies["border-start-end-radius"]).toBeUndefined();
    expect(button.root.varies["transition-duration"]).toBeUndefined(); // reduced-motion is no state or axis
    expect(button.icon.varies).toEqual({ transform: ["within(root/hover)"] });
  });
});

// run 2: instance parts, responsive axes (Q979), on/off, behaviour equal to createHelpers, the types
import ts from "typescript";

const camelOf = (name: string): string => name.replace(/-+([a-zA-Z])/g, (_, c: string) => c.toUpperCase());
const buildTheme = async (theme: R, prefix: string, adapters: (Record<string, unknown> | string)[] = [{ use: "css" }]) => {
  const r = await build(theme as never, { prefix, themes: [{ name: "t", theme }], adapters } as never, { adapters: { css }, theme: "t" } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return { files: r.outputs["css"] as Record<string, string>, manifest: JSON.parse(r.files["manifest.json"] as string) as R };
};
const extras = async () => buildTheme((await load("extras", "theme", "extras.ts"))["default"] as R, "ex");
const onOffTheme = (): R => ({
  format: 2,
  modes: { dense: { values: [true] }, theme: ["light", "dark"] },
  colors: { ink: "#111111" },
  components: {
    sw: { axes: { on: [true], tone: ["a", "b"] }, css: { color: "red" }, when: [{ if: { axis: { on: true } }, css: { color: "blue" } }, { if: { axis: { tone: "b" } }, css: { color: "green" } }, { if: { mode: { dense: true } }, css: { padding: "1px" } }] },
    "icon-button": { parts: { root: { css: { color: "red" } }, "header-cell": { css: { color: "blue" } } } },
  },
});

/** Inputs for one part: none, className, every axis value, a wrong value, a mode, an unknown prop, breakpoint maps and the on/off forms. */
const inputsOf = (axes: R, modes: string[]): R[] => {
  const list: R[] = [{}, { className: "mt-2" }, { nope: 1 }, { kind: undefined }];
  for (const [name, axis] of Object.entries<R>(axes)) {
    const k = camelOf(name);
    for (const v of axis["values"]) list.push({ [k]: v }, { [k]: v, className: "x" });
    list.push({ [k]: false }, { [k]: "unknown-value" }, { [k]: null });
    if (axis["responsive"] !== undefined) {
      const [bp] = Object.keys(axis["responsive"]);
      const [first, last] = [axis["values"][0], axis["values"][axis["values"].length - 1]];
      list.push({ [k]: { base: first, [bp!]: last } }, { [k]: { [bp!]: first } }, { [k]: { nope: first } }, { [k]: { base: "nope" } }, { [k]: { base: undefined, [bp!]: undefined } });
    } else list.push({ [k]: { base: axis["values"][0] } });
  }
  for (const m of modes) list.push({ [camelOf(m)]: "dark" });
  return list;
};

describe("run 2: the module equals what createHelpers builds from the manifest", () => {
  const cases = [
    ["css-only worked example", async () => buildTheme((await load("theme", "theme.ts"))["default"] as R, "df")],
    ["extras (instance parts, responsive axes, a container)", extras],
    ["on/off axis and mode, kebab names", async () => buildTheme(onOffTheme(), "x")],
  ] as const;
  for (const [label, make] of cases) {
    it(label, async () => {
      const { files, manifest } = await make();
      const dir = written(files);
      const rt = (await import(pathToFileURL(join(dir, "_runtime.js")).href)) as R;
      const made = rt["createHelpers"](manifest);
      vi.spyOn(console, "warn").mockImplementation((m: string) => void warnings.push(m));
      let calls = 0;
      for (const [component, entry] of Object.entries<R>(manifest["components"])) {
        const mod = (await importFrom(dir, component.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)))["default"] as F;
        const helpers = made.components[camelOf(component)] as F;
        expect(typeof mod).toBe("function");
        expect(typeof helpers).toBe("function");
        expect(Object.keys(mod)).toEqual(Object.keys(helpers));
        expect(mod["$axes"]).toEqual(helpers["$axes"]);
        expect(mod["$modes"]).toEqual(helpers["$modes"]);
        for (const part of Object.keys(entry["parts"])) {
          expect(mod["$part"](part)).toBe(mod[camelOf(part)]);
          expect(helpers["$part"](part)).toBe(helpers[camelOf(part)]);
          const a = mod[camelOf(part)] as F;
          const b = helpers[camelOf(part)] as F;
          expect([a.anchor, a.className, a.attributes]).toEqual([b.anchor, b.className, b.attributes]);
          for (const props of inputsOf(entry["axes"] ?? {}, Object.keys(entry["modes"] ?? {}))) {
            const mark = warnings.length;
            const ra = a(props, { instance: "inst" });
            const wa = warnings.splice(mark);
            const rb = b(props, { instance: "inst" });
            expect(rb, `${component}.${part} ${JSON.stringify(props)}`).toEqual(ra);
            expect(warnings.splice(mark)).toEqual(wa);
            expect((await selector())(b, props)).toBe((await selector())(a, props));
            calls++;
          }
        }
        if (entry["parts"]["root"] !== undefined) expect(mod({ className: "c" })).toEqual(mod["root"]({ className: "c" }));
      }
      expect(calls).toBeGreaterThan(label.startsWith("on/off") ? 20 : 10);
    });
  }
});

describe("run 2: instance parts, responsive axes, on/off", () => {
  it("an instance part is class only, and the child's root takes it in its overrides", async () => {
    const { files } = await extras();
    const dir = written(files);
    const rail = (await importFrom(dir, "rail"))["default"] as F;
    const button = (await importFrom(dir, "button"))["default"] as F;
    const item = rail.item();
    expect(item).toEqual({ className: "ex-rail-item" });
    expect(button({ tone: "accent" }, { instance: item })).toEqual({ className: "ex-button ex-rail-item", "data-ex-button-tone": "accent" });
    expect(button({ className: "wide" }, { instance: rail.item() }).className).toBe("ex-button wide ex-rail-item");
    expect(files["components/rail.d.ts"]).toContain('import type { ButtonInstanceClass } from "./button.js";');
    expect(files["components/rail.d.ts"]).toContain("readonly item: InstanceHelper<ButtonInstanceClass>;");
    expect(files["components/button.d.ts"]).toContain("instance?: ButtonInstanceClass | { readonly className: ButtonInstanceClass } | undefined;");
  });
  it("a responsive axis takes a value or a breakpoint map: base the plain attribute, a breakpoint its own", async () => {
    const { files } = await extras();
    const badge = (await importFrom(written(files), "badge"))["default"] as F;
    vi.spyOn(console, "warn").mockImplementation((m: string) => void warnings.push(m));
    expect(badge({ size: "cozy" })).toEqual({ className: "ex-badge", "data-ex-badge-size": "cozy" });
    expect(badge({ size: { base: "cozy", md: "roomy" } })).toEqual({ className: "ex-badge", "data-ex-badge-size": "cozy", "data-ex-badge-size-md": "roomy" });
    expect(badge({ size: { md: "compact", lg: "cozy" } })).toEqual({ className: "ex-badge", "data-ex-badge-size-md": "compact", "data-ex-badge-size-lg": "cozy" }); // a breakpoint's value is always written, the default too
    expect(badge({ size: { base: "compact" } })).toEqual({ className: "ex-badge" });
    expect(warnings).toEqual([]);
    badge({ size: { sm: "cozy" } });
    expect(warnings).toEqual([expect.stringContaining('"sm" is not a breakpoint of "size"')]);
    expect(files["components/badge.d.ts"]).toContain('size?: Responsive<BadgeSize, "md" | "lg"> | undefined;');
    expect(files["components/badge.js"]).toContain('responsive: { md: "data-ex-badge-size-md", lg: "data-ex-badge-size-lg" }');
    expect((await selector())(badge.root, { size: { base: "cozy" } })).toBe('.ex-badge[data-ex-badge-size="cozy"]');
  });
  it("on/off: a component axis takes a boolean (true writes an empty value, false none); a registry on/off mode lists [false, true]", async () => {
    const { files } = await buildTheme(onOffTheme(), "x");
    const sw = (await importFrom(written(files), "sw"))["default"] as F;
    vi.spyOn(console, "warn").mockImplementation((m: string) => void warnings.push(m));
    expect(sw({ on: true })).toEqual({ className: "x-sw", "data-x-sw-on": "" });
    expect(sw({ on: false })).toEqual({ className: "x-sw" });
    expect(sw({ tone: "b", on: true })).toEqual({ className: "x-sw", "data-x-sw-tone": "b", "data-x-sw-on": "" });
    expect(warnings).toEqual([]);
    sw({ on: "yes" });
    expect(warnings.length).toBe(1);
    expect(sw.$modes).toEqual({ dense: [false, true] });
    expect(files["components/sw.d.ts"]).toContain("export type SwOn = boolean;");
    expect(files["_runtime.d.ts"]).toContain("export type DenseMode = boolean;");
    expect(files["components/sw.d.ts"]).toContain("on?: SwOn | undefined;");
  });
  it("kebab names: the file, the camelCase part, $part by the theme's name", async () => {
    const { files } = await buildTheme(onOffTheme(), "x");
    expect(Object.keys(files).filter((k) => k.startsWith("components/") && !k.endsWith(".css")).sort()).toEqual(["components/icon-button.d.ts", "components/icon-button.js", "components/sw.d.ts", "components/sw.js"]);
    const ib = (await importFrom(written(files), "icon-button"))["default"] as F;
    expect(ib.headerCell.anchor).toBe("x-icon-button-header-cell");
    expect(ib.$part("header-cell")).toBe(ib.headerCell);
    expect(files["components/icon-button.d.ts"]).toContain('$part(name: "header-cell"): PartHelper<PartProps, IconButtonOverrides>;');
  });
});

const check = (files: Record<string, string>, sample: string): string[] => {
  const dir = written(files);
  writeFileSync(join(dir, "sample.ts"), sample);
  const program = ts.createProgram([join(dir, "sample.ts")], { noEmit: true, strict: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, lib: ["lib.es2022.d.ts"], types: [], skipLibCheck: false });
  return ts.getPreEmitDiagnostics(program).map((d) => `${d.file?.fileName.split("/").pop() ?? ""}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
};

describe("run 2: the .d.ts files type a sample usage", () => {
  it("a right usage compiles; a wrong value, an unknown part, a mode as a prop, an unknown prop and a wrong instance are type errors", async () => {
    const { files } = await extras();
    const problems = check(files, `
import button from "./components/button.js";
import rail from "./components/rail.js";
import badge from "./components/badge.js";
import card from "./components/card.js";
import menu from "./components/menu.js";
import { selector } from "./_runtime.js";
const a: { className: string } = button({ tone: "accent", className: "x" });
const s1: string = selector(button.root, { tone: "neutral" });
const s2: string = selector(badge.root, { size: { base: "cozy" } });
const s3: string = selector(button);
const b = button.root({ tone: "neutral" }, { instance: rail.item() });
const c = badge({ size: { base: "cozy", md: "roomy" } });
const d = badge({ size: "compact" });
const e = card.header({ className: "y" });
const f: readonly ("md" | "sm")[] = card.$axes.size.values;
const g = card.$part("header");
// @ts-expect-error a wrong axis value
button({ tone: "loud" });
// @ts-expect-error an unknown part
button.nope();
// @ts-expect-error an unknown prop
button({ shade: "dark" });
// @ts-expect-error a registry mode is no prop (it goes through scope)
card({ density: "compact" });
// @ts-expect-error a breakpoint the axis has no attribute for
badge({ size: { sm: "cozy" } });
// @ts-expect-error a value of another axis
menu({ kind: "cozy" });
// @ts-expect-error an unknown part name for $part
card.$part("nope");
// @ts-expect-error an instance part names the button; a plain string class is not one
button({}, { instance: "ex-rail-item" });
// @ts-expect-error a part that carries no axis takes none
card.header({ size: "sm" });
// @ts-expect-error selector() checks the props against the part's (Q1036)
selector(button.root, { tone: "loud" });
// @ts-expect-error selector is a function now, not a method on the helper
button.root.selector({ tone: "neutral" });
void [a, b, c, d, e, f, g, s1, s2, s3];
`);
    expect(problems).toEqual([]);
  });
  it("the worked example's button, and the on/off axis", async () => {
    const worked1 = await buildTheme((await load("theme", "theme.ts"))["default"] as R, "df");
    expect(check(worked1.files, `
import button from "./components/button.js";
button({ kind: "soft", position: "first" });
button.icon({ className: "x" });
// @ts-expect-error
button({ kind: "nope" });
// @ts-expect-error
button({ theme: "dark" });
// @ts-expect-error
button.icon({ kind: "soft" });
`)).toEqual([]);
    const sw = await buildTheme(onOffTheme(), "x");
    expect(check(sw.files, `
import sw from "./components/sw.js";
import ib from "./components/icon-button.js";
sw({ on: true, tone: "b" });
sw({ on: false });
ib.headerCell();
ib.$part("header-cell");
// @ts-expect-error
sw({ on: "yes" });
// @ts-expect-error
ib.$part("headerCell");
`)).toEqual([]);
  });
});

describe("review fixes: responsive on/off, the fold, order, numbers, null", () => {
  const table = async (): Promise<R> => {
    const { when, within } = (await load("types", "builders.ts")) as R;
    return {
      format: 2,
      breakpoints: { sm: 640, md: 768 },
      components: {
        "data-table": {
          axes: { striped: { $responsive: true, true: { css: { background: "red" } } }, cols: { $default: 1, 1: { css: { columnCount: 1 } }, 2: { css: { columnCount: 2 } } }, size: { sm: { css: { padding: "1px" } } } },
          parts: {
            root: { css: { borderColor: "red", borderTop: "1px solid red", outline: "none", outlineOffset: "0" }, states: { hover: { css: { borderColor: "blue", borderTop: "2px solid blue", outline: "1px solid", outlineOffset: "1px" } } } },
            cell: { when: [when(within("root", { axis: { size: "sm" } }), { css: { fontSize: "1px" } })] },
          },
        },
      },
    };
  };
  it("H1: a responsive on/off axis writes \"true\" or \"false\" at a breakpoint, matching the printed CSS selectors; the base keeps \"\" or none", async () => {
    const { files } = await buildTheme(await table(), "x");
    const dt = (await importFrom(written(files), "data-table"))["default"] as F;
    const sheet = files["theme.css"]!;
    const attr = "data-x-data-table-striped";
    const got = dt({ striped: { base: true, sm: true, md: false } });
    expect(got).toEqual({ className: "x-data-table", [attr]: "", [`${attr}-sm`]: "true", [`${attr}-md`]: "false" });
    for (const [name, value] of Object.entries(got).filter(([n]) => n.startsWith(attr + "-"))) expect(sheet, `${name}=${value}`).toContain(`[${name}="${value}"]`);
    expect(sheet).toContain(`[${attr}]:not([${attr}="false"])`); // the base: present and not "false"
    expect(dt({ striped: { base: false } })).toEqual({ className: "x-data-table" });
    expect(dt({ striped: true })).toEqual({ className: "x-data-table", [attr]: "" });
    expect(dt({ striped: false })).toEqual({ className: "x-data-table" });
  });
  it("M1 and Q981: the fold keeps a property that only overlaps; the entry order; a read axis is listed in its condition form only", async () => {
    const { files } = await buildTheme(await table(), "x");
    const dt = (await importFrom(written(files), "data-table"))["default"] as F;
    expect(dt.root.varies).toMatchObject({ "border-color": ["hover"], "border-top": ["hover"], outline: ["hover"], "outline-offset": ["hover"], "column-count": ["cols"] });
    expect(Object.keys(dt.root.varies)).toEqual(["border-color", "border-top", "outline", "outline-offset", "background", "column-count", "padding"]); // the composed entry order (the manifest's), not sorted
    expect(dt.cell.varies).toEqual({ "font-size": ["within(root/size=sm)"] });
  });
  it("L1 to L3: numeric-looking values as numbers or strings, a className of false, a null props argument or value", async () => {
    const { files } = await buildTheme(await table(), "x");
    const dt = (await importFrom(written(files), "data-table"))["default"] as F;
    vi.spyOn(console, "warn").mockImplementation((m: string) => void warnings.push(m));
    expect(dt({ cols: 2 })).toEqual(dt({ cols: "2" }));
    expect(dt({ cols: 2 })).toEqual({ className: "x-data-table", "data-x-data-table-cols": "2" });
    expect(dt({ cols: 1 })).toEqual({ className: "x-data-table" });
    expect(files["components/data-table.d.ts"]).toContain('export type DataTableCols = "1" | 1 | "2" | 2;');
    expect(dt(null)).toEqual({ className: "x-data-table" });
    expect(dt({ cols: null, className: false })).toEqual({ className: "x-data-table" });
    expect(dt({ striped: { md: null } })).toEqual({ className: "x-data-table" });
    expect(warnings).toEqual([]);
    expect(check(files, `import dt from "./components/data-table.js";
dt(null); dt({ cols: 2 }); dt({ cols: "2", className: false }); dt({ cols: undefined, size: undefined }); dt({ striped: { md: false, base: undefined } });
// @ts-expect-error 3 is no value
dt({ cols: 3 });
`)).toEqual([]);
  });
});
