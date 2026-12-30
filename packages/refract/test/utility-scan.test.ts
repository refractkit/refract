// Which utility classes print (ADR 0007 decision 8, ADR 0002 decision 13): core with a scan given, and the CLI's own `build` and `watch` on files on disk.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { ScanText } from "../src/build";
import { scanAll, scanText, textOf } from "../src/cli/scan";
import type { ScanCache } from "../src/cli/scan";
import { classText } from "../src/cli/report";
import { build as buildFiles, watch } from "../src/node";
import type { Report } from "../src/node";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PKG = fileURLToPath(new URL("..", import.meta.url));
const { css } = (await import(pathToFileURL(join(PKG, "..", "refract-css", "dist", "index.esm.js")).href)) as { css: unknown };
const THEME = {
  format: 2,
  breakpoints: { md: 768, lg: 1024 },
  modes: { theme: ["light", "dark"] },
  colors: { ink: "#0e1117", brand: "#6d28d9", rare: "#ff0000" },
  layout: { spacing: { sm: 8, md: 16, lg: 24 } },
  components: { button: { element: "button", css: { color: { ref: "colors.ink" } } } },
  utilities: { spacing: { at: ["md", "lg"] }, colors: { states: ["hover", "disabled", "group-hover"], at: ["md"], modes: ["dark"] } },
};
const themed = (utilities: R): R => ({ ...THEME, utilities: { ...THEME.utilities, ...utilities } });
/** The classes a sheet has, unescaped and without the prefix, in its order. */
const classesIn = (sheet: string): string[] => [...new Set([...sheet.matchAll(/\.x-((?:[\w-]|\\.)+)/g)].map((m) => m[1]!.replace(/\\(.)/g, "$1")).filter((c) => c !== "button"))];
const textFrom = (text: string, lead = "x-"): ScanText => {
  const t = textOf("a.tsx", text, lead);
  return { files: 1, classes: new Set(t.classes), has: (n) => t.classes.includes(n), word: (w) => t.words.includes(w), literals: (w) => t.literals.get(w) };
};
const run = async (text: string | undefined, o: { theme?: R; config?: R; files?: number; vars?: string[] } = {}) => {
  const scan = text === undefined ? {} : { scan: { files: o.files ?? 1, vars: o.vars ?? [], text: () => textFrom(text) } };
  const r = await build((o.theme ?? THEME) as never, { prefix: "x", adapters: ["css"], ...o.config } as never, { adapters: { css }, packageJson: { name: "app" }, ...scan } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  const sheet = r.outputs["css"]!["theme.css"] as string;
  return { r, sheet, classes: classesIn(sheet) };
};
const ALL = (await run(undefined)).classes;

describe("the text of a file", () => {
  it("a class is bounded by what is no name character, and may be followed by a colon or a dot", () => {
    const classes = (t: string): string[] => textOf("a.tsx", t, "x-").classes;
    expect(classes(`class="x-p-lg-y my-x-p-lg x-p-lgg"`)).not.toContain("x-p-lg");
    for (const t of [`class="a x-p-lg b"`, `'x-p-lg'`, "`x-p-lg ${y}`", "@apply x-p-lg;", "use `x-p-lg`.", "x-p-lg, and", "class=x-p-lg>", "é x-p-lg—", ".x-p-lg:hover{}", "a.x-p-lg.b{}", '"\\nx-p-lg"', "&quot;x-p-lg&quot;", "[x-p-lg]"]) expect(classes(t), t).toContain("x-p-lg");
    for (const t of [`"x-md:hover:bg-ink"`, ".x-md\\:hover\\:bg-ink{}", "x-md:hover:bg-ink:active"]) expect(classes(t), t).toContain("x-md:hover:bg-ink");
    expect(classes(`"x-@card/md:p-lg x-data-state=open:p-lg"`)).toEqual(expect.arrayContaining(["x-@card/md:p-lg", "x-data-state=open:p-lg"]));
  });
  it("a word is an identifier, a string's content or a number, minified code included", () => {
    const words = (t: string): string[] => textOf("a.tsx", t, "x-").words;
    expect(words(`b(p,{padding:"lg",gap:4,rowGap:.5,color:{hover:"accent-hover"}})`)).toEqual(expect.arrayContaining(["padding", "lg", "gap", "4", "rowGap", "0.5", "color", "hover", "accent-hover"]));
    expect(words(`{ margin: "layout.spacing.md", "@card/md": "-md", "data-state=open": 1 }`)).toEqual(expect.arrayContaining(["layout.spacing.md", "card/md", "-md", "data-state=open"]));
    expect(words("kind-lg paddings")).not.toEqual(expect.arrayContaining(["lg"]));
    expect(words("kind-lg paddings")).not.toContain("padding");
  });
});

describe("a property and the literal after it", () => {
  // the theme of these takes sm, md, lg, full and 50; what stands in each form is asked of `padding` or `opacity`
  const theme = { ...THEME, effects: { opacity: { 50: 0.5, base: 1 } }, utilities: { ...THEME.utilities, opacity: true } };
  const carried = async (text: string): Promise<string[]> => {
    const js = (await run(`"x-button"; const size = "lg";\n${text}`, { theme })).r.outputs["css"]!["components/button.js"] as string;
    return [...js.matchAll(/^import _(\w+) from/gm)].map((m) => m[1]!);
  };
  it.each([
    "{ padding: 8 }", "{ padding: 8px }", `{ padding: "8px 12px" }`, `{ 'padding': '8px' }`, `{"padding":8,"x":1}`, `<A padding="inherit" />`, `<A padding="8px" {...rest}>`, "<A padding={4} />", `<A padding={"8px"}>`, "{ padding: 0 }",
    "padding: 0;", "padding: 0 auto;", "padding: 0 !important;", "padding: 8px ${x};", "padding: .5rem 1rem;", "{ padding: 0.5, a }", "{ padding: -8 }", `style="padding: 8px"`, "a{padding:8px}", "{ padding: null }", "{ padding: undefined, a: 1 }",
    "const padding = 4;", "const padding = 4\nconst b = 1", `{ padding: "8px" as const }`, "{ padding: 8 /* a */, b }", "{ padding: 8 // a\n}", `{ padding: "var(--x-spacing-lg)" }`, `{ padding: "x-lg" }`, "f`padding: 8px`", "{\n  // a\n  padding: 8,\n}", "{ padding: 1_000 }",
  ])("no override: %s", async (text) => expect(await carried(text)).toEqual([]));
  it.each([
    `{ padding: "lg" }`, `{ 'padding': 'lg' }`, `<A padding="lg" />`, `<A padding={"lg"} />`, "{ padding: size }", "{ padding: size.lg }", "{ padding: `lg` }", "<A padding=`8`>", "{ padding: f(8) }", `{ padding: a ? "lg" : 8 }`, `{ padding: 8 ? "lg" : 8 }`,
    `{ padding: 8 > a ? "lg" : 8 }`, `{ padding: "8px" || size }`, `{ padding: "l" + "g" }`, `{ padding: "8,lg".split(",")[1] }`, `{ padding: 8 / 2 }`, "{ padding }", "{ padding, a }", "({ padding = 8 }) => button({}, { padding })", `o.padding = "8px"`, "o.padding = 8",
    `["padding"]`, `o["padding"] = 8`, "{ [padding]: 8 }", `o[a ? "padding" : "margin"] = size`, `o[a ? "padding"\n : 8]`, "padding", "f(padding)", "{ padding: { md: size } }", "{ padding: [8, size] }", "{ padding: (8, size) }", "padding += 8", `padding == "8px" ? 1 : 2`,
    "(padding) => 8", "padding >= 8", "padding?: 8", `:padding="8"`, `[padding]="8"`, `v-bind:padding="s"`, `padding="{s}"`, `padding="{{ s }}"`, `padding="<%= s %>"`, `padding="\${s}"`, "padding=${s}", `padding=${"{"}s}`, `.padding="8"`, `@padding="8"`,
    `"{\\"padding\\":\\"lg\\"}"`, "type P = { padding: Size }", `type P = { padding: 8 | "lg" }`, "type P = { padding?: string }", "padding: lg", `{ "padding": s }`, "{ padding: 8 } + { padding: s }", "{ padding: 8%s }", "padding: 8${s}", "padding: 8px${s}", "paddingé: 8, padding", `{ padding: "-lg", margin: "-lg" }`,
  ])("may be one: %s", async (text) => expect(await carried(text)).toContain("spacing"));
  it("a number the property takes counts, as a number, a string and under another spelling", async () => {
    for (const x of ["opacity: 50", `opacity="50"`, "opacity={50}", "opacity: 50;"]) expect(await carried(`{ ${x} }`), x).toEqual(["opacity"]);
    for (const x of ["opacity: 0.5", `opacity="0.5"`, "opacity: 500", "opacity: 50%"]) expect(await carried(`{ ${x} }`), x).toEqual([]);
  });
  it("one file's literal closes nothing another file writes; the classes go by the same rule", async () => {
    const scan = (...texts: string[]) => {
      const dir = project(Object.fromEntries([`"x-button"`, `const size = "lg"`, ...texts].map((t, i) => [`src/${i}.tsx`, t])));
      return buildFiles({ cwd: dir }).then(() => [classesIn(out(dir)).filter((c) => !c.includes(":")), /utilities\/spacing/.test(out(dir, "components/button.js"))] as const);
    };
    expect(await scan("{ padding: 8 }")).toEqual([[], false]);
    for (const texts of [["{ padding: 8 }", "{ padding }"], ["{ padding }", "{ padding: 8 }"]]) expect(await scan(...texts)).toEqual([["p-lg"], true]);
  });
  it("a class in the markup carries the code beside an override of its property with a value nobody can see, and alone doesn't", async () => {
    expect(await carried(`"x-px-sm"; button({}, { paddingInline: fromApi })`)).toEqual(["spacing"]);
    expect(await carried(`"x-md:px-sm"; button({}, { paddingInline: fromApi })`)).toEqual(["spacing"]);
    const bare = async (text: string): Promise<boolean> => /utilities\/spacing/.test((await run(`"x-button"; ${text}`)).r.outputs["css"]!["components/button.js"] as string);
    expect(await bare(`"x-px-sm"; button({}, { paddingInline: fromApi })`)).toBe(true);
    expect(await bare(`button({}, { paddingInline: fromApi })`)).toBe(false);
    for (const x of ["", "{ paddingInline: 8 }", "{ marginInline: fromApi }"]) expect(await bare(`"x-px-sm"; ${x}`), x).toBe(false);
  });
});

describe("core with a scan given", () => {
  it("1. prints every class with no scan, a scan with no text, tokens: all, package, link and content: []", async () => {
    expect(ALL.length).toBeGreaterThan(100);
    const text = "x-p-lg";
    for (const config of [{ adapters: [{ use: "css", tokens: "all" }] }, { package: "@acme/theme" }, { link: true }, { content: [] }]) expect((await run(text, { config })).classes, JSON.stringify(config)).toEqual(ALL);
    const r = await build(THEME as never, { prefix: "x", adapters: ["css"] } as never, { adapters: { css }, packageJson: { name: "app" }, scan: { files: 1, vars: [] } } as never);
    expect(classesIn(r.outputs["css"]!["theme.css"] as string)).toEqual(ALL);
  });
  it("1b. a scan that finds neither a variable nor a class of the theme prints everything, an override alone included", async () => {
    const none = await run(`button({}, { padding: "lg" })`, { files: 0 });
    expect(none.classes).toEqual(ALL);
    expect(none.r.summary!.trimmed).toBeUndefined();
    const one = await run(`"x-p-lg"`, { files: 0 });
    expect(one.classes).toEqual(["p-lg"]);
    // a class is no sign of how the variables are read: all of them print
    expect(one.r.summary!.trimmed).toBeUndefined();
    expect(one.sheet).toContain("--x-color-rare");
    expect(none.r.summary!.classes).toEqual([{ instance: "css", kept: ALL.length, total: ALL.length, noneIn: 1 }]);
  });
  it("2, 6. a written class prints, in the place it has among all, and the tokens of the others go", async () => {
    const { classes, sheet, r } = await run(`<p class="x-hover:bg-brand x-px-lg x-bg-ink x-p-sm x-p-lgg">`);
    expect(classes).toEqual(ALL.filter((c) => ["hover:bg-brand", "px-lg", "bg-ink", "p-sm"].includes(c)));
    expect(sheet).not.toContain("--x-color-rare");
    expect(sheet).toContain("--x-color-brand:");
    expect(r.summary!.trimmed![0]!.tokens).toContain("colors.rare");
  });
  it("3. an override prints by its property, value and condition, in any file and by any name of the property", async () => {
    const { classes } = await run(`const d = { paddingInline: size }; <Card size="lg"/>; button({}, { color: { hover: "brand" } })`);
    expect(classes).toEqual(expect.arrayContaining(["px-lg", "text-brand", "hover:text-brand"]));
    expect(classes).not.toContain("p-lg");
    expect(classes).not.toContain("disabled:text-brand");
    expect(classes).not.toContain("bg-brand");
  });
  it("3b. every class an override may name is found from that override alone", async () => {
    const one = await run(`button({}, { padding: { md: "-md", base: "lg" }, backgroundColor: { "group-hover": "ink", dark: "rare" } })`);
    expect(one.classes).toEqual(expect.arrayContaining(["p-lg", "md:p-lg", "group-hover:bg-ink", "dark:bg-rare"]));
    // every word written: every class of the theme, so none is out of an override's reach
    const every: ScanText = { files: 1, classes: new Set(), has: () => false, word: () => true };
    const r = await build(THEME as never, { prefix: "x", adapters: ["css"] } as never, { adapters: { css }, packageJson: { name: "app" }, scan: { files: 1, vars: [], text: () => every } } as never);
    expect(classesIn(r.outputs["css"]!["theme.css"] as string)).toEqual(ALL);
  });
  it("3c. a value keeps its negative too (it may be negated in code), and a dotted value is the dashed one, as the helper joins it", async () => {
    const theme = { ...THEME, colors: { ...THEME.colors, sea: { 500: "#0ea5e9" } } };
    const { classes } = await run("button({}, { marginInline: -gutter, marginTop: `-${s}`, backgroundColor: \"sea.500\" }); const gutter = \"lg\", s = \"sm\";", { theme });
    expect(classes).toEqual(expect.arrayContaining(["mx-lg", "-mx-lg", "-mt-sm", "bg-sea-500"]));
    // a property built from parts is not found
    expect((await run("button({}, { [`padding${side}`]: \"lg\" })")).classes).not.toContain("pt-lg");
  });
  it("4. a stack prints where it is written in the one order, from prefixes its family lists", async () => {
    const { classes, sheet, r } = await run(`"x-md:hover:bg-brand x-hover:md:bg-ink x-md:lg:p-lg x-md:hover:p-lg x-dark:hover:bg-ink x-md:group-hover:text-ink x-md:md:bg-ink x-md:hover:bg-nope x-p-sm"`);
    expect(new Set(classes)).toEqual(new Set(["md:hover:bg-brand", "p-sm", "dark:hover:bg-ink", "md:group-hover:text-ink"]));
    expect(sheet).toMatch(/\.x-md\\:hover\\:bg-brand:where\(:hover\)/);
    // the model, and what reads it, does not follow the app
    expect(r.model!.rules.some((x) => x.owner.name === "x-md:hover:bg-brand")).toBe(false);
    expect((await run(undefined)).classes.some((c) => c.split(":").length > 2)).toBe(false);
  });
  it("5. keep only adds: its classes to those of a scan, its stacks to all of them where every class prints", async () => {
    const theme = themed({ keep: ["p-lg", "md:hover:bg-brand"] });
    expect(new Set((await run(`"x-p-sm"`, { theme })).classes)).toEqual(new Set(["p-lg", "md:hover:bg-brand", "p-sm"]));
    expect(new Set((await run("nothing", { theme, files: 0 })).classes)).toEqual(new Set([...ALL, "md:hover:bg-brand"]));
    for (const config of [{}, { content: [] }, { package: "@acme/theme" }, { adapters: [{ use: "css", tokens: "all" }] }]) expect(new Set((await run(undefined, { theme, config })).classes)).toEqual(new Set([...ALL, "md:hover:bg-brand"]));
  });
  it("5c. keep across extends adds up, each name once; null in the child removes the parent's", async () => {
    const chain = (keep: unknown): R => ({ format: 2, extends: { format: 2, extends: themed({ keep: ["p-lg", "m-sm"] }), utilities: { keep: ["m-sm", "pt-md"] } }, utilities: { keep } });
    expect(new Set((await run(`"x-p-sm"`, { theme: chain(["md:hover:bg-brand", "p-lg"]) })).classes)).toEqual(new Set(["p-sm", "p-lg", "m-sm", "pt-md", "md:hover:bg-brand"]));
    expect((await run(`"x-p-sm"`, { theme: chain(null) })).classes).toEqual(["p-sm"]);
    const last = await run(undefined, { theme: chain(["nope-x"]) });
    expect(last.r.messages.filter((m) => m.code === "value.utility-keep-unknown").map((m) => m.path)).toEqual(["utilities.keep[3]"]);
  });
  it("5b. a keep name that is no class is a warning with the nearest name", async () => {
    const { r } = await run(undefined, { theme: themed({ keep: ["p-lgg", "x-p-lg", "hover:md:bg-ink", "md:hover:bg-brnd", "p-lg", "zzzzzz"] }) });
    const got = r.messages.filter((m) => m.code === "value.utility-keep-unknown");
    expect(got.map((m) => [m.level, m.path, /^write "([^"]+)"/.exec(m.fix ?? "")?.[1]])).toEqual([
      ["warning", "utilities.keep[0]", "p-lg"],
      ["warning", "utilities.keep[1]", "p-lg"],
      ["warning", "utilities.keep[2]", "md:hover:bg-ink"],
      ["warning", "utilities.keep[3]", "md:hover:bg-brand"],
      ["warning", "utilities.keep[5]", undefined],
    ]);
    expect(r.messages.some((m) => m.path.startsWith("utilities.keep") && m.code === "build.not-yet")).toBe(false);
  });
  it("6b. brands and child themes the same", async () => {
    const brands = { ...THEME, brands: { sea: { colors: { brand: "#0ea5e9", rare: "#00ff00" } } } };
    const b = await run(`"x-bg-brand"`, { theme: brands });
    expect(b.classes).toEqual(["bg-brand"]);
    const sheets = Object.entries(b.r.outputs["css"]!).flatMap(([f, x]) => (f.endsWith(".css") ? [x as string] : [])).join("\n");
    expect(sheets.match(/--x-color-brand:/g)!.length).toBeGreaterThan(1);
    expect(sheets).not.toContain("--x-color-rare");
    const child = await run(`"x-m-xl x-p-lg"`, { theme: { format: 2, extends: THEME, layout: { spacing: { xl: 32 } } } });
    expect(new Set(child.classes)).toEqual(new Set(["m-xl", "p-lg"]));
  });
  it("9. the summary has how many of how many", async () => {
    expect((await run(`"x-p-lg x-md:hover:bg-brand"`)).r.summary!.classes).toEqual([{ instance: "css", kept: 2, total: ALL.length + 1, overrides: [] }]);
    expect((await run(undefined, { theme: themed({ keep: ["p-lg"] }) })).r.summary!.classes).toBeUndefined();
    expect((await run(undefined)).r.summary!.classes).toBeUndefined();
  });
});

