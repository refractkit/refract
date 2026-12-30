// The second argument of a part helper: CSS properties whose values are utility classes. The modules (`utilities/<family>.js`), their types, the manifest's `utilities` and the runtime that joins a class name.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import terserPlugin from "@rollup/plugin-terser";
import { rollup, type Plugin } from "rollup";
import ts from "typescript";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { build } from "@refractkit/core/build";
import { golden, validateSchema as validate } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Family = { properties: Record<string, string>; exceptions: Record<string, string>; values: { properties: string[]; values: string[]; conditions: string[] }[] };

const dirs: string[] = [];
const warnings: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  warnings.length = 0;
});
const spy = () => vi.spyOn(console, "warn").mockImplementation((m: string) => void warnings.push(m));

const terser = terserPlugin as unknown as () => Plugin; // the plugin's CJS default under NodeNext
const bundle = async (dir: string): Promise<string> => {
  const b = await rollup({ input: join(dir, "components", "button.js"), plugins: [{ name: "define", transform: (code: string) => code.replaceAll("process.env.NODE_ENV", '"production"') }, terser()] });
  return (await b.generate({ format: "es" })).output[0].code;
};
/** `words`: what the scanned files hold, with a class of the theme beside them; absent: no scan. */
const run = (theme: R, config: R = {}, words?: string[]) =>
  build(structuredClone(theme) as never, { prefix: "df", adapters: [{ use: "css" }], ...config } as never, {
    adapters: { css },
    ...(words !== undefined && { packageJson: { name: "app" }, scan: { files: 1, vars: [], text: () => ({ files: 1, classes: new Set(["df-button"]), has: (n: string) => n === "df-button" || words.includes(n), word: (w: string) => words.includes(w) }) } }),
  } as never);
/** The build's files on disk, its button from the module and from the manifest's data, and the class names of its utility rules. */
const made = async (theme: R, config: R = {}, words?: string[]) => {
  const r = await run({ components: { button: { css: { padding: 8 }, axes: { kind: { solid: {}, soft: {} } } } }, ...theme }, config, words);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const files = r.outputs["css"] as Record<string, string>;
  const dir = mkdtempSync(join(tmpdir(), "refract-overrides-"));
  dirs.push(dir);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const rt = (await import(pathToFileURL(join(dir, "_runtime.js")).href)) as R;
  const button = ((await import(pathToFileURL(join(dir, "components", "button.js")).href)) as R)["default"];
  const manifest = JSON.parse(r.files["manifest.json"] as string) as R;
  const classes = r.model!.rules.filter((x) => x.owner.kind === "utility").map((x) => x.owner.name!);
  return { r, files, dir, rt, button, manifest, data: rt["createHelpers"](manifest).components.button as R, classes };
};
/** Every class the sheet has a rule for, read from its text. */
const inSheet = (files: Record<string, string>): Set<string> => new Set([...files["theme.css"]!.matchAll(/\.((?:\\.|[\w-])+)/g)].map((m) => m[1]!.replace(/\\(.)/g, "$1")));
/** An element that `apply` can write on, holding the class `mine`. */
const element = (...held: string[]) => {
  const classes = new Set(["mine", ...held]);
  return { classes, classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c), contains: (c: string) => classes.has(c) }, setAttribute: () => undefined, removeAttribute: () => undefined };
};
/** Every override the manifest lists, as `[overrides, property]`. */
const every = (manifest: R): R[] =>
  Object.values(manifest["utilities"] as Record<string, Family>).flatMap((f) => f.values.flatMap((s) => s.properties.flatMap((p) => s.values.flatMap((v) => [{ [p]: v }, ...s.conditions.map((c) => ({ [p]: { [c]: v } }))]))));
const classOf = (button: R, o: R): string => (button as unknown as (p: R, o: R) => R)({}, o)["className"].replace("df-button ", "");

const THEME: R = {
  colors: { ink: "#0e1117", surface: "#ffffff", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { md: 16, lg: 24 }, sizes: { lg: 640 } },
  utilities: { spacing: true, colors: { states: ["hover", "focusVisible"] }, sizing: { at: ["md"] } },
};
const worked = async (): Promise<R> => ((await import(pathToFileURL(golden("utilities", "theme", "utilities.ts")).href)) as { default: R }).default;

