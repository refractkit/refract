// Step 157 (M1.T5.S15): the rest of globals reaches the model as rules and refract-css prints each rule's selector, wrappers and declarations: the mode entry's variable, the env sub-layer order,
// the reset, the headings, themeSurface and reducedMotion (ADR 0002 decision 13; Q306-Q311, Q384-Q388, Q404-Q411). Printed forms are asserted as strings.
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { defineAdapter } from "@theme-registry/refract/adapter";
import type { Core, Message, Rule, ThemeModel } from "@theme-registry/refract/adapter";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { canonCss, golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { partDeclarations } from "../src/parts.ts";
import { printGlobalRule } from "../src/selectors.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
async function run(theme: R, prefix = "rf", root?: string) {
  let model: ThemeModel | undefined;
  let core: Core | undefined;
  const spy = defineAdapter({ ...css, print: (m, c, ctx) => ((model = m), (core = c), css.print(m, c, ctx)) });
  const r = await build({ format: 2, ...theme } as never, { prefix, ...(root !== undefined && { root }), adapters: ["css"] } as never, { adapters: { css: spy } } as never);
  if (model === undefined) throw new Error(r.messages.map((m: Message) => `${m.level} ${m.code} ${m.path}: ${m.problem}`).join("\n"));
  const rules = model!.rules.filter((x) => x.owner.kind === "global");
  const lines = (x: Rule): string[] => partDeclarations(x, model!, core!, { core: core!, prefix, rootSize: 16 });
  const selectors = (x: Rule): string[] => (printGlobalRule(x, model!.context, prefix, { subjects: core!.surfaceSubjects(model!), ...(root !== undefined && { root }) }) ?? []).map((p) => [...p.wrappers, p.selector].join(" > "));
  const of = (prefix2: string): Rule[] => rules.filter((x) => x.owner.path.startsWith(prefix2));
  const errors = r.messages.filter((m: Message) => m.level === "error").map((m: Message) => `${m.code} ${m.path}`);
  return { model: model!, rules, lines, selectors, of, messages: r.messages as Message[], errors };
}
const out = (x: Awaited<ReturnType<typeof run>>, p: string) => x.of(p).map((r) => `${x.selectors(r).join(" | ")} { ${x.lines(r).join(" ")} }`);

describe("item 1: an element's env entry sorts after its states (the env.globals sub-layer, T6.S3 marks it)", () => {
  it("rules carry no layer field (parts carry none): the order alone puts the env entry last", async () => {
    const x = await run({ globals: { elements: { a: { css: { color: "red" }, states: { hover: { css: { color: "blue" } } }, when: [{ if: { env: "reduced-motion" }, css: { transition: "none" } }, { if: { env: "print" }, css: { color: "black" } }], at: { md: { css: { padding: 1 } } } } } }, breakpoints: { md: 768 } });
    expect(x.errors).toEqual([]);
    const a = x.of("globals.elements.a");
    // only an accessibility env (reduced-motion, motion-safe, forced-colors, more-contrast) is in the env layer; print sorts in its band like `at`
    const env = a.filter((r) => r.condition.env?.includes("reduced-motion"));
    const rest = a.filter((r) => !r.condition.env?.includes("reduced-motion"));
    expect(env).toHaveLength(1);
    expect(Math.min(...env.map((r) => r.order))).toBeGreaterThan(Math.max(...rest.map((r) => r.order)));
    expect(a.every((r) => !("layer" in r))).toBe(true);
    expect(x.selectors(env[0]!)).toEqual(["@media (prefers-reduced-motion: reduce) > a"]);
  });
});

describe("item 2: a selector's mode entry (Q409)", () => {
  const modes = { theme: ["light", "dark"], tone: ["calm", "loud"] };
  it("one mode, with no base: the variable is named by the selector's hash and the declaration falls back to revert-layer", async () => {
    const x = await run({ modes: { theme: ["light", "dark"] }, globals: { elements: { img: { when: [{ if: { mode: { theme: "dark" } }, css: { filter: "brightness(0.85)" } }] } } } });
    expect(x.errors).toEqual([]);
    expect(x.messages.filter((m) => m.code === "build.not-yet")).toEqual([]);
    expect(out(x, "globals.elements")).toEqual(["img { --_rf-g-nvjrw-filter: var(--rf-theme-light, initial) var(--rf-theme-dark, brightness(0.85)); filter: var(--_rf-g-nvjrw-filter, revert-layer); }"]);
    expect(x.messages.filter((m) => m.code === "cascade.mode-unlisted").map((m) => m.path)).toEqual(["globals.elements.img.when[0].css.filter"]);
  });
  it("a base declaration is the value under every other combination; two modes print the toggle for every combination", async () => {
    const x = await run({
      modes,
      globals: { elements: { "article p": { css: { color: "gray" }, when: [{ if: { mode: { theme: "dark" } }, css: { color: "white" } }, { if: { mode: { tone: "loud" } }, css: { color: "red" } }, { if: { mode: { theme: "dark", tone: "loud" } }, css: { color: "orange" } }] } } },
    });
    expect(x.errors).toEqual([]);
    const [rule] = x.of("globals.elements");
    expect(x.of("globals.elements")).toHaveLength(1);
    const text = x.lines(rule!);
    expect(text).toHaveLength(2);
    expect(text[1]).toMatch(/^color: var\(--_rf-g-[0-9a-z]{5}-color\);$/);
    const name = /^(--_rf-g-[0-9a-z]{5}-color): /.exec(text[0]!)![1]!;
    // theme (light, dark) x tone (calm, loud): the four combinations, each leaf the cell that wins (the pair beats a single mode), light and calm the base
    expect(text[0]).toBe(`${name}: var(--rf-theme-light, var(--rf-tone-calm, gray) var(--rf-tone-loud, red)) var(--rf-theme-dark, var(--rf-tone-calm, white) var(--rf-tone-loud, orange));`);
  });
  it("a state and a mode: the carrier's condition is the variable's suffix", async () => {
    const x = await run({ modes: { theme: ["light", "dark"] }, globals: { elements: { a: { css: { color: "blue" }, states: { hover: { css: { color: "navy" }, when: [{ if: { mode: { theme: "dark" } }, css: { color: "cyan" } }] } } } } } });
    expect(x.errors).toEqual([]);
    const hover = x.of("globals.elements.a").find((r) => r.condition.state !== undefined)!;
    expect(x.lines(hover)[0]).toMatch(/^--_rf-g-[0-9a-z]{5}-color-hover: /);
  });
  it("the carrier keeps the element's place among the keys, and a plain element beside it is untouched", async () => {
    const x = await run({ modes: { theme: ["light", "dark"] }, globals: { elements: { h1: { css: { margin: 0 } }, img: { when: [{ if: { mode: { theme: "dark" } }, css: { filter: "none" } }] }, p: { css: { margin: 1 } } } } });
    expect(x.of("globals.elements").map((r) => r.owner.path)).toEqual(["globals.elements.h1", "globals.elements.img", "globals.elements.p"]);
  });
});

describe("item 3 and 4: reset (Q411, Q925) and its headings (Q407)", () => {
  const scale = { typography: { fontSize: { base: 16, scale: "major-third", hero: 72 }, fontWeight: { base: 400, bold: 700 } } };
  it("the golden theme's reset block prints byte-equal (canonCss) from the model: 0.1's reset set, bold headings, the generated steps", async () => {
    const theme = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const x = await run(theme, "df");
    expect(x.errors).toEqual([]);
    const body = x.of("globals.reset").map((r) => `  ${x.selectors(r).join(",\n  ")} {\n${x.lines(r).map((l) => `    ${l}\n`).join("")}  }\n`).join("\n");
    const want = readFileSync(golden("expected", "css-only", "theme.css"), "utf8");
    const start = want.indexOf("@layer refract.reset {");
    const block = want.slice(start, want.indexOf("\n}\n", start) + 3);
    expect(canonCss(`@layer refract.reset {\n${body}}\n`)).toEqual(canonCss(block));
  });
  it("a selector list holding a pseudo-element prints bare (a pseudo-element is not valid inside :where()); the others sit in one :where()", async () => {
    const x = await run({ ...scale, globals: { reset: true } });
    expect(out(x, "globals.reset").slice(0, 2)).toEqual(["*, ::before, ::after { box-sizing: border-box; }", ":where(*) { margin: 0; padding: 0; border: 0; font: inherit; vertical-align: baseline; }"]);
    expect(out(x, "globals.reset")[2]).toBe(":where(h1, h2, h3, h4, h5, h6) { font-size: inherit; font-weight: var(--rf-typography-font-weight-bold); }");
    expect(x.rules.every((r) => r.owner.path.startsWith("globals.reset."))).toBe(true);
  });
  it("preflight and normalize are 0.1's sets; normalize maps no heading sizes and does not warn", async () => {
    const p = await run({ ...scale, globals: { reset: "preflight" } });
    expect(out(p, "globals.reset").slice(0, 3)).toEqual(["*, ::before, ::after { box-sizing: border-box; border-width: 0; border-style: solid; }", ":where(body) { margin: 0; line-height: inherit; }", ":where(h1, h2, h3, h4, h5, h6) { font-size: inherit; font-weight: var(--rf-typography-font-weight-bold); margin: 0; }"]);
    const n = await run({ ...scale, globals: { reset: "normalize" } });
    expect(out(n, "globals.reset")).toEqual([
      "*, ::before, ::after { box-sizing: border-box; }",
      ":where(body) { margin: 0; }",
      ":where(h1, h2, h3, h4, h5, h6) { font-weight: var(--rf-typography-font-weight-bold); }",
      ":where(img, picture, video, canvas, svg) { max-width: 100%; }",
    ]);
    expect(n.messages.some((m) => m.code === "build.reset-headings")).toBe(false);
    expect((await run({ ...scale, globals: { reset: false } })).rules).toEqual([]);
  });
  it("hand-set sizes only: no heading sizes, a warning naming the way out, weight 700 as a literal without a bold token", async () => {
    const x = await run({ typography: { fontSize: { sm: 14, md: 16 } }, globals: { reset: "reset" } });
    expect(x.errors).toEqual([]);
    const w = x.messages.filter((m) => m.code === "build.reset-headings");
    expect(w.map((m) => [m.level, m.path])).toEqual([["warning", "globals.reset"]]);
    expect(w[0]!.fix).toContain('reset: "normalize"');
    expect(out(x, "globals.reset")[2]).toBe(":where(h1, h2, h3, h4, h5, h6) { font-size: inherit; font-weight: 700; }");
    expect(out(x, "globals.reset")).toHaveLength(5);
  });
  it("no warning when the theme's own entries give all six headings a size (directly or through use)", async () => {
    const els = { h1: { css: { fontSize: 40 } }, "h2, h3": { use: ["typography.mixins.t"] }, h4: { css: { fontSize: 20 } }, "h5, h6": { css: { fontSize: 16 } } };
    const x = await run({ typography: { fontSize: { sm: 14, md: 16 }, mixins: { t: { css: { fontSize: 30 } } } }, globals: { reset: true, elements: els } });
    expect(x.messages.some((m) => m.code === "build.reset-headings")).toBe(false);
    const y = await run({ typography: { fontSize: { sm: 14, md: 16 }, mixins: { t: { css: { fontSize: 30 } } } }, globals: { reset: true, elements: { h1: els.h1 } } });
    expect(y.messages.some((m) => m.code === "build.reset-headings")).toBe(true);
  });
  it("the heading floor is the step named md (h1 the largest, h5 and h6 at the floor)", async () => {
    const y = await run({ ...scale, globals: { reset: true } });
    expect(out(y, "globals.reset").filter((l) => /^:where\(h\d\)/.test(l)).map((l) => /font-size-([^)]+)\)/.exec(l)![1])).toEqual(["2xl", "xl", "lg", "md", "md", "md"]);
  });
  it("an element's own rule sorts after the reset's rule for the same heading", async () => {
    const x = await run({ ...scale, globals: { reset: true, elements: { h1: { css: { fontSize: 40 } } } } });
    const paths = x.rules.map((r) => r.owner.path);
    expect(paths.indexOf("globals.elements.h1")).toBeGreaterThan(paths.indexOf("globals.reset.h1"));
    expect(x.selectors(x.of("globals.elements.h1")[0]!)).toEqual(["h1"]);
  });
  it("a component named g is reserved (its part variables would meet the global elements')", async () => {
    const r = await build({ format: 2, components: { g: { css: { color: "red" } } } } as never, { adapters: [] } as never);
    expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`)).toEqual(["name.reserved components.g"]);
  });
});

describe("item 5: themeSurface (Q306-Q311, Q408; subjects from core.surfaceSubjects)", () => {
  const colors = { text: ["#111827", "#f3f4f6"], surface: ["#ffffff", "#0b1020"] };
  const surface = { color: { ref: "colors.text" }, background: { ref: "colors.surface" } };
  const decl = "{ color: var(--rf-colors-text); background-color: var(--rf-colors-surface); }";
  it("the root, the theme mode's attribute and every part whose sets fixes that mode", async () => {
    const x = await run({ colors, globals: { themeSurface: surface }, components: { panel: { sets: { theme: "dark" }, css: { padding: 16 } } } });
    expect(x.errors).toEqual([]);
    expect(out(x, "globals.themeSurface")).toEqual([`:root, [data-rf-theme], .rf-panel ${decl}`]);
    expect(x.rules.find((r) => r.owner.path === "globals.themeSurface")!.owner.path).toBe("globals.themeSurface");
  });
  it("a part whose sets is conditioned joins only under its condition, after the unconditioned parts", async () => {
    const x = await run({
      colors,
      globals: { themeSurface: surface },
      components: {
        card: { axes: { tone: { plain: {}, inverse: { sets: { theme: "dark" } } } }, css: { padding: 1 } },
        panel: { sets: { theme: "dark" }, css: { padding: 16 } },
      },
    });
    expect(x.errors).toEqual([]);
    expect(out(x, "globals.themeSurface")).toEqual([`:root, [data-rf-theme], .rf-panel, .rf-card:where([data-rf-card-tone="inverse"]) ${decl}`]);
  });
  it("with no theme mode it is the root only; the config's root replaces :root", async () => {
    const x = await run({ colors: { text: "#111", surface: "#fff" }, globals: { themeSurface: surface } });
    expect(out(x, "globals.themeSurface")).toEqual([`:root ${decl}`]);
    expect(printGlobalRule(x.of("globals.themeSurface")[0]!, x.model.context, "rf", { root: ".app" })!.map((p) => p.selector)).toEqual([".app"]);
  });
  it("the brand mode's scope elements join the list: the bare attribute (the default brand too) and each value's own selector", async () => {
    const x = await run({ colors, globals: { themeSurface: surface }, brands: { ocean: { colors: { text: ["#012", "#def"] } } } });
    expect(x.errors).toEqual([]);
    expect(x.selectors(x.of("globals.themeSurface")[0]!)).toEqual([":root, [data-rf-theme], [data-rf-brand]"]);
  });
});

describe("item 6: reducedMotion (Q384-Q388, Q410, Q928)", () => {
  it("true: the floor under the media query on every element and pseudo-element, no !important", async () => {
    const x = await run({ globals: { reducedMotion: true } });
    expect(x.errors).toEqual([]);
    expect(out(x, "globals.reducedMotion")).toEqual(["@media (prefers-reduced-motion: reduce) > *, ::before, ::after { animation-duration: 0.01ms; animation-iteration-count: 1; transition-duration: 0.01ms; scroll-behavior: auto; }"]);
    expect(x.messages.some((m) => m.code === "build.scoped-root")).toBe(false);
  });
  it("scoped: the root, its own pseudo-elements and what is below it; the default root is a note naming config.root", async () => {
    const x = await run({ globals: { reducedMotion: "scoped" } });
    expect(x.selectors(x.of("globals.reducedMotion")[0]!)).toEqual(["@media (prefers-reduced-motion: reduce) > :where(:root), :where(:root)::before, :where(:root)::after, :where(:root) *, :where(:root) ::before, :where(:root) ::after"]);
    const note = x.messages.filter((m) => m.code === "build.scoped-root");
    expect(note.map((m) => [m.level, m.path])).toEqual([["note", "globals.reducedMotion"]]);
    expect(note[0]!.fix).toContain("root");
    const w = ':where(.app, [data-rf-brand="ocean"])';
    expect(printGlobalRule(x.of("globals.reducedMotion")[0]!, x.model.context, "rf", { root: ".app", scopes: ["ocean"] })![0]!.selector).toBe(`${w}, ${w}::before, ${w}::after, ${w} *, ${w} ::before, ${w} ::after`);
  });
  it("scoped with a root of its own: no note; the brand mode's attribute is a scope too", async () => {
    const x = await run({ globals: { reducedMotion: "scoped" }, colors: { ink: "#111" }, brands: { ocean: { colors: { ink: "#012" } } } }, "rf", ".app");
    expect(x.messages.some((m) => m.code === "build.scoped-root")).toBe(false);
    expect(x.selectors(x.of("globals.reducedMotion")[0]!)[0]).toContain(":where(.app, [data-rf-brand])");
  });
  it("false and absent print no floor", async () => {
    expect((await run({ globals: { reducedMotion: false } })).rules).toEqual([]);
  });
  it("route 3: an element's env entry for the same media is a later rule than the floor (the floor is first, the entry wins)", async () => {
    const x = await run({ globals: { reducedMotion: true, elements: { ".spin": { when: [{ if: { env: "reduced-motion" }, css: { animationDuration: "1s" } }] } } } });
    const paths = x.rules.map((r) => r.owner.path);
    expect(paths.indexOf("globals.reducedMotion")).toBeLessThan(paths.indexOf("globals.elements..spin"));
    expect(x.selectors(x.of("globals.elements")[0]!)).toEqual(["@media (prefers-reduced-motion: reduce) > .spin"]);
  });
  it("route 2: a mode bound to the media query re-values durations theme-wide, as a token; the floor needs no entry", async () => {
    const x = await run({
      modes: { motion: { values: ["full", "reduced"], bind: { reduced: "(prefers-reduced-motion: reduce)" } } },
      animation: { duration: { base: 200, modes: { motion: { reduced: 1 } } } },
      globals: { reducedMotion: true },
    } as R);
    expect(x.errors).toEqual([]);
    expect(x.rules.map((r) => r.owner.path)).toEqual(["globals.reducedMotion"]);
    const t = x.model.tokens.find((k) => k.path === "animation.duration")!;
    expect(t.vary).toEqual(["motion"]);
    expect(t.cells?.length).toBe(2);
  });
});