describe("the override code of the helpers follows the scan", () => {
  const { utilities: _none, ...PLAIN } = THEME;
  type Out = { button: string; runtime: string; css: Record<string, string> };
  const helpers = async (text: string | undefined, o: Parameters<typeof run>[1] = {}): Promise<Out> => {
    const css = (await run(text, o)).r.outputs["css"] as Record<string, string>;
    return { button: css["components/button.js"]!, runtime: css["_runtime.js"]!, css };
  };
  const families = (x: Out): string[] => [...x.button.matchAll(/^import _\w+ from "\.\.\/utilities\/(\w+)\.js";$/gm)].map((m) => m[1]!);
  it("no override: the component module is the one of a theme without utilities", async () => {
    const none = await helpers(`"x-button x-p-lg"`);
    const plain = await helpers(undefined, { theme: PLAIN });
    expect(none.button).toBe(plain.button);
    expect(none.runtime).not.toContain("overrideClasses");
    // the same with states and axes, which the module lists for development
    const button = { button: { element: "button", css: { padding: { ref: "layout.spacing.sm" }, color: { ref: "colors.ink" } }, axes: { size: { a: {}, b: { css: { padding: 4 } } } }, states: { hover: { css: { color: "red" } } } } };
    expect((await helpers(`"x-button"`, { theme: { ...THEME, components: button } })).button).toBe((await helpers(undefined, { theme: { ...PLAIN, components: button } })).button);
  });
  it("the families an override of which is found, by the rule that prints their classes, or of which keep names a class", async () => {
    const theme = (keep: string[]): R => themed({ keep });
    for (const [text, o, want] of [
      [`"x-button"; button({}, { padding: "lg" })`, {}, ["spacing"]],
      [`"x-button"; button({}, { color: { hover: "ink" } })`, {}, ["colors"]],
      [`"x-button"; button({}, { color: "ink", gap: "sm" })`, {}, ["spacing", "colors"]],
      [`"x-button"; const padding = 4;`, {}, []],
      [`"x-button x-p-lg x-hover:bg-ink"`, {}, []],
      [`"x-button"`, { theme: theme(["p-lg"]) }, ["spacing"]],
      [`"x-button"`, { theme: theme(["md:hover:bg-ink"]) }, ["colors"]],
      // where every class prints, every family
      [undefined, {}, ["spacing", "colors"]],
      ["nothing", { files: 0 }, ["spacing", "colors"]],
      [`"x-button"`, { config: { content: [] } }, ["spacing", "colors"]],
      [`"x-button"`, { config: { package: "@acme/theme" } }, ["spacing", "colors"]],
      [`"x-button"`, { config: { adapters: [{ use: "css", tokens: "all" }] } }, ["spacing", "colors"]],
    ] as [string | undefined, R, string[]][]) expect(families(await helpers(text, o)).sort(), `${text} ${JSON.stringify(o)}`).toEqual([...want].sort());
  });
  it("the types, the files and the manifest are the same whatever is found", async () => {
    const texts = [`"x-button"`, `"x-button"; button({}, { padding: "lg" })`, undefined];
    const all = await Promise.all(texts.map((t) => run(t)));
    const types = (r: (typeof all)[number]): [string, unknown][] => Object.entries(r.r.outputs["css"]!).filter(([f]) => f.endsWith(".d.ts") || f.startsWith("utilities/"));
    for (const x of all) {
      expect(types(x)).toEqual(types(all[2]!));
      expect(Object.keys(x.r.outputs["css"]!)).toEqual(Object.keys(all[2]!.r.outputs["css"]!));
      expect(JSON.parse(x.r.files["manifest.json"] as string)["utilities"]).toEqual(JSON.parse(all[2]!.r.files["manifest.json"] as string)["utilities"]);
    }
  });
});