describe("an override is a utility class after the part's own", () => {
  it("the classes in the order written, a rule for each, from the module and from the manifest alike", async () => {
    const { button, data, files } = await made(THEME);
    const overrides = { padding: "lg", color: { base: "ink", hover: "brand-600" } };
    for (const b of [button, data]) {
      expect(b({ kind: "soft" }, overrides)).toEqual({ className: "df-button df-p-lg df-text-ink df-hover:text-brand-600", "data-df-button-kind": "soft" });
      expect(b.root({ className: "wide" }, overrides).className).toBe("df-button wide df-p-lg df-text-ink df-hover:text-brand-600");
    }
    for (const c of ["df-p-lg", "df-text-ink", "df-hover:text-brand-600"]) expect(inSheet(files)).toContain(c);
  });
  it("keywords, negatives, full paths, numbers, a condition as the class has it, null and undefined left out", async () => {
    const { button } = await made(THEME);
    expect(classOf(button, { width: "full", marginTop: "-md", height: { base: "lg", md: "layout.spacing.md" }, color: { "focus-visible": "ink" } })).toBe("df-w-full df--mt-md df-h-lg df-md:h-layout-spacing-md df-focus-visible:text-ink");
    expect(classOf(button, { padding: undefined, gap: null, color: { base: undefined, hover: "ink" } })).toBe("df-hover:text-ink");
    const steps = await made({ layout: { spacing: { 2: 8, 4: 16 } }, utilities: { spacing: true } });
    expect(classOf(steps.button, { padding: 2, margin: -4 })).toBe("df-p-2 df--m-4");
  });
  it("a keyword that is a whole class is written without the start the property's keywords share; a root token by its path", async () => {
    const { button, classes } = await made({ layout: { spacing: 4 }, typography: { fontFamily: "Inter" }, utilities: { layout: true, spacing: true, typography: true } });
    const all = classOf(button, { display: "hidden", alignItems: "center", flexDirection: "col", flex: 1, inset: "layout.spacing", top: "-layout.spacing", fontFamily: "typography.fontFamily" });
    expect(all).toBe("df-hidden df-items-center df-flex-col df-flex-1 df-inset df--top df-font-family");
    for (const c of all.split(" ")) expect(classes).toContain(c);
  });
  it("filter, which two families set, takes a token by its full path; a theme with no prefix", async () => {
    const effects = { shadow: { md: { offsetY: 1, blur: 2, color: "currentColor" } }, blur: { md: 4 } };
    const { manifest, button, classes, files } = await made({ effects, utilities: { shadows: { states: ["hover"] }, filters: { states: ["active"] } } });
    expect(classOf(button, { filter: { hover: "effects.shadow.md", active: "effects.blur.md" }, backdropFilter: "md" })).toBe("df-hover:drop-shadow-md df-active:blur-md df-backdrop-blur-md");
    expect(new Set(every(manifest).map((o) => classOf(button, o)))).toEqual(new Set(classes));
    expect(files["utilities/shadows.d.ts"]).toMatch(/filter\?: Override<ShadowsValue\d?, ShadowsCondition> \| Override<ShadowsValue\d?, ShadowsCondition2> \| undefined;/);
    // the same family files whatever order the theme lists them in
    const turned = await made({ effects, utilities: { filters: { states: ["active"] }, shadows: { states: ["hover"] } } });
    for (const f of Object.keys(files).filter((x) => /\.(?:js|d\.ts)$/.test(x))) expect(turned.files[f], f).toBe(files[f]);
    expect(turned.manifest["utilities"]).toEqual(manifest["utilities"]);
    const bare = await made(THEME, { prefix: "" });
    for (const b of [bare.button, bare.data]) expect(b({}, { padding: "lg", color: { hover: "ink" } }).className).toBe("button p-lg hover:text-ink");
  });
  it("a mode value called base is written with its mode, since base is no condition", async () => {
    const { button, manifest, classes } = await made({ modes: { size: ["base", "wide"] }, layout: { spacing: { md: 16 } }, utilities: { spacing: { modes: ["base", "wide"] } } });
    expect(classOf(button, { padding: { base: "md", "size=base": "md", wide: "md" } })).toBe("df-p-md df-base:p-md df-wide:p-md");
    expect(new Set(every(manifest).map((o) => classOf(button, o)))).toEqual(new Set(classes));
  });
  it("so are a breakpoint and a state called base, with at and state", async () => {
    const at = await made({ breakpoints: { base: 480, md: 768 }, layout: { spacing: { md: 16 } }, utilities: { spacing: { at: ["base", "md"] } } });
    const state = await made({ states: { base: { members: [{ data: "base" }] } }, layout: { spacing: { md: 16 } }, utilities: { spacing: { states: ["base"] } } });
    expect(classOf(at.button, { padding: { base: "md", "at=base": "md", md: "md" } })).toBe("df-p-md df-base:p-md df-md:p-md");
    expect(classOf(state.button, { padding: { "state=base": "md" } })).toBe("df-base:p-md");
    for (const { button, data, manifest, classes } of [at, state]) for (const b of [button, data]) expect(new Set(every(manifest).map((o) => classOf(b, o)))).toEqual(new Set(classes));
  });
  it("toAttrs, toHtml and apply take them; a later apply takes away the override classes of the one before, and no other class", async () => {
    const { button, rt } = await made(THEME);
    const lg = button({}, { padding: "lg", color: { hover: "ink" } });
    expect(rt["toAttrs"](lg)).toEqual({ class: "df-button df-p-lg df-hover:text-ink" });
    expect(rt["toHtml"](lg)).toBe('class="df-button df-p-lg df-hover:text-ink"');
    const el = element();
    const { classes } = el;
    rt["apply"](el, lg);
    expect([...classes]).toEqual(["mine", "df-button", "df-p-lg", "df-hover:text-ink"]);
    rt["apply"](el, { "data-df-theme": "dark" }); // a scope says nothing about overrides
    expect(classes.has("df-p-lg")).toBe(true);
    rt["apply"](el, button({}, { padding: "md" }));
    expect([...classes]).toEqual(["mine", "df-button", "df-p-md"]);
    rt["apply"](el, button());
    expect([...classes]).toEqual(["mine", "df-button"]);
  });
  it("apply keeps the overrides of two parts on one element apart, and leaves a class the element had", async () => {
    const { button, rt, dir } = await made({ ...THEME, components: { button: { css: { padding: 8 } }, card: { css: { padding: 8 } } } });
    const card = ((await import(pathToFileURL(join(dir, "components", "card.js")).href)) as R)["default"];
    const el = element("df-gap-md");
    const has = (): string[] => [...el.classes].filter((c) => !/^(?:mine|df-button|df-card)$/.test(c)).sort();
    const apply = (x: unknown): void => rt["apply"](el, x);
    apply(button({}, { padding: "lg", gap: "md" }));
    apply(card({}, { color: "ink", padding: "lg" }));
    expect(has()).toEqual(["df-gap-md", "df-p-lg", "df-text-ink"]);
    apply(button({}, { padding: "md" })); // the card still asks for p-lg
    expect(has()).toEqual(["df-gap-md", "df-p-lg", "df-p-md", "df-text-ink"]);
    apply(card());
    expect(has()).toEqual(["df-gap-md", "df-p-md"]);
    apply(button({}, { padding: "md" }));
    apply(button());
    expect(has()).toEqual(["df-gap-md"]);
  });
  it("warns in development with the right spelling or the values, the same from both routes; the class is written all the same", async () => {
    const { button, data } = await made(THEME);
    spy();
    const calls: [R, string, string][] = [
      [{ borderRadius: "md" }, "", 'no class sets "borderRadius"; list "radii" in the theme\'s utilities, with this property'],
      [{ filter: "md" }, "", 'no class sets "filter"; list "filters" or "shadows" in the theme\'s utilities, with this property'],
      [{ shade: "md" }, "", 'no class sets "shade"; no utility family has it'],
      [{ padding: "huge" }, " df-p-huge", 'padding takes no "huge"; write one of md, lg'],
      [{ color: "brand.600" }, " df-text-brand-600", 'color takes no "brand.600"; write "brand-600"'],
      [{ color: { focusVisible: "ink" } }, " df-focusVisible:text-ink", 'color takes no "focusVisible"; write "focus-visible"'],
      [{ padding: { hover: "lg" } }, " df-hover:p-lg", 'padding takes no "hover"; write one of base'],
      [{ padding: "constructor" }, " df-p-constructor", 'padding takes no "constructor"; write one of md, lg'],
      [{ padding: { constructor: "lg" } }, " df-constructor:p-lg", 'padding takes no "constructor"; write one of base'],
    ];
    for (const b of [button, data])
      for (const [o, classes, warning] of calls) {
        expect(b({}, o).className).toBe(`df-button${classes}`);
        expect(warnings.splice(0)).toEqual([`[refract] button.root: ${warning}`]);
      }
    expect(button({}, { instance: "x" }).className).toBe("df-button x");
    expect(warnings).toEqual([]);
  });
  it("what is no class name writes nothing, with a warning: an empty string, whitespace, an array, a boolean, an object", async () => {
    const { button, data } = await made(THEME);
    spy();
    for (const b of [button, data]) {
      for (const [value, said] of [["", '""'], ["lg md", '"lg md"'], [["md"], '["md"]'], [["md", "lg"], '["md","lg"]'], [true, "true"], [false, "false"], [{ base: { x: 1 } }, '{"x":1}']] as const) {
        expect(b({}, { padding: value }).className, said).toBe("df-button");
        expect(warnings.splice(0)).toEqual([`[refract] button.root: padding takes no ${said}; write ${said === '["md"]' ? '"md"' : "one of md, lg"}`]);
      }
      expect(b({}, { padding: { "hover x": "lg" } }).className).toBe("df-button");
      expect(warnings.splice(0)).toHaveLength(1);
    }
  });
  it("in production the family modules hold no values, and the classes are the same, with no warning", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { button, dir, manifest } = await made(await worked()); // new files, so the modules are evaluated in production
    spy();
    for (const f of Object.keys(manifest["utilities"])) expect(((await import(pathToFileURL(join(dir, "utilities", `${f}.js`)).href)) as R)["default"].values, f).toBeUndefined();
    const all = every(manifest).map((o) => classOf(button, o));
    expect(button({}, { padding: "huge", zIndex: 1, marginTop: ["md"] }).className).toBe("df-button df-p-huge");
    expect(warnings).toEqual([]);
    vi.stubEnv("NODE_ENV", "development");
    const dev = await made(await worked());
    expect(all).toEqual(every(dev.manifest).map((o) => classOf(dev.button, o)));
  });
  it("createHelpers of a theme with no utilities says, in development, that it reads none", async () => {
    const none = await made({ colors: { ink: "#000000" } });
    const { manifest } = await made(THEME);
    spy();
    expect(none.rt["createHelpers"](manifest).components.button({}, { padding: "lg" }).className).toBe("df-button");
    expect(warnings.splice(0)).toEqual(["[refract] createHelpers: this theme's helpers take no overrides, and the manifest lists utilities; import createHelpers from a theme that lists utilities"]);
    none.rt["createHelpers"](none.manifest);
    vi.stubEnv("NODE_ENV", "production");
    none.rt["createHelpers"](manifest);
    expect(warnings).toEqual([]);
  });
});

