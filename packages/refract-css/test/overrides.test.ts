// The second argument of a part helper: CSS properties whose values are utility classes. The modules (`utilities/<family>.js`), their types, the manifest's `utilities` and the runtime that joins a class name.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { build } from "@refractkit/core/build";
import { golden, validateSchema as validate } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Family = { properties: Record<string, string>; conditions: Record<string, string>; exceptions: Record<string, string>; values: { properties: string[]; values: string[]; conditions: string[] }[] };

const dirs: string[] = [];
const warnings: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  warnings.length = 0;
});
const spy = () => vi.spyOn(console, "warn").mockImplementation((m: string) => void warnings.push(m));

const run = (theme: R, config: R = {}) => build(structuredClone(theme) as never, { prefix: "df", adapters: [{ use: "css" }], ...config } as never, { adapters: { css } } as never);
/** The build's files on disk, its button from the module and from the manifest's data, and the class names of its utility rules. */
const made = async (theme: R, config: R = {}) => {
  const r = await run({ components: { button: { css: { padding: 8 }, axes: { kind: { solid: {}, soft: {} } } } }, ...theme }, config);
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
    const { button, data, classes } = await made(THEME);
    const overrides = { padding: "lg", color: { base: "ink", hover: "brand-600" } };
    for (const b of [button, data]) {
      expect(b({ kind: "soft" }, overrides)).toEqual({ className: "df-button df-p-lg df-text-ink df-hover:text-brand-600", "data-df-button-kind": "soft" });
      expect(b.root({ className: "wide" }, overrides).className).toBe("df-button wide df-p-lg df-text-ink df-hover:text-brand-600");
    }
    for (const c of ["df-p-lg", "df-text-ink", "df-hover:text-brand-600"]) expect(classes).toContain(c);
  });
  it("keywords, negatives, full paths, numbers, a state by its name, any other prefix as the class has it, null and undefined left out", async () => {
    const { button } = await made(THEME);
    expect(classOf(button, { width: "full", marginTop: "-md", height: { base: "lg", md: "layout.spacing.md" }, color: { focusVisible: "ink" } })).toBe("df-w-full df--mt-md df-h-lg df-md:h-layout-spacing-md df-focus-visible:text-ink");
    expect(classOf(button, { padding: undefined, gap: null, color: { base: undefined, hover: "ink" } })).toBe("df-hover:text-ink");
    const steps = await made({ layout: { spacing: { 2: 8, 4: 16 } }, utilities: { spacing: true } });
    expect(classOf(steps.button, { padding: 2, margin: -4 })).toBe("df-p-2 df--m-4");
  });
  it("a keyword that is a whole class is written without the start the property's keywords share; a root token by its path", async () => {
    const { button, classes } = await made({ layout: { spacing: 4 }, typography: { fontFamily: "Inter" }, utilities: { layout: true, spacing: true, typography: true } });
    const all = classOf(button, { display: "hidden", alignItems: "center", flexDirection: "col", flex: 1, padding: "layout.spacing", margin: "-layout.spacing", fontFamily: "typography.fontFamily" });
    expect(all).toBe("df-hidden df-items-center df-flex-col df-flex-1 df-p df--m df-font-family");
    for (const c of all.split(" ")) expect(classes).toContain(c);
  });
  it("filter, which two families set, takes a token by its full path; a theme with no prefix", async () => {
    const effects = { shadow: { md: { offsetY: 1, blur: 2, color: "currentColor" } }, blur: { md: 4 } };
    const { manifest, button, classes, files } = await made({ effects, utilities: { shadows: { states: ["hover"] }, filters: { states: ["active"] } } });
    expect(classOf(button, { filter: { hover: "effects.shadow.md", active: "effects.blur.md" }, backdropFilter: "md" })).toBe("df-hover:drop-shadow-md df-active:blur-md df-backdrop-blur-md");
    expect(new Set(every(manifest).map((o) => classOf(button, o)))).toEqual(new Set(classes));
    expect(files["utilities/shadows.d.ts"]).toMatch(/filter\?: Override<\w+, ShadowsCondition> \| Override<\w+, ShadowsCondition2> \| undefined;/);
    const bare = await made(THEME, { prefix: "" });
    for (const b of [bare.button, bare.data]) expect(b({}, { padding: "lg", color: { hover: "ink" } }).className).toBe("button p-lg hover:text-ink");
  });
  it("a mode value called base is written with its mode, since base is no condition", async () => {
    const { button, manifest, classes } = await made({ modes: { size: ["base", "wide"] }, layout: { spacing: { md: 16 } }, utilities: { spacing: { modes: ["base", "wide"] } } });
    expect(classOf(button, { padding: { base: "md", "size=base": "md", wide: "md" } })).toBe("df-p-md df-base:p-md df-wide:p-md");
    expect(new Set(every(manifest).map((o) => classOf(button, o)))).toEqual(new Set(classes));
  });
  it("toAttrs, toHtml and apply take them; a later apply takes away the override classes of the one before, and no other class", async () => {
    const { button, rt } = await made(THEME);
    const lg = button({}, { padding: "lg", color: { hover: "ink" } });
    expect(rt["toAttrs"](lg)).toEqual({ class: "df-button df-p-lg df-hover:text-ink" });
    expect(rt["toHtml"](lg)).toBe('class="df-button df-p-lg df-hover:text-ink"');
    const classes = new Set(["mine"]);
    const element = { classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) }, setAttribute: () => undefined, removeAttribute: () => undefined };
    rt["apply"](element, lg);
    expect([...classes]).toEqual(["mine", "df-button", "df-p-lg", "df-hover:text-ink"]);
    rt["apply"](element, { "data-df-theme": "dark" }); // a scope says nothing about overrides
    expect(classes.has("df-p-lg")).toBe(true);
    rt["apply"](element, button({}, { padding: "md" }));
    expect([...classes]).toEqual(["mine", "df-button", "df-p-md"]);
    rt["apply"](element, button());
    expect([...classes]).toEqual(["mine", "df-button"]);
  });
  it("warns in development on an unlisted property, a value and a condition, the same from both routes; quiet in production, with the same classes", async () => {
    const { button, data } = await made(THEME);
    spy();
    const calls = [{ borderRadius: "md" }, { padding: "huge" }, { padding: { hover: "lg" } }, { instance: "x" }];
    for (const b of [button, data]) {
      expect(calls.map((o) => b({}, o).className)).toEqual(["df-button", "df-button df-p-huge", "df-button df-hover:p-lg", "df-button x"]);
      expect(warnings.splice(0)).toEqual([
        '[refract] button.root: no class sets "borderRadius"; list its family in the theme\'s utilities',
        '[refract] button.root: "huge" is not a value of padding (md, lg)',
        '[refract] button.root: "hover" is not a condition of padding (base)',
      ]);
    }
    vi.stubEnv("NODE_ENV", "production");
    expect(button({}, calls[1]!).className).toBe("df-button df-p-huge");
    expect(warnings).toEqual([]);
  });
});

