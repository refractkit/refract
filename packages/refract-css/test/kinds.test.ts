// Step 165 run 3: the kinds the css adapter printed nothing for (transition, animation, gradient, keyframes), ADR 0008 decision 3's both-forms table in its CSS forms (a test per row), the instance options
// `minify` and `banner`, the css-only golden whole, and the examples corpus built with no skip list.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { canonCss, golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const run = async (theme: R, adapter: R = { use: "css" }, prefix = "df") => {
  const r = await build({ format: 2, ...theme } as never, { prefix, adapters: [adapter] } as never, { adapters: { css } } as never);
  const file = (r.outputs["css"]?.["theme.css"] ?? "") as string;
  const errors = r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem}`);
  return { r, file, errors };
};
/** The `:root` declarations of the tokens layer, by property. */
const root = (file: string): Map<string, string> => {
  const m = new Map<string, string>();
  for (const l of canonCss(file, { layer: "refract.tokens", statement: false })) {
    const x = /^@layer refract\.tokens \| :root \| ([^:]+): (.*)$/.exec(l);
    if (x) m.set(x[1]!, x[2]!);
  }
  return m;
};

describe("the extras golden whole (keyframes, animation and transition tokens)", () => {
  it("theme.css equals expected/theme.css per parsed rule, the layer statement included (it lists the d1 names, ADR 0007 d6)", async () => {
    const { file, errors } = await run(await load("extras", "theme", "extras.ts"), { use: "css" }, "ex");
    expect(errors).toEqual([]);
    const lines = (t: string): string[] => canonCss(t);
    const want = lines(readFileSync(golden("extras", "expected", "theme.css"), "utf8"));
    expect(want.some((l) => l.includes("@keyframes ex-fade-in"))).toBe(true);
    expect(want.some((l) => l.includes("--ex-transition-fade: opacity var(--ex-duration-fast) var(--ex-ease)"))).toBe(true);
    expect([...lines(file)].sort()).toEqual([...want].sort());
    // the part rules are in the strategy's order (Q940), the golden's is one component at a time; everything else is in the golden's order
    const rest = (l: string[]): string[] => l.filter((x) => !/^@layer refract\.(base|interactive|selected|invalid-disabled|env)\.(parts|instances)/.test(x));
    expect(rest(lines(file))).toEqual(rest(want));
  });
});

describe("transition, animation, gradient and keyframes print as CSS", () => {
  const theme = (animation: R, extra: R = {}): R => ({ colors: { ink: "#111111", sky: "#3366ff" }, layout: { spacing: { base: 4, scale: { md: 4 } } }, animation: { duration: { base: 200, fast: 100 }, easing: { base: "ease-out" }, ...animation }, ...extra });
  it("a transition: property, duration, timing function, delay; a property list is one transition each; a reference is var(); none", async () => {
    const t = await run(theme({ transitions: { fade: { property: "opacity", duration: { ref: "animation.duration.fast" }, timingFunction: { ref: "animation.easing" } }, both: { property: ["opacity", "boxShadow"], duration: 150, delay: 50 }, none: "none" } }));
    expect(t.errors).toEqual([]);
    const r = root(t.file);
    expect(r.get("--df-transition-fade")).toBe("opacity var(--df-duration-fast) var(--df-ease)");
    expect(r.get("--df-transition-both")).toBe("opacity 150ms 50ms, box-shadow 150ms 50ms");
    expect(r.get("--df-transition-none")).toBe("none");
  });
  it("an animation: the times, the timing function, the keyframes name with the prefix, the count, direction and fill; a delay with no duration is 0ms first", async () => {
    const t = await run(theme({ keyframes: { "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } } }, animations: { a: { keyframes: "fade-in" }, b: { keyframes: "fade-in", duration: 300, timingFunction: "linear", delay: 20, iterationCount: "infinite", direction: "alternate", fillMode: "both" }, c: { keyframes: "fade-in", delay: 40 } } }));
    expect(t.errors).toEqual([]);
    const r = root(t.file);
    expect(r.get("--df-animate-a")).toBe("var(--df-duration) var(--df-ease) df-fade-in");
    expect(r.get("--df-animate-b")).toBe("300ms linear 20ms df-fade-in infinite alternate both");
    expect(r.get("--df-animate-c")).toBe("var(--df-duration) var(--df-ease) 40ms df-fade-in");
  });
  it("keyframes: an @keyframes block in the tokens layer, no variable; offsets as written, camelCase properties kebab-case, a reference as var(); a reference to the token is its name", async () => {
    const t = await run(theme({ keyframes: { "slide-up": { from: { opacity: 0, transform: { join: ["translateY(", { ref: "layout.spacing.md" }, ")"] } }, to: { opacity: 1, backgroundColor: { ref: "colors.sky" } } }, pulse: { "0%, 100%": { transform: "scale(1)" }, "50%": { transform: "scale(1.06)" } } } }, { components: { panel: { css: { animationName: { ref: "animation.keyframes.pulse" } } } } }));
    expect(t.errors).toEqual([]);
    expect(t.file).not.toContain("--df-animation-keyframes");
    const lines = canonCss(t.file, { layer: "refract.tokens", statement: false }).filter((l) => l.includes("@keyframes"));
    expect(lines).toContain("@layer refract.tokens > @keyframes df-slide-up | from | transform: translateY(var(--df-spacing-md))");
    expect(lines).toContain("@layer refract.tokens > @keyframes df-slide-up | to | background-color: var(--df-color-sky)");
    expect(lines).toContain("@layer refract.tokens > @keyframes df-pulse | 0%, 100% | transform: scale(1)");
    expect(canonCss(t.file).some((l) => l.endsWith("| animation-name: df-pulse"))).toBe(true);
  });
  it("a gradient: linear with an angle, radial with a shape and a centre, conic; a stop's position in percent; a colour reference is var()", async () => {
    const t = await run({ colors: { ink: "#111111", sky: "#3366ff" }, effects: { gradient: { lin: { angle: 135, stops: [{ color: { ref: "colors.ink" } }, { color: { ref: "colors.sky" }, position: 1 }] }, rad: { type: "radial", shape: "circle", position: [50, 40], stops: [{ color: { ref: "colors.ink" }, position: 0.25 }, { color: { ref: "colors.sky" } }] }, con: { type: "conic", angle: 90, stops: [{ color: { ref: "colors.ink" } }, { color: { ref: "colors.sky" } }] } } } });
    expect(t.errors).toEqual([]);
    const r = root(t.file);
    expect(r.get("--df-gradient-lin")).toBe("linear-gradient(135deg, var(--df-color-ink), var(--df-color-sky) 100%)");
    expect(r.get("--df-gradient-rad")).toBe("radial-gradient(circle at 50% 40%, var(--df-color-ink) 25%, var(--df-color-sky))");
    expect(r.get("--df-gradient-con")).toBe("conic-gradient(from 90deg, var(--df-color-ink), var(--df-color-sky))");
  });
});

describe("ADR 0008 decision 3's both-forms table, in its CSS forms (one test per row)", () => {
  it("row 1: a folding kind, resolved: the resolved value (oklch)", async () => {
    const r = root((await run({ colors: { ink: "#111111", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } })).file);
    expect(r.get("--df-color-soft")).toBe("oklch(0.1776 0 0 / 0.5)");
  });
  it("row 2: a folding kind in a live seed's tree: the expression, over the seed's variable", async () => {
    const r = root((await run({ colors: { brand: { base: "#0a5", live: true }, soft: { ref: "colors.brand", modifiers: [{ alpha: 0.5 }] } } })).file);
    expect(r.get("--df-color-soft")).toBe("oklch(from var(--df-color-brand) l c h / 0.5)");
  });
  it("row 3: a generator's step outside a live tree, and a bare reference to its seed: the resolved value", async () => {
    const r = root((await run({ layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } }, sizes: { gap: { ref: "layout.spacing" } } } })).file);
    expect(r.get("--df-spacing-md")).toBe("16px");
    expect(r.get("--df-sizes-gap")).toBe("var(--df-spacing)");
  });
  it("row 4: anything over { external }, { var } or currentColor: the expression", async () => {
    const t = await run({ external: { prefix: "host" }, colors: { page: { external: "colors.surface" }, veil: { ref: "colors.page", modifiers: [{ alpha: 0.5 }] }, mine: { var: "--mine" } } });
    expect(t.errors).toEqual([]);
    const r = root(t.file);
    expect(r.get("--df-color-page")).toBe("var(--host-color-surface)");
    expect(r.get("--df-color-veil")).toBe("oklch(from var(--df-color-page) l c h / 0.5)");
    expect(r.get("--df-color-mine")).toBe("var(--mine)");
  });
  it("row 5: another kind, through functions with a live form: the expression", async () => {
    const r = root((await run({ layout: { spacing: { base: 4, live: true, scale: { md: 4 } }, sizes: { gap: { ref: "layout.spacing.md", modifiers: [{ add: "2px" }] } } } })).file);
    expect(r.get("--df-sizes-gap")).toBe("calc(var(--df-spacing-md) + 2px)");
  });
  it("row 6: another kind, through a function with no live form: the resolved value (core sets `print`, the printer follows it; no shipped non-colour function lacks a live form, so the entry is as core would set it)", async () => {
    const { defineAdapter } = await import("@theme-registry/refract/adapter");
    const flipped = defineAdapter({ ...css, print: (m, c, ctx) => css.print(m, { ...c, values: (x) => c.values(x).map((e) => (e.path === "layout.sizes.gap" ? { ...e, print: "resolved" as const } : e)) }, ctx) });
    const theme = { format: 2, layout: { spacing: { base: 4, scale: { md: 4 } }, sizes: { gap: { ref: "layout.spacing.md", modifiers: [{ add: "2px" }] } } } };
    const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css: flipped } } as never);
    expect(root(r.outputs["css"]!["theme.css"] as string).get("--df-sizes-gap")).toBe("18px");
    // as core sets it: an expression, a live form on `add`
    expect(root((await run(theme)).file).get("--df-sizes-gap")).toBe("calc(var(--df-spacing-md) + 2px)");
  });
  it("a kind with no CSS form keeps the capability error: a kind the adapter does not list fails the instance, naming it", async () => {
    const { css: base } = await import("../src/index.ts");
    const { defineAdapter } = await import("@theme-registry/refract/adapter");
    const narrow = defineAdapter({ ...base, capabilities: { ...base.capabilities, kinds: base.capabilities.kinds.filter((k) => k !== "gradient") } });
    const r = await build({ format: 2, colors: { a: "#111111", b: "#222222" }, effects: { gradient: { g: { angle: 90, stops: [{ color: { ref: "colors.a" } }, { color: { ref: "colors.b" } }] } } } } as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css: narrow } } as never);
    expect(r.messages.filter((m) => m.code === "adapter.capability" && m.problem.includes("gradient"))).toHaveLength(1);
  });
});

describe("every first-party kind prints (step 232b: integer and textTransform were refused)", () => {
  it("the adapter lists every kind core declares", async () => {
    const { FIRST_PARTY_KINDS } = await import("@theme-registry/refract/adapter");
    expect([...css.capabilities.kinds].sort()).toEqual([...FIRST_PARTY_KINDS].sort());
  });
  it("a zIndex and a textTransform token print as variables and rules read them", async () => {
    const { file, errors } = await run({ effects: { zIndex: { modal: 100 } }, typography: { textTransform: { caps: "uppercase" } }, components: { badge: { css: { zIndex: { ref: "effects.zIndex.modal" }, textTransform: { ref: "typography.textTransform.caps" } } } } }, { use: "css" }, "acme");
    expect(errors).toEqual([]);
    expect(root(file).get("--acme-z-modal")).toBe("100");
    expect(root(file).get("--acme-text-transform-caps")).toBe("uppercase");
    expect(file).toMatch(/z-index: ?var\(--acme-z-modal\)/);
    expect(file).toMatch(/text-transform: ?var\(--acme-text-transform-caps\)/);
  });
});

describe("the instance options minify and banner", () => {
  it("minify: the same rules with no whitespace and no comment; the layer statement on one line; canon-equal to the pretty sheet", async () => {
    const theme = await load("theme", "theme.ts");
    const pretty = (await run(theme, { use: "css", forcedColors: true })).file;
    const min = (await run(theme, { use: "css", forcedColors: true, minify: true })).file;
    expect(min.length).toBeLessThan(pretty.length * 0.9);
    expect(min).not.toMatch(/\n|\/\*| {2}/);
    expect(min.startsWith("@layer refract.tokens,refract.reset,")).toBe(true);
    expect(canonCss(min)).toEqual(canonCss(pretty).filter((l) => !l.includes("padding: unread")));
  });
  it("minify writes the structure, not the text: a string, a comment and a line break inside a value", async () => {
    const theme = { colors: { ink: "#111111" }, components: { box: { parts: { root: { css: { content: '"a; b { /* c */ }"', fontFamily: "'a /* b */ c', serif", width: "calc(1px +\n 2px)", gridTemplateAreas: '"head head" "nav main"', font: "1px/1 x,y" } } } } } };
    const want = (await run(theme)).file;
    const got = (await run(theme, { use: "css", minify: true })).file;
    expect(got).toContain('content:"a; b { /* c */ }";');
    expect(got).toContain("font-family:'a /* b */ c', serif;");
    expect(got).toContain("width:calc(1px + 2px);");
    expect(got).toContain('grid-template-areas:"head head" "nav main";');
    expect(got).toContain("font:1px/1 x,y;");
    expect(got).not.toContain("\n");
    // the pretty sheet keeps the value's own text; both are the same rules once white space is read as the parser reads it
    expect(canonCss(got).map((l) => l.replace(/\s+/g, " "))).toEqual(canonCss(want).map((l) => l.replace(/\s+/g, " ")));
  });
  it("minified is canon-equal to pretty across the corpus (goldens and examples that build)", { timeout: 120000 }, async () => {
    const dir = [process.env["REFRACT_EXAMPLES_DIR"], join(__dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
    const examples = dir ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => readdirSync(join(dir, d.name)).filter((f) => /^\d\d.*\.ts$/.test(f)).map((f) => join(dir, d.name, f))) : [];
    const files = [golden("theme", "theme.ts"), golden("extras", "theme", "extras.ts"), ...examples];
    let compared = 0;
    for (const f of files) {
      const t = ((await import(/* @vite-ignore */ pathToFileURL(f).href)) as R)["default"];
      const a = await run(structuredClone(t), { use: "css", forcedColors: true });
      const b = await run(structuredClone(t), { use: "css", forcedColors: true, minify: true });
      if (a.file === "") continue;
      compared++;
      expect(canonCss(b.file), f).toEqual(canonCss(a.file).filter((l) => !l.includes("padding: unread")));
    }
    expect(compared).toBeGreaterThan(100);
  });
  it("banner: a comment first in every file the instance prints; text already a comment is as written, a closing mark inside is broken", async () => {
    const a = await run({ colors: { ink: "#111111" } }, { use: "css", banner: "Acme web theme" });
    expect(a.file.startsWith("/* Acme web theme */\n@layer refract.tokens")).toBe(true);
    expect(Object.entries(a.r.outputs["css"]!).filter(([n]) => !/^(_runtime|index)\.|\.json$/.test(n)).every(([, c]) => String(c).startsWith("/* Acme web theme */\n"))).toBe(true);
    const b = await run({ colors: { ink: "#111111" } }, { use: "css", banner: "/* Acme */" });
    expect(b.file.startsWith("/* Acme */\n@layer")).toBe(true);
    const c = await run({ colors: { ink: "#111111" } }, { use: "css", banner: "a */ b" });
    expect(c.file.startsWith("/* a * / b */\n@layer")).toBe(true);
  });
  it("banner: text that starts as a comment but ends elsewhere is wrapped and broken; an empty banner prints nothing", async () => {
    const a = await run({ colors: { ink: "#111111" } }, { use: "css", banner: "/* a */ b /* c */" });
    expect(a.file.startsWith("/* /* a * / b /* c * / */\n@layer")).toBe(true);
    for (const empty of ["", "   "]) expect((await run({ colors: { ink: "#111111" } }, { use: "css", banner: empty })).file.startsWith("@layer")).toBe(true);
  });
  it("minify and banner together: the banner, a newline, the one-line sheet; an island file follows the same two", async () => {
    const t = await load("theme", "theme.ts");
    const r = await build(t as never, { prefix: "df", themes: [{ name: "diffract", theme: t }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }], adapters: [{ use: "css", minify: true, banner: "B" }] } as never, { adapters: { css }, theme: "diffract" } as never);
    for (const f of ["theme.css", "scopes/blue.css"]) {
      const text = r.outputs["css"]![f] as string;
      expect(text.startsWith("/* B */\n@layer refract.tokens,")).toBe(true);
      expect(text.slice(8)).not.toContain("\n");
    }
  });
});

describe("the css-only golden, whole", () => {
  it("theme.css and scopes/blue.css equal the golden per parsed rule", async () => {
    const t = await load("theme", "theme.ts");
    const r = await build(t as never, { prefix: "df", themes: [{ name: "diffract", theme: t }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }], adapters: [{ use: "css", forcedColors: true }] } as never, { adapters: { css }, theme: "diffract" } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    for (const f of ["theme.css", "scopes/blue.css"]) expect(canonCss(r.outputs["css"]![f] as string)).toEqual(canonCss(readFileSync(golden("expected", "css-only", f), "utf8")));
  });
});

describe("the examples corpus builds with no skip list (step 162's, widened)", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], join(__dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!dir && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const examples = dir ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => readdirSync(join(dir, d.name)).filter((f) => /^\d\d.*\.ts$/.test(f)).map((f) => join(dir, d.name, f))) : [];
  const goldens = [golden("theme", "theme.ts"), golden("extras", "theme", "extras.ts"), golden("structures", "theme", "structures.ts")];
  const failed: string[] = [];
  const short = (file: string): string => file.replace(/^.*(subsystem-examples|golden)\//, "");
  it.each([...goldens, ...examples])("%s", async (file) => {
    const t = ((await import(/* @vite-ignore */ pathToFileURL(file).href)) as R)["default"];
    if (t === undefined || typeof t !== "object") return;
    const r = await build(structuredClone(t), { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    const errors = r.messages.filter((m) => m.level === "error").map((m) => m.code);
    if (errors.length > 0) failed.push(`${short(file)}: ${[...new Set(errors)].join(", ")}`);
    else expect(String(r.outputs["css"]?.["theme.css"]).startsWith("@layer ")).toBe(true);
  });
  it("by name: the files that still fail, none of them for a kind or a rule this step prints; a rule over a preset's state is reported and left out, the file prints (Q949)", () => {
    if (dir === undefined) return;
    expect(failed).toEqual([
      "layout/14-beast-mode.ts: build.generator-invalid, build.token-mode-adds",
      "typography/13-beast-mode.ts: build.generator-invalid, build.token-mode-adds",
    ]);
  });
});