describe("a build whose scan finds no override of a family", () => {
  const said = (what: string, cls: string, kind = "code"): string => `[refract] button.root: this build has no ${kind} for ${what}, since no file it read shows it; if that stays, add "${cls}" to utilities.keep, or the file to content`;
  it("carries none of it: in development the helper names the class to keep, from the module and from the manifest alike", async () => {
    const none = await made(THEME, {}, []);
    const some = await made(THEME, {}, ["width", "full"]);
    expect(none.files["_runtime.js"]).not.toContain("overrideClasses");
    spy();
    const again = await made(THEME, {}, []);
    for (const b of [none.button, again.data]) {
      expect(b({ kind: "soft" }, { padding: "lg", color: { base: "ink", hover: "brand-600" }, gap: undefined, instance: "x" })).toEqual({ className: "df-button x", "data-df-button-kind": "soft" });
      expect(warnings.splice(0)).toEqual([said('padding: "lg"', "p-lg"), said('color: "ink"', "text-ink"), said('color: "brand-600"', "hover:text-brand-600")]);
      // once for a property and value, however often it is called
      for (let i = 0; i < 50; i++) b({ kind: "soft" }, { padding: "lg", color: { base: "ink", hover: "brand-600" } });
      expect(warnings).toEqual([]);
      b({}, { padding: "huge" });
      b({}, { color: { focusVisible: "ink" } });
      b({}, { borderRadius: "md" });
      expect(warnings.splice(0).map((w) => w.replace("[refract] button.root: ", ""))).toEqual(['padding takes no "huge"; write one of md, lg', 'color takes no "focusVisible"; write "focus-visible"', 'no class sets "borderRadius"; list "radii" in the theme\'s utilities, with this property']);
      b({ kind: "soft" });
      expect(warnings).toEqual([]);
    }
    // a family found works; the others say it
    expect(some.button({}, { width: "full", marginTop: "-md" }).className).toBe("df-button df-w-full");
    expect(warnings.splice(0)).toEqual([said('marginTop: "-md"', "-mt-md")]);
    some.button({}, { borderRadius: "md" });
    expect(warnings.splice(0).join()).toContain('list "radii"');
    // from the manifest every family is there
    expect((some.data as unknown as (p: R, o: R) => R)({}, { width: "full", padding: "lg" })["className"]).toBe("df-button df-w-full df-p-lg");
    // whose class has no rule in this build: said too
    expect(warnings.splice(0)).toEqual([said('padding: "lg"', "p-lg", "class")]);
  });
  it("a value the build printed no class for, beside one it did: development says so, and a production bundle has no byte for it", async () => {
    const theme = { ...THEME, utilities: { ...THEME["utilities"], keep: ["p-lg"] } };
    const kept = await made(theme, {}, []);
    spy();
    kept.button({}, { padding: "lg" });
    expect(warnings).toEqual([]);
    expect(kept.button({}, { padding: "md" }).className).toBe("df-button df-p-md");
    expect(warnings.splice(0)).toEqual([said('padding: "md"', "p-md", "class")]);
    kept.button({}, { padding: "huge" });
    expect(warnings.splice(0)).toHaveLength(1);
    // where every class prints there is nothing to say
    const all = await made(theme);
    all.button({}, { padding: "md" });
    expect(warnings).toEqual([]);
    const only = { ...theme, utilities: { spacing: THEME["utilities"].spacing, keep: ["p-lg"] } };
    const [a, b] = await Promise.all([made(only, {}, []), made(only)]);
    expect(await bundle(a.dir)).toBe(await bundle(b.dir));
  });
  it("the class the message names is one keep takes, and then the override works", async () => {
    const kept = await made({ ...THEME, utilities: { ...THEME["utilities"], keep: ["hover:text-brand-600"] } }, {}, []);
    expect(kept.r.messages.filter((m) => m.code === "value.utility-keep-unknown")).toEqual([]);
    expect(kept.button({}, { color: { hover: "brand-600" } }).className).toBe("df-button df-hover:text-brand-600");
    expect(inSheet(kept.files)).toContain("df-hover:text-brand-600");
  });
  it("in production it is silent, and a bundle has no byte for it: the helper is the one of a theme without utilities", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const none = await made(THEME, {}, []);
    const { utilities: _, ...without } = THEME;
    const plain = await made(without);
    spy();
    expect(none.button({}, { padding: "lg" }).className).toBe("df-button");
    expect(warnings).toEqual([]);
    expect(none.files["components/button.js"]).toBe(plain.files["components/button.js"]);
    expect(await bundle(none.dir)).toBe(await bundle(plain.dir));
  });
  it("apply writes and clears as before", async () => {
    const { button, rt } = await made(THEME, {}, []);
    const el = element();
    rt["apply"](el, button({ className: "wide" }, {}));
    expect([...el.classes]).toEqual(["mine", "df-button", "wide"]);
  });
  it("the types are the same as with the code: an override type-checks, and varies says both forms", async () => {
    const words = await made(THEME, {}, []);
    const all = await made(THEME);
    for (const f of Object.keys(all.files).filter((x) => x.endsWith(".d.ts"))) expect(words.files[f], f).toBe(all.files[f]);
  });
});