describe("every class is one override, and every override a class", () => {
  it("the utilities golden: all of them, a group- prefix, modes, containers and directions included", async () => {
    const { button, data, manifest, classes } = await made(await worked());
    spy();
    const all = every(manifest).map((o) => classOf(button, o));
    expect(all).toEqual(every(manifest).map((o) => classOf(data, o)));
    expect(warnings).toEqual([]);
    expect(new Set(all).size).toBe(all.length);
    expect(all.sort()).toEqual([...classes].sort());
    for (const c of ["df-group-hover:bg-ink", "df-size=md:bg-ink", "df-@card/md:p-md", "df-rtl:-mt-lg"]) expect(all).toContain(c);
  });
  it("the runtime, the family modules and their types are the golden's", async () => {
    const { files } = await made(await worked());
    const names = Object.keys(files).filter((f) => f.startsWith("utilities/")).concat("_runtime.js", "_runtime.d.ts");
    expect(names).toHaveLength(14);
    for (const f of names) expect(files[f], f).toBe(readFileSync(golden("utilities", "expected", f), "utf8"));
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
    expect(problems(dir, `${head}button({ kind: "soft" }, { padding: "lg", gap: 2, margin: { base: "-md" }, width: "full", height: { md: "layout.spacing.lg" }, color: { base: "ink", hover: "brand-600", focusVisible: undefined } });\nbutton.root(null, {});`)).toEqual([]);
    expect(problems(dir, `${head}button({}, { borderRadius: "md" });`)).toEqual(["Object literal may only specify known properties, and 'borderRadius' does not exist in type 'ButtonOverrides'."]);
    expect(problems(dir, `${head}button({}, { padding: "huge" });`)).toEqual([`Type '"huge"' is not assignable to type 'Override<SpacingValue, never> | undefined'.`]);
    expect(problems(dir, `${head}button({}, { color: "brand-60" });`)).toEqual([`Type '"brand-60"' is not assignable to type 'Override<ColorsValue, ColorsCondition> | undefined'. Did you mean '"brand-600"'?`]);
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
    expect(offered("button({}, { color: { | } });")).toEqual(["base", "focusVisible", "hover"]);
  });
});
