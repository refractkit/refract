// M1.T6.S16 run 2 (ADR 0010 decision 1 "each adapter states its targets", ADR 0003 decision 8): the CSS adapter prints only what its targets hold. The contract is the three version floors, not the label "Baseline 2024" (Q997): Chrome and Edge 125,
// Safari 18, Firefox 128. The check parses every `.css` file the adapter prints for the goldens and the examples corpus and fails on: an `@scope`, an at-rule outside the list below, a function outside the list below (in a value, and in an at-rule's
// parameters), a pseudo-class or pseudo-element outside the lists below, and a relative colour (`oklch(from ...)`) or `color-mix()` that is not in a live tree (a token the model prints as an expression: a live seed, a source over `{ external }`
// or `{ var }`). Properties and their values are not checked (a property an engine drops is the browser gate's to find). No browser needed.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { defineAdapter } from "@refractkit/core/adapter";
import type { Core, ThemeModel } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { PREFIXED } from "../src/parts.ts";


/** At-rules the printer may write. `@scope` is not here (ADR 0003 decision 8: Firefox 146); `@starting-style` (Firefox 129 is above the floor of 128), `@view-transition` and the like are outside the floors. */
export const AT_RULES = ["charset", "container", "font-face", "import", "keyframes", "layer", "media", "property", "supports"] as const;
/** Functions the printer may write in a value (lower case); each holds in Chrome 125, Safari 18 and Firefox 128. `round()`/`mod()`/`rem()` are the ones that set Chrome's floor; `light-dark()` is Chrome 123, Safari 17.5, Firefox 120. `abs()` and `sign()` are left out (Firefox 118 has them, but nothing prints them: they come in with the build that needs them), as are `cross-fade()` and `selector()` (an at-rule parameter, below). `attr()` is allowed only in `content`. */
export const FUNCTIONS = [
  "calc", "clamp", "min", "max", "round", "mod", "rem", "pow", "sqrt", "hypot", "log", "exp", "sin", "cos", "tan", "asin", "acos", "atan", "atan2",
  "var", "env", "url", "format", "local", "tech", "light-dark", "oklch", "oklab", "lch", "lab", "hsl", "hsla", "hwb", "rgb", "rgba", "color", "color-mix",
  "linear-gradient", "radial-gradient", "conic-gradient", "repeating-linear-gradient", "repeating-radial-gradient", "repeating-conic-gradient", "image-set",
  "cubic-bezier", "linear", "steps", "translate", "translatex", "translatey", "translatez", "translate3d", "scale", "scalex", "scaley", "scalez", "scale3d", "rotate", "rotatex", "rotatey", "rotatez", "rotate3d",
  "skew", "skewx", "skewy", "matrix", "matrix3d", "perspective", "blur", "brightness", "contrast", "drop-shadow", "grayscale", "hue-rotate", "invert", "opacity", "saturate", "sepia",
  "minmax", "repeat", "fit-content", "counter", "counters", "rect", "xywh", "inset", "circle", "ellipse", "polygon", "path",
] as const;
/** The functions an at-rule's parameters may hold (`@supports selector(...)`, a media query's `calc()`); `@container style(...)` and `scroll-state()` are outside the floors (Firefox has neither at 128). */
export const PARAM_FUNCTIONS = ["calc", "min", "max", "clamp", "env", "var", "selector"] as const;
/** Pseudo-classes the printer may write; each holds in all three floors (`:has()` is Firefox 121, `:popover-open` Firefox 125, `:user-invalid` Chrome 119). Nesting (`&`) is Baseline 2023 and allowed. */
export const PSEUDO_CLASSES = [
  "root", "host", "host-context", "not", "is", "where", "has", "hover", "active", "focus", "focus-visible", "focus-within", "disabled", "enabled", "checked", "indeterminate", "required", "optional", "read-only", "read-write",
  "placeholder-shown", "first-child", "last-child", "only-child", "nth-child", "nth-last-child", "nth-of-type", "nth-last-of-type", "first-of-type", "last-of-type", "only-of-type", "empty", "target", "link", "visited", "any-link",
  "lang", "dir", "defined", "popover-open", "modal", "fullscreen", "valid", "invalid", "user-valid", "user-invalid", "in-range", "out-of-range", "default", "autofill", "scope", "first", "left", "right",
] as const;
/** Pseudo-elements the printer may write; a vendor-prefixed one (`::-webkit-...`) is allowed as a documented fallback. */
export const PSEUDO_ELEMENTS = ["before", "after", "placeholder", "selection", "marker", "backdrop", "first-line", "first-letter", "file-selector-button", "cue"] as const;
const RELATIVE = /\b(?:oklch|oklab|lch|lab|hsl|hwb|rgb|color)\(\s*from\s/i;
const MIX = /\bcolor-mix\(/i;

interface Seen {
  file: string;
  atRules: string[];
  functions: string[];
  /** Functions in at-rule parameters. */
  paramFunctions: string[];
  pseudoClasses: string[];
  pseudoElements: string[];
  /** `attr()` outside `content`. */
  attrs: string[];
  /** Declarations holding a relative colour or color-mix(): the property and its value. */
  relative: { prop: string; value: string }[];
  /** A property the floors need prefixed (`PREFIXED`), written without its prefixed twin in the same rule (Q1001). */
  unprefixed: string[];
}
const strip = (v: string): string => v.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""').replace(/\/\*[\s\S]*?\*\//g, "");

/** What one printed file uses. */
export function scan(file: string, text: string): Seen {
  const seen: Seen = { file, atRules: [], functions: [], paramFunctions: [], pseudoClasses: [], pseudoElements: [], attrs: [], relative: [], unprefixed: [] };
  postcss.parse(text).walk((n) => {
    if (n.type === "atrule") {
      seen.atRules.push(n.name.toLowerCase());
      for (const m of strip(n.params).matchAll(/([a-zA-Z][\w-]*)\(/g)) seen.paramFunctions.push(m[1]!.toLowerCase());
    }
    if (n.type === "rule" && !(n.parent?.type === "atrule" && /keyframes$/i.test((n.parent as postcss.AtRule).name))) {
      // an escaped character is part of a name, not syntax: `.df-md\:p-md` is one class
      const sel = strip(n.selector).replace(/\\./g, "_").replace(/\[[^\]]*\]/g, "");
      for (const m of sel.matchAll(/(::?)(-?[a-zA-Z][\w-]*)/g)) (m[1] === "::" ? seen.pseudoElements : seen.pseudoClasses).push(m[2]!.toLowerCase());
    }
    if (n.type !== "decl") return;
    const v = strip(n.value);
    for (const m of v.matchAll(/([a-zA-Z][\w-]*)\(/g)) (m[1]!.toLowerCase() === "attr" ? (n.prop.toLowerCase() === "content" ? [] : seen.attrs) : seen.functions).push(m[1]!.toLowerCase());
    const need = PREFIXED[n.prop.toLowerCase()];
    if (need !== undefined && !(n.parent?.nodes ?? []).some((x) => x.type === "decl" && x.prop.toLowerCase() === `${need}${n.prop.toLowerCase()}`)) seen.unprefixed.push(n.prop);
    if (RELATIVE.test(v) || MIX.test(v)) seen.relative.push({ prop: n.prop, value: n.value });
  });
  return seen;
}

/** The problems with what a theme's printed files use: names of at-rules and functions out of the list, and a relative colour on a variable that is not an expression entry of the model. */
export function problems(seen: Seen[], model: ThemeModel, core: Core, prefix: string): string[] {
  const out: string[] = [];
  const live = new Set(core.values(model).filter((e) => (e as { print?: string }).print === "expression").map((e) => core.variableName(e.path, { prefix })));
  const atOk = new Set<string>(AT_RULES), fnOk = new Set<string>(FUNCTIONS);
  for (const s of seen) {
    for (const a of new Set(s.atRules)) if (!atOk.has(a)) out.push(`${s.file}: @${a} is outside the allow-list (${a === "scope" ? "ADR 0003 decision 8: @scope is not used" : "not Baseline 2024"})`);
    for (const f of new Set(s.functions)) if (!fnOk.has(f)) out.push(`${s.file}: ${f}() is outside the allow-list`);
    for (const f of new Set(s.paramFunctions)) if (!(PARAM_FUNCTIONS as readonly string[]).includes(f)) out.push(`${s.file}: ${f}() in an at-rule's parameters is outside the allow-list`);
    if (s.attrs.length > 0) out.push(`${s.file}: attr() outside content`);
    for (const k of new Set(s.pseudoClasses)) if (!(PSEUDO_CLASSES as readonly string[]).includes(k) && !k.startsWith("-")) out.push(`${s.file}: :${k} is outside the allow-list`);
    for (const k of new Set(s.pseudoElements)) if (!(PSEUDO_ELEMENTS as readonly string[]).includes(k) && !k.startsWith("-")) out.push(`${s.file}: ::${k} is outside the allow-list`);
    for (const k of new Set(s.unprefixed)) out.push(`${s.file}: ${k} is printed without ${PREFIXED[k]}${k}, which the floors need (Q1001)`);
    for (const r of s.relative) if (!live.has(r.prop)) out.push(`${s.file}: ${r.prop} holds a relative colour or color-mix() but is not in a live tree: ${r.value}`);
  }
  return out;
}

const cssFiles = (outputs: Record<string, Record<string, string | Uint8Array> | undefined>): [string, string][] =>
  Object.values(outputs).flatMap((o) => Object.entries(o ?? {}).filter(([k, v]) => k.endsWith(".css") && typeof v === "string") as [string, string][]);

/** Builds a theme with the css adapter and a spy that keeps the root model and core; a build error is the result (`undefined`). */
async function printed(theme: Record<string, unknown>, prefix: string, extra: Record<string, unknown> = {}, config: Record<string, unknown> = {}) {
  let kept: { model: ThemeModel; core: Core } | undefined;
  const spy = defineAdapter({ ...css, print: (model, core, ctx) => ((kept ??= ctx.brand === undefined ? { model, core } : kept), css.print(model, core, ctx)) });
  const r = await build(theme as never, { prefix, adapters: [{ use: "css", ...extra }], ...config } as never, { adapters: { css: spy }, ...("theme" in config ? { theme: (config["themes"] as { name: string }[])[0]!.name } : {}) } as never);
  if (r.messages.some((m) => m.level === "error") || kept === undefined) return undefined;
  return { files: cssFiles(r.outputs as never), ...kept };
}

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const check = (p: NonNullable<Awaited<ReturnType<typeof printed>>>, prefix: string): string[] => problems(p.files.map(([f, t]) => scan(f, t)), p.model, p.core, prefix);

describe("the scanner and the allow-list", () => {
  it("finds an @scope, an unlisted at-rule, an unlisted function and a relative colour outside a live tree", () => {
    const s = scan("x.css", "@scope (.a) { .b { color: red } }\n@starting-style { .c { opacity: 0 } }\n.d { --df-x: oklch(from var(--df-y) l c h / 0.5); width: anchor-size(width); background: contrast-color(red); font-family: \"oklch(from \" }");
    expect(s.atRules).toEqual(["scope", "starting-style"]);
    expect(s.attrs).toEqual([]);
    expect(s.functions).toEqual(expect.arrayContaining(["oklch", "var", "anchor-size", "contrast-color"]));
    expect(s.relative).toEqual([{ prop: "--df-x", value: "oklch(from var(--df-y) l c h / 0.5)" }]);
  });
  it("finds a pseudo-class, a pseudo-element, a parameter function and an attr() the floors do not hold", async () => {
    const p = (await printed(await load("theme", "theme.ts"), "df"))!;
    const bad = scan("x.css", '@container style(--x: 1) { .a:where(:scope-x, :open)::view-transition-old(root) { content: attr(data-x); width: attr(data-w px) } }\n.ok:has(.b):not(:hover)::before { content: attr(data-x) }\n@keyframes k { from { opacity: 0 } 50% { opacity: 1 } }\n.c[data-x=":open"]{color:red}');
    expect(problems([bad], p.model, p.core, "df").join("\n")).toMatch(/style\(\) in an at-rule's parameters[\s\S]*attr\(\) outside content[\s\S]*:scope-x[\s\S]*:open[\s\S]*::view-transition-old/);
    expect(problems([bad], p.model, p.core, "df").join("\n")).not.toMatch(/:has|:hover|::before|:where|:not/);
  });
  it("a function that left the list stays out: abs(), sign(), cross-fade(), selector() in a value", () => {
    expect(scan("x.css", ".a { width: abs(-1px); height: sign(2px); background: cross-fade(red, blue); color: selector(a) }").functions.sort()).toEqual(["abs", "cross-fade", "selector", "sign"]);
    for (const f of ["abs", "sign", "cross-fade", "selector"]) expect(FUNCTIONS as readonly string[]).not.toContain(f);
    for (const f of ["scalez", "xywh"]) expect(FUNCTIONS as readonly string[]).toContain(f);
  });
  it("an escaped colon or bracket in a class name is no pseudo-class", () => {
    expect(scan("x.css", ".df-md\\:p-md:where(:hover), .df-\\@card\\/md\\:dark\\:bg-ink { padding: 0 }").pseudoClasses).toEqual(["where", "hover"]);
  });
  it("a string holding a function name is not a function", () => {
    expect(scan("x.css", '.a { content: "scale(" ; font-family: "calc(" }').functions).toEqual([]);
  });
});

describe("properties the floors need prefixed (Q1001)", () => {
  it("the table is the list Lightning CSS 1.32 adds at the printed base floor for the properties a theme can set (the browser gate checks it against Lightning CSS itself)", () => {
    expect(Object.keys(PREFIXED).sort()).toEqual(["background-clip", "backdrop-filter", "box-decoration-break", "hyphens", "mask", "mask-clip", "mask-image", "mask-origin", "mask-position", "mask-repeat", "mask-size", "print-color-adjust", "text-size-adjust", "user-select"].sort());
  });
  it("an unprefixed one is flagged, with its twin it is not, a hand-written -webkit- twin counts", async () => {
    const p = (await printed(await load("theme", "theme.ts"), "df"))!;
    const bad = scan("x.css", ".a { user-select: none; print-color-adjust: exact }\n.b { -webkit-user-select: none; user-select: none }\n.c { user-select: none; -webkit-user-select: none }");
    expect(bad.unprefixed).toEqual(["user-select", "print-color-adjust"]);
    expect(problems([bad], p.model, p.core, "df")).toEqual([
      "x.css: user-select is printed without -webkit-user-select, which the floors need (Q1001)",
      "x.css: print-color-adjust is printed without -webkit-print-color-adjust, which the floors need (Q1001)",
    ]);
  });
  it("the printer writes the prefixed twin first, for a plain declaration and for a mode-varying one", async () => {
    const p = (await printed(await load("theme", "theme.ts"), "df"))!;
    const text = p.files.map(([, t]) => t).join("\n");
    expect(text).toMatch(/-webkit-user-select: none;\s+user-select: none;/);
  });
});

describe("the goldens print only what Baseline 2024 holds", () => {
  const cases: [string, () => Promise<NonNullable<Awaited<ReturnType<typeof printed>>> | undefined>, string][] = [
    ["the worked example with its island, forced colors on", async () => { const t = await load("theme", "theme.ts"); return printed(t, "df", { forcedColors: true }, { themes: [{ name: "diffract", theme: t }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }] }); }, "df"],
    ["the worked example, files: components", async () => printed(await load("theme", "theme.ts"), "df", { files: "components", forcedColors: true }), "df"],
    ["extras (live seed, external, container, sets)", async () => printed(await load("extras", "theme", "extras.ts"), "ex"), "ex"],
    ["harmony", async () => printed(await load("harmony", "theme", "harmony.ts"), "hm"), "hm"],
    ["structures", async () => printed(await load("structures", "theme", "structures.ts"), "st"), "st"],
  ];
  it.each(cases)("%s", async (_n, make, prefix) => {
    const p = await make();
    expect(p, "the golden must build").toBeDefined();
    expect(p!.files.length).toBeGreaterThan(0);
    expect(check(p!, prefix)).toEqual([]);
  });
  it("extras prints relative colours, and every one is in a live tree", async () => {
    const p = (await printed(await load("extras", "theme", "extras.ts"), "ex"))!;
    const seen = p.files.map(([f, t]) => scan(f, t));
    expect(seen.flatMap((s) => s.relative).length).toBeGreaterThan(0);
    expect(problems(seen, p.model, p.core, "ex")).toEqual([]);
  });
  it("a relative colour on a variable that is not an expression entry is reported", async () => {
    const p = (await printed(await load("theme", "theme.ts"), "df"))!;
    const bad = [scan("theme.css", ":root { --df-color-white: oklch(from var(--df-color-neutral-50) l c h / 0.5); }")];
    expect(problems(bad, p.model, p.core, "df")[0]).toContain("is not in a live tree");
  });
});

const EXAMPLES = [process.env["REFRACT_EXAMPLES_DIR"], join(__dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
const REQUIRED = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);

describe("the examples corpus prints only what Baseline 2024 holds", () => {
  if (EXAMPLES === undefined && REQUIRED) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const files = EXAMPLES === undefined ? [] : readdirSync(EXAMPLES, { withFileTypes: true }).filter((x) => x.isDirectory()).flatMap((x) => readdirSync(join(EXAMPLES, x.name)).filter((f) => /^\d\d.*\.ts$/.test(f)).map((f) => join(EXAMPLES, x.name, f)));
  let built = 0;
  it.each(files)("%s", async (file) => {
    const t = ((await import(/* @vite-ignore */ pathToFileURL(file).href)) as R)["default"];
    if (t === undefined || typeof t !== "object") return;
    const p = await printed(structuredClone(t), "ex", { forcedColors: true });
    if (p === undefined) return; // a theme that stops on a build error prints nothing
    built++;
    expect(check(p, "ex"), file).toEqual([]);
  });
  it("the corpus is the size it was pinned at, and 224 of its themes build (214 before step 232b printed integer and textTransform; 226 files since layout/15-scale-pin.ts, step 255)", () => {
    // pinned: a theme that stops building (or one added to the corpus) changes the number and is looked at, not absorbed
    if (EXAMPLES !== undefined) expect({ files: files.length, built }).toEqual({ files: 226, built: 224 });
  });
});