describe("every class is one override, and every override a class", () => {
  it("the utilities golden: all of them, a group- prefix, modes, containers and directions included", async () => {
    const { button, data, manifest, classes, files } = await made(await worked());
    spy();
    const all = every(manifest).map((o) => classOf(button, o));
    expect(all).toEqual(every(manifest).map((o) => classOf(data, o)));
    expect(warnings).toEqual([]);
    expect(new Set(all).size).toBe(all.length);
    expect(all.sort()).toEqual([...classes].sort());
    const sheet = inSheet(files);
    expect(all.filter((c) => !sheet.has(c))).toEqual([]);
    for (const c of ["df-group-hover:bg-ink", "df-size=md:bg-ink", "df-@card/md:p-md", "df-rtl:-mt-lg"]) expect(all).toContain(c);
  });
  it("the runtime, the family modules and their types are the golden's", async () => {
    const { files } = await made(await worked());
    const names = Object.keys(files).filter((f) => f.startsWith("utilities/")).concat("_runtime.js", "_runtime.d.ts");
    expect(names).toHaveLength(14);
    for (const f of names) expect(files[f], f).toBe(readFileSync(golden("utilities", "expected", f), "utf8"));
  });
  it("a listed mixin is a path in the manifest, no family: no module, no override, and no warning from helpers that take none", async () => {
    const warn = spy();
    vi.stubEnv("NODE_ENV", "development");
    const colors = { ink: "#0e1117", mixins: { control: { css: { color: "red" } } } };
    const both = await made({ colors, layout: { spacing: { md: 16 } }, utilities: { spacing: true, mixins: ["colors.mixins.control"] } });
    expect(both.manifest["utilities"]["mixins"]).toEqual(["colors.mixins.control"]);
    expect(Object.keys(both.files).filter((f) => f.startsWith("utilities/"))).toEqual(["utilities/spacing.js", "utilities/spacing.d.ts"]);
    expect(Object.values(both.files).join("")).not.toContain("MixinsOverrides");
    expect(classOf(both.data, { padding: "md" })).toBe("df-p-md");
    classOf(both.data, { color: "ink" });
    expect(warnings.splice(0).join()).toContain('sets "color"');
    const only = await made({ colors, utilities: { mixins: ["colors.mixins.control"] } });
    expect(only.manifest["utilities"]).toEqual({ mixins: ["colors.mixins.control"] });
    expect(classOf(only.data, {})).toBe("df-button");
    expect(warn.mock.calls.filter(([m]) => String(m).includes("createHelpers"))).toEqual([]);
    const schema = JSON.parse(readFileSync(new URL("../../refract/schema/manifest.v1.schema.json", import.meta.url), "utf8")) as R;
    for (const m of [both.manifest, only.manifest]) expect(validate(schema, m)).toEqual([]);
  });
  it("the manifest's utilities fit its schema", async () => {
    const schema = JSON.parse(readFileSync(new URL("../../refract/schema/manifest.v1.schema.json", import.meta.url), "utf8")) as R;
    expect(validate(schema, (await made(await worked())).manifest)).toEqual([]);
  });
  it("a value that would name two classes is an error, unless both print the same value", async () => {
    const theme = (dashed: string): R => ({ borders: { style: { dashed } }, utilities: { borders: true } });
    const bad = (await run(theme("solid"))).messages.filter((m) => m.level === "error");
    expect(bad.map((m) => [m.code, m.path, m.problem])).toEqual([
      ["name.clash", "utilities.borders", 'the override borderStyle: "dashed" would be both df-border-dashed and df-border-style-dashed'],
      ["name.clash", "utilities.borders", 'the override outlineStyle: "dashed" would be both df-outline-dashed and df-outline-style-dashed'],
    ]);
    // one class for both: the names' own clash, said once
    const one = (await run({ layout: { sizes: { screen: "50vh" } }, utilities: { sizing: true } })).messages.filter((m) => m.level === "error");
    expect(one.length).toBeGreaterThan(0);
    for (const m of one) expect(m.problem).not.toContain("the override");
    const { button } = await made(theme("dashed"));
    expect(classOf(button, { borderStyle: "dashed", outlineStyle: "none" })).toBe("df-border-style-dashed df-outline-none");
  });
});