// ---- files on disk

const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const put = (dir: string, file: string, text: string): void => (mkdirSync(dirname(join(dir, file)), { recursive: true }), writeFileSync(join(dir, file), text));
const project = (files: Record<string, string>, theme: R = THEME): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-utility-scan-"));
  made.push(dir);
  put(dir, "package.json", JSON.stringify({ name: "x", private: true, type: "module" }));
  put(dir, "theme.json", JSON.stringify(theme));
  for (const [f, t] of Object.entries(files)) put(dir, f, t);
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  symlinkSync(join(PKG, "..", "refract-css"), join(dir, "node_modules", "@refractkit", "css"), "dir");
  return dir;
};
const out = (dir: string, file = "theme.css"): string => readFileSync(join(dir, "refract", file), "utf8");

describe("the CLI on files on disk", () => {
  it("the build line counts the classes only where some print, or all do for want of a sign of the theme", async () => {
    const line = (files: Record<string, string>): string => {
      const dir = project(files);
      return execFileSync("node", [join(PKG, "dist", "cli", "bin.cjs"), "build"], { cwd: dir, encoding: "utf8" });
    };
    expect(line({ "src/A.tsx": `"x-button"` })).not.toContain("utility classes:");
    expect(line({ "src/A.tsx": `"x-p-lg"` })).toContain(`utility classes: 1 of ${ALL.length} printed`);
    expect(line({ "src/A.tsx": `a` })).toContain(`utility classes: all ${ALL.length} printed`);
  });
  it("the same files give the same modules, listed in any order", () => {
    const texts = [`"x-button"`, `const padding = size;`, `color: "ink"`, `<A size="lg" />`].map((t) => textOf("a.tsx", t, "x-"));
    const scan = (list: typeof texts): ScanText => ({ files: 4, classes: new Set(list.flatMap((t) => t.classes)), has: (n) => list.some((t) => t.classes.includes(n)), word: (w) => list.some((t) => t.words.includes(w)) });
    const make = async (list: typeof texts) => (await build(THEME as never, { prefix: "x", adapters: ["css"] } as never, { adapters: { css }, packageJson: { name: "app" }, scan: { files: 1, vars: [], text: () => scan(list) } } as never)).outputs["css"];
    return Promise.all([make(texts), make([...texts].reverse())]).then(([a, b]) => expect(a).toEqual(b));
  });
  it("2, 3, 4, 5, 9. classes, overrides across files, stacks and keep; the summary counts them", async () => {
    const dir = project(
      {
        "src/App.tsx": `export const A = () => <p className="x-p-sm x-md:hover:bg-ink">a</p>;`,
        "src/Box.tsx": `export const Box = ({ gap }) => button({}, { marginInline: gap });`,
        "src/Use.vue": `<Box gap="lg" />`,
        "src/a.css": `.a { @apply x-text-ink; color: var(--x-color-brand); }`,
        "README.md": "Use `x-mb-md`.",
        "refract.config.json": JSON.stringify({ themes: ["./theme.json"], adapters: ["css"], prefix: "x" }),
      },
      themed({ keep: ["pt-lg"] }),
    );
    const r = await buildFiles({ cwd: dir });
    expect(r.ok).toBe(true);
    const classes = classesIn(out(dir));
    expect(classes).toEqual(expect.arrayContaining(["p-sm", "md:hover:bg-ink", "mx-lg", "text-ink", "mb-md", "pt-lg"]));
    expect(classes.length).toBeLessThan(30);
    expect(out(dir)).not.toContain("--x-color-rare");
    const summary = JSON.stringify(r.result);
    expect(summary).toContain(`"classes":[{"instance":"css","kept":${classes.length},"total":${ALL.length + 1},"overrides":["spacing"]}]`);
  });
  it("1. an app that names nothing of the theme, content: [] and a published theme print every class", async () => {
    const files = { "src/App.tsx": `export const A = () => <p>a</p>;` };
    const plain = project(files);
    await buildFiles({ cwd: plain });
    expect(classesIn(out(plain))).toEqual(ALL);
    for (const more of [{ content: [] }, { package: "@acme/theme" }]) {
      const dir = project({ "src/App.tsx": `"x-p-sm"`, "refract.config.json": JSON.stringify({ themes: ["./theme.json"], adapters: ["css"], prefix: "x", ...more }) });
      const r = await buildFiles({ cwd: dir });
      expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
      const file = join(dir, r.result!.files.map((f) => f.path).find((f) => f.endsWith("theme.css"))!);
      expect(classesIn(readFileSync(file, "utf8")), JSON.stringify(more)).toEqual(ALL);
    }
  });
  it("1c. an app that puts variable names together in code keeps every variable, with utilities and without; a file that reads one by name starts the trimming, the same in both", async () => {
    const vars = async (files: Record<string, string>, utilities: unknown): Promise<string[]> => {
      const { utilities: _, ...plain } = THEME;
      const dir = project({ ...files, "refract.config.json": JSON.stringify({ themes: ["./theme.json"], adapters: ["css"], prefix: "x" }) }, utilities === undefined ? plain : { ...THEME, utilities });
      expect((await buildFiles({ cwd: dir })).ok).toBe(true);
      return [...new Set([...out(dir).matchAll(/(--x-[\w-]+):/g)].map((m) => m[1]!))].sort();
    };
    const helper = `import button from "../refract/components/button.js";\nexport const tone = (role) => ({ className: button().className, style: { color: \`var(--\${"x"}-color-\${role})\` } });`;
    const built = `export const tone = (role) => \`var(--x-color-\${role})\`;`;
    const all = await vars({ "src/a.ts": "" }, undefined);
    expect(all).toContain("--x-color-rare");
    for (const files of [{ "src/a.ts": helper }, { "src/a.css": `@import "../refract/theme.css";` }, { "src/a.tsx": `<p class="x-p-lg x-bg-ink">` }, { "index.html": `<a class="x-button">` }] as Record<string, string>[])
      for (const u of [undefined, true, THEME.utilities]) expect(await vars(files, u), JSON.stringify([files, u])).toEqual(all);
    for (const files of [{ "src/a.css": `.a { color: var(--x-color-ink) }` }, { "src/a.ts": built }] as Record<string, string>[]) {
      const off = await vars(files, undefined);
      for (const u of [true, THEME.utilities]) expect(await vars(files, u), JSON.stringify([files, u])).toEqual(off);
    }
    expect((await vars({ "src/a.css": `.a { color: var(--x-color-ink) }` }, true)).length).toBeLessThan(all.length);
  });
  it("3d. an app that writes only overrides is trimmed when a file imports the theme's output; one that does not prints all, and the line says so", async () => {
    const use = `button({}, { padding: "lg" })`;
    const built = async (files: Record<string, string>, config: R = {}): Promise<{ classes: string[]; summary: string; sheet: string }> => {
      const dir = project({ ...files, "refract.config.json": JSON.stringify({ themes: ["./theme.json"], adapters: ["css"], prefix: "x", ...config }) });
      const r = await buildFiles({ cwd: dir });
      expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
      return { classes: classesIn(out(dir)), summary: JSON.stringify(r.result), sheet: out(dir) };
    };
    for (const line of [
      `import button from "@refract-theme/components/button";`,
      `import {\n  a,\n} from '../refract/components/button.js';`,
      `import button from "~/refract/components/button";`,
      `const b = require("../refract/index.cjs");`,
      `const b = await import("../refract/index.js");`,
      `export { default } from "../refract/components/button";`,
    ]) {
      const r = await built({ "src/A.tsx": `${line}\n${use}` });
      expect(r.classes, line).toEqual(["p-lg", "lg:p-lg"]);
      expect(r.sheet, line).toContain("--x-color-rare");
    }
    for (const [f, text] of [["src/a.css", `@import url("../refract/theme.css");`], ["index.html", `<link rel="stylesheet" href="/refract/theme.css">`]] as const) expect((await built({ "src/A.tsx": use, [f]: text })).classes.length, f).toBeLessThan(4);
    expect((await built({ "src/A.tsx": `import b from "@kit/components/button"; ${use}` }, { alias: "@kit" })).classes.length).toBeLessThan(4);
    // not an import of the theme: a comment, a README, another package, a folder with a like name
    for (const files of [{ "src/A.tsx": `// import "@refract-theme/theme.css"\n${use}` }, { "README.md": `import "@refract-theme/theme.css"`, "src/A.tsx": use }, { "src/A.tsx": `import x from "@refractkit/core"; import y from "./refract/x"; import z from "refract"; ${use}` }] as Record<string, string>[]) {
      const r = await built(files);
      expect(r.classes, JSON.stringify(files)).toEqual(ALL);
      expect(r.sheet).toContain("--x-color-rare");
      expect(r.summary).toMatch(new RegExp(`"classes":\\[\\{"instance":"css","kept":${ALL.length},"total":${ALL.length},"noneIn":\\d+\\}\\]`));
    }
    expect(classText({ instance: "css", kept: 621, total: 621, noneIn: 14 })).toBe("utility classes: all 621 printed (no class, variable or import of the theme in the 14 files read; if the app is in another folder, name its files in content)");
    // a component's or a part's class is a sign; with no prefix it is a word like any other
    const card = { ...THEME, components: { ...THEME.components, card: { parts: { root: { css: { color: "red" } }, title: { css: { color: "red" } } } } } };
    for (const [prefix, cls, sign] of [["x", "x-button", true], ["x", "x-card-title", true], ["x", "x-buttons", false], ["", "button", false]] as const) {
      const dir = project({ "index.html": `<a class="${cls}">`, "refract.config.json": JSON.stringify({ themes: ["./theme.json"], adapters: ["css"], prefix }) }, card);
      const r = await buildFiles({ cwd: dir });
      const [c] = (r.result as R)["themes"]?.[0]?.summary?.classes ?? JSON.parse(/"classes":(\[\{"instance".*?\}\])/.exec(JSON.stringify(r.result))![1]!);
      expect([c.kept, c.noneIn], cls).toEqual(sign ? [0, undefined] : [c.total, 2]);
    }
  });
  it("3h. tokens: used written out, and no file that reads a variable: the note says so", async () => {
    const dir = project({ "src/A.tsx": `"x-p-lg"`, "refract.config.json": JSON.stringify({ themes: ["./theme.json"], adapters: [{ use: "css", tokens: "used" }], prefix: "x" }) });
    const r = await buildFiles({ cwd: dir });
    expect(r.messages.filter((m) => m.code === "config.tokens-used-without-scan").map((m) => m.problem)).toEqual(['tokens: "used" is set on css and no scanned file reads a variable of the theme by name: every token is printed']);
    expect(classesIn(out(dir))).toEqual(["p-lg"]);
  });
  it("3e. styles, prose, data, pictures and a page with no script write no override; every other file may, and a class counts in all", async () => {
    const over = `padding "lg"`;
    const app = `import "@refract-theme/theme.css";`;
    for (const [f, text, found] of [
      ...["a.css", "a.scss", "a.sass", "a.less", "a.styl", "a.md", "a.txt", "a.svg", "a.html"].map((x) => [x, over, false] as const),
      ["b.html", `<script>${over}</script>`, true] as const,
      ...["a.mdx", "a.vue", "a.svelte", "a.astro", "a.php", "a.whatever", "Makefile"].map((x) => [x, over, true] as const),
    ]) {
      const dir = project({ "src/A.tsx": app, [`src/${f}`]: `${text} x-m-sm` });
      await buildFiles({ cwd: dir });
      const classes = classesIn(out(dir));
      expect([f, classes.includes("p-lg"), classes.includes("m-sm")]).toEqual([f, found, true]);
    }
  });
  it("3i. the token types a build writes beside the theme are no overrides: a second build prints the same", async () => {
    const dir = project({ "src/A.tsx": `import "@refract-theme/theme.css"; const label = "padding";` });
    await buildFiles({ cwd: dir });
    const first = out(dir);
    expect(existsSync(join(dir, "theme.tokens.d.ts"))).toBe(true);
    await buildFiles({ cwd: dir });
    expect(out(dir)).toBe(first);
  });
  it("3f. a theme file reached by extends counts for its classes only, listed by content too", async () => {
    for (const content of [undefined, ["./parent.json"]]) {
      const dir = project({ "src/A.tsx": `import "@refract-theme/theme.css";`, "parent.json": JSON.stringify({ ...THEME, $description: "x-m-sm", components: { tag: { css: { padding: { ref: "layout.spacing.lg" } } } } }), "refract.config.json": JSON.stringify({ themes: ["./theme.json"], adapters: ["css"], prefix: "x", ...(content !== undefined && { content }) }) }, { format: 2, extends: "./parent.json" });
      const r = await buildFiles({ cwd: dir });
      expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
      expect(classesIn(out(dir)).filter((c) => c !== "tag")).toEqual(["m-sm"]);
    }
  });
  it("3g. the empty prefix: an import and an override trim, words in styles do not count, the theme's own words are no sign of use", async () => {
    const config = JSON.stringify({ themes: ["./theme.json"], adapters: ["css"], prefix: "" });
    const bare = (dir: string): string[] => [...new Set([...out(dir).matchAll(/\.((?:[\w-]|\\.)+)(?=[:,\s{])/g)].map((m) => m[1]!.replace(/\\(.)/g, "$1")))].filter((c) => /^(?:[\w-]+:)*-?[mp][trblxyse]?-/.test(c));
    const apply = { ...THEME, components: { button: { element: "button", apply: "p-lg" } } };
    const used = project({ "src/A.tsx": `import "@refract-theme/theme.css"; button({}, { margin: "sm" })`, "src/a.css": `.a { padding: md; }`, "refract.config.json": config });
    expect((await buildFiles({ cwd: used })).ok).toBe(true);
    expect(bare(used)).toContain("m-sm");
    expect(bare(used).some((c) => c.includes("p-md"))).toBe(false);
    const not = project({ "src/A.tsx": `nothing here`, "refract.config.json": config }, apply);
    expect((await buildFiles({ cwd: not })).ok).toBe(true);
    expect(bare(not)).toContain("p-md");
  });
  it("2b. the theme's own include files: a class in one counts, its properties and values are no override", async () => {
    const dir = project({ "src/App.tsx": `"x-p-sm"`, "src/tag.theme.json": JSON.stringify({ components: { tag: { css: { margin: { ref: "layout.spacing.lg" }, color: { ref: "colors.brand" } } } } }), "refract.config.json": JSON.stringify({ themes: [{ theme: "./theme.json", include: ["./src/tag.theme.json"] }], adapters: ["css"], prefix: "x" }) });
    expect((await buildFiles({ cwd: dir })).ok).toBe(true);
    expect(classesIn(out(dir)).filter((c) => c !== "tag")).toEqual(["p-sm"]);
  });
  it("7. the manifest, the helpers' types and the utilities modules are the same whatever the app writes", async () => {
    const a = project({ "src/App.tsx": `"x-p-sm"` });
    const b = project({ "src/App.tsx": `"x-p-lg x-md:hover:bg-ink x-text-rare"` });
    await buildFiles({ cwd: a });
    await buildFiles({ cwd: b });
    expect(readFileSync(join(a, "refract", "components/button.js"), "utf8")).not.toContain("utilities");
    const names = (JSON.parse(out(a, "manifest.json")) as R);
    const other = (JSON.parse(out(b, "manifest.json")) as R);
    expect(names["utilities"]).toEqual(other["utilities"]);
    let compared = 0;
    for (const f of Object.keys(names["files"] ?? {}).concat("components/button.js", "components/button.d.ts", "utilities/spacing.js", "utilities/colors.js", "utilities/colors.d.ts")) {
      if (!/\.(js|d\.ts)$/.test(f) || /derivations/.test(f) || !existsSync(join(a, "refract", f))) continue;
      expect(out(a, f), f).toBe(out(b, f));
      compared++;
    }
    expect(compared).toBeGreaterThan(1);
  });
  it("8. watch: a class and then an override typed in a file print after the save; a save with nothing new writes no file", async () => {
    const dir = project({ "src/App.tsx": `"x-p-sm"` });
    const seen: Report[] = [];
    let wake = (): void => undefined;
    const next = async (n: number): Promise<Report> => {
      const until = setTimeout(() => wake(), 30000);
      while (seen.length < n) {
        await new Promise<void>((done) => (wake = done));
        if (seen.length < n && !until.hasRef()) break;
      }
      clearTimeout(until);
      return seen[n - 1]!;
    };
    const w = watch({ cwd: dir, onResult: (r) => (seen.push(r), wake()) });
    try {
      expect((await next(1)).ok).toBe(true);
      expect(classesIn(out(dir))).toEqual(["p-sm"]);
      put(dir, "src/App.tsx", `"x-p-sm x-md:hover:bg-ink"`);
      await next(2);
      expect(classesIn(out(dir))).toEqual(["p-sm", "md:hover:bg-ink"]);
      put(dir, "src/New.tsx", `button({}, { marginInline: "lg" })`);
      expect(out(dir, "components/button.js")).not.toContain("utilities");
      expect(out(dir, "_runtime.js")).not.toContain("overrideClasses");
      const first = await next(3);
      expect(classesIn(out(dir))).toContain("mx-lg");
      // the first override brings its code, in the same run
      expect(out(dir, "components/button.js")).toContain('import _spacing from "../utilities/spacing.js";');
      expect(out(dir, "components/button.js")).not.toContain("_colors");
      expect(out(dir, "_runtime.js")).toContain("overrideClasses");
      expect(first.result!.files.map((f) => f.path).join()).toMatch(/_runtime\.js.*components\/button\.js|components\/button\.js.*_runtime\.js/);
      const before = statSync(join(dir, "refract", "theme.css")).mtimeMs;
      // (a run that only the scan asked for and that changes nothing is silent, so the theme file is saved too)
      put(dir, "src/New.tsx", `button({}, { marginInline: "lg" }); // again`);
      put(dir, "theme.json", `${JSON.stringify(THEME)}\n`);
      const same = await next(4);
      expect(same.result?.files ?? []).toEqual([]);
      expect(statSync(join(dir, "refract", "theme.css")).mtimeMs).toBe(before);
    } finally {
      await w.close();
    }
  }, 60000);
  it("8b. the cache reads only a changed file again, for the names and for the text", () => {
    const dir = project({ "src/a.tsx": `"x-p-sm"`, "src/b.tsx": `"x-p-lg"` });
    const cache: ScanCache = new Map();
    const go = (): ScanText => scanText(dir, scanAll(dir, ["**/*"], "x", [], cache, []).read, "x", { cache });
    expect(go().has("x-p-sm")).toBe(true);
    const kept = new Map([...cache].map(([k, v]) => [k, v.text]));
    put(dir, "src/b.tsx", `"x-p-md, and more"`);
    const text = go();
    expect([text.has("x-p-sm"), text.has("x-p-md"), text.has("x-p-lg")]).toEqual([true, true, false]);
    const again = [...cache].filter(([k, v]) => v.text !== kept.get(k)).map(([k]) => k.split("/").pop());
    expect(again).toEqual(["b.tsx"]);
  });
  it("a theme without utilities asks for no text: the files are read once, for the variable names", async () => {
    const { utilities: _, ...plain } = THEME;
    let asked = 0;
    const r = await build(plain as never, { prefix: "x", adapters: ["css"] } as never, { adapters: { css }, packageJson: { name: "app" }, scan: { files: 1, vars: [], text: () => (asked++, textFrom("x-p-lg")) } } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(asked).toBe(0);
  });
});