describe("a theme without utilities", () => {
  it.each([["no key", {}], ["a family with no class of one property", { utilities: { sizing: { include: { properties: ["size"] } } } }]])("%s: the runtime and the types are the ones with no overrides, no utilities module, {} in the manifest", async (_, extra) => {
    const { files, manifest } = await made({ colors: { ink: "#000000" }, ...extra });
    expect(files["_runtime.js"]).toBe(readFileSync(golden("expected", "css-only", "_runtime.js"), "utf8"));
    expect(Object.keys(files).filter((f) => f.startsWith("utilities/"))).toEqual([]);
    expect(manifest["utilities"]).toEqual({});
    for (const f of ["components/button.js", "components/button.d.ts", "_runtime.d.ts"]) expect(files[f]).not.toMatch(/Utilities|utilities:/);
    expect(files["components/button.d.ts"]).toContain("/** Beside `instance`, the CSS properties of the families that the theme's `utilities` key lists. */");
  });
});

describe("the types", () => {
  const problems = (dir: string, sample: string): string[] => {
    writeFileSync(join(dir, "sample.ts"), sample);
    const program = ts.createProgram([join(dir, "sample.ts")], { noEmit: true, strict: true, exactOptionalPropertyTypes: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, lib: ["lib.es2022.d.ts"], types: [], skipLibCheck: false });
    return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "));
  };
  it("what the theme lists passes; an unlisted family, an unknown token and an unlisted condition say what is wrong", async () => {
    const { dir } = await made({ ...THEME, layout: { ...THEME["layout"], spacing: { md: 16, lg: 24, 2: 8 } } });
    const head = 'import button from "./components/button.js";\n';
    expect(problems(dir, `${head}button({ kind: "soft" }, { padding: "lg", gap: 2, margin: { base: "-md" }, width: "full", height: { md: "layout.spacing.lg" }, color: { base: "ink", hover: "brand-600", "focus-visible": undefined } });\nbutton.root(null, {});`)).toEqual([]);
    expect(problems(dir, `${head}button({}, { borderRadius: "md" });`)).toEqual(["Object literal may only specify known properties, and 'borderRadius' does not exist in type 'ButtonOverrides'."]);
    expect(problems(dir, `${head}button({}, { padding: "huge" });`)).toEqual([`Type '"huge"' is not assignable to type 'Override<SpacingValue, never> | undefined'.`]);
    expect(problems(dir, `${head}button({}, { color: "brand-60" });`)).toEqual([`Type '"brand-60"' is not assignable to type 'Override<ColorsValue, ColorsCondition> | undefined'. Did you mean '"brand-600"'?`]);
    expect(problems(dir, `${head}button({}, { color: "brand.600" });`)[0]).toContain(`Did you mean '"brand-600"'?`);
    expect(problems(dir, `${head}button({}, { color: { focusVisible: "ink" } });`)[0]).toContain("Did you mean to write 'focus-visible'?");
    expect(problems(dir, `${head}button({}, { color: { active: "ink" } });`)).toEqual([expect.stringMatching(/^Object literal may only specify known properties, and 'active' does not exist in type '\{ readonly base\?: ColorsValue \| undefined; readonly hover\?/)]);
  });
  it("the values are offered: completion in an override lists the tokens, in a map the conditions", async () => {
    const { dir } = await made(THEME);
    const offered = (code: string): string[] => {
      const file = join(dir, "completion.ts");
      const text = `import button from "./components/button.js";\n${code.replace("|", "")}`;
      const host: ts.LanguageServiceHost = {
        getScriptFileNames: () => [file], getScriptVersion: () => "1", getCurrentDirectory: () => dir,
        getScriptSnapshot: (f) => (f === file ? ts.ScriptSnapshot.fromString(text) : ts.sys.fileExists(f) ? ts.ScriptSnapshot.fromString(readFileSync(f, "utf8")) : undefined),
        getCompilationSettings: () => ({ strict: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, types: [] }),
        getDefaultLibFileName: ts.getDefaultLibFilePath, fileExists: (f) => f === file || ts.sys.fileExists(f), readFile: ts.sys.readFile,
      };
      return (ts.createLanguageService(host).getCompletionsAtPosition(file, text.indexOf("\n") + 1 + code.indexOf("|"), {})?.entries ?? []).map((e) => e.name);
    };
    expect(offered('button({}, { padding: "|" });')).toEqual(["md", "lg"]);
    expect(offered("button({}, { color: { | } });")).toEqual(['"focus-visible"', "base", "hover"]);
  });
});
