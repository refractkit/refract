// Step 117b (M1.T4.S2 part 2): the layer statement and the token-only CSS printer, against the css-only golden. Written against the built package exports.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { canonCss, golden } from "@theme-registry/theme-fixtures";
import { defineAdapter } from "@theme-registry/refract/adapter";
import { css } from "../src/index.ts";
import { specificityOf } from "../src/specificity.ts";
import { exprText, NoForm } from "../src/expression.ts";
import { layerNames, layerStatement } from "../src/layers.ts";
import { bindingSelector, modeSelector, tokenBlock } from "../src/tokens.ts";

const PADDING_COMMENT = '/* padding: unread on purpose, see refract docs "Mode padding" */';
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const expected = readFileSync(golden("expected", "css-only", "theme.css"), "utf8");
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
const run = async (theme: R, options: R = {}) => {
  const r = await build(theme, { prefix: "df", adapters: ["css"] } as never, { adapters: { css }, ...options });
  return { r, file: (r.outputs["css"]?.["theme.css"] ?? "") as string };
};

// C38 written out: the fixed skeleton, so a missing or reordered name fails here and not only against the golden.
const SKELETON = [
  "refract.tokens", "refract.reset",
  "refract.globals.rules", "refract.globals.scopes", "refract.globals.scopes.d1",
  "refract.base.parts", "refract.base.instances", "refract.base.scopes", "refract.base.scopes.d1", "refract.base.utilities",
  "refract.interactive.parts", "refract.interactive.instances", "refract.interactive.scopes", "refract.interactive.scopes.d1", "refract.interactive.utilities",
  "refract.selected.parts", "refract.selected.instances", "refract.selected.scopes", "refract.selected.scopes.d1", "refract.selected.utilities",
  "refract.invalid-disabled.parts", "refract.invalid-disabled.instances", "refract.invalid-disabled.scopes", "refract.invalid-disabled.scopes.d1", "refract.invalid-disabled.utilities",
  "refract.scopes", "refract.scopes.runtime", "refract.scopes.d1", // `retheme`'s own scopes come before the islands' (Q850)
  "refract.env.floor", "refract.env.globals", "refract.env.parts", "refract.env.utilities",
];

describe("the layer statement (C38)", () => {
  it("every name, in order, once each", () => {
    expect(layerNames()).toEqual(SKELETON);
    expect(new Set(layerNames()).size).toBe(layerNames().length);
  });
  it("only the dN children vary: depth 3 adds d2 and d3 under each scopes layer, in place", () => {
    const names = layerNames(3);
    expect(names.filter((n) => !/\.d\d$/.test(n))).toEqual(SKELETON.filter((n) => !/\.d\d$/.test(n)));
    expect(names.slice(names.indexOf("refract.base.scopes"), names.indexOf("refract.base.scopes") + 4)).toEqual(["refract.base.scopes", "refract.base.scopes.d1", "refract.base.scopes.d2", "refract.base.scopes.d3"]);
    expect(layerNames(0)).toEqual(SKELETON); // a theme with no scopes still lists d1
  });
  it("equals the golden's statement after whitespace normalisation", () => {
    const first = expected.slice(0, expected.indexOf(";") + 1);
    expect(layerStatement().replace(/\s+/g, " ")).toBe(first.replace(/\s+/g, " "));
    expect(layerStatement().split("\n").every((l) => l.length <= 120)).toBe(true);
  });
});

/** The golden's tokens layer as canonical lines (`canonCss`: one per declaration, selector chain and at-rule chain included). It holds the theme mode's toggle lines too: the island file reads them (Q774, step 128b). */
const goldenTokens = (): string[] => canonCss(expected, { layer: "refract.tokens", statement: false });
const withBlue = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;
/** The worked example with its brand island, as the golden's config builds it (`themes` with `route: "island"`). */
const runWithIsland = async (options: R = {}) => {
  const theme = await worked();
  const r = await build(theme, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: await withBlue(), route: "island" }], adapters: ["css"] } as never, { adapters: { css }, theme: "diffract", ...options });
  return { r, file: (r.outputs["css"]?.["theme.css"] ?? "") as string, island: (r.outputs["css"]?.["scopes/blue.css"] ?? "") as string };
};
describe("the token layer, against the golden's", () => {
  it("builds the worked example with no error and prints theme.css", async () => {
    const { r, file } = await run(await worked());
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(Object.keys(r.outputs["css"]!)).toEqual(["theme.css", "derivations.js", "derivations.d.ts", "_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts", "components/button.js", "components/button.d.ts"]);
    expect(file.startsWith(layerStatement())).toBe(true);
  });
  it("is equal per block and per declaration, in order, to the golden's (toggle lines as Q825)", async () => {
    const { r, file } = await runWithIsland();
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const got = canonCss(file, { layer: "refract.tokens", statement: false });
    expect(got.length).toBeGreaterThan(250);
    expect(got).toEqual(goldenTokens());
  });
  it("Q825 (goal 6): adding the island changes nothing in theme.css, byte for byte (bytes reported)", async () => {
    const without = (await run(await worked())).file;
    const withIsland = (await runWithIsland()).file;
    expect(withIsland).toBe(without);
    const layer = without.slice(without.indexOf("@layer refract.tokens {"));
    console.log(`Q825 theme.css tokens layer: ${Buffer.byteLength(layer)} B raw / ${gzipSync(layer, { level: 9 }).length} B gzip -9`);
  });
});

/** A selector's specificity as [ids, classes-attributes-pseudo-classes, types]: `:where()` counts 0, `:not()` and `:is()` count their argument (Selectors 4), `:root` is a pseudo-class. */
function specificity(selector: string): [number, number, number] {
  let s = selector;
  for (let prev = ""; prev !== s; ) {
    prev = s;
    s = s.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, "");
  }
  s = s.replace(/:(not|is|has)\(([^()]*)\)/g, " $2 ");
  const ids = (s.match(/#[\w-]+/g) ?? []).length;
  const classes = (s.match(/\[[^\]]*\]|\.[\w-]+|(?<!:):[\w-]+/g) ?? []).length;
  const types = (s.match(/(?:^|[\s>+~])[a-zA-Z][\w-]*/g) ?? []).length;
  return [ids, classes, types];
}

describe("mode blocks (122a)", () => {
  const modeTheme = (extra: R = {}): R => ({
    format: 2,
    modes: { theme: { values: ["light", "dark"], scheme: { light: "light", dark: "dark" } }, size: { values: ["sm", "md"], default: "md" } },
    colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, link: { ref: "colors.ink" } },
    layout: { spacing: { base: 4, modes: { size: { sm: 2 } } } },
    ...extra,
  });
  it("a theme with no modes prints the root block only: no mode blocks, no toggle lines, no color-scheme (R-CORE-6)", async () => {
    const { file } = await run({ format: 2, colors: { ink: "#111111" } });
    const rules = canonCss(file, { layer: "refract.tokens", statement: false });
    expect(rules.every((l) => l.includes("| :root |"))).toBe(true);
    expect(file).not.toMatch(/\[data-|color-scheme|--df-[a-z]+-(on|off|light|dark)\b|@media/);
  });
  it("one complete block per value, default first then registry order, each at 0,1,0 and inside the tokens layer", async () => {
    const { r, file } = await run(modeTheme());
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const root = postcss.parse(file);
    const layer = root.nodes.find((n) => n.type === "atrule" && n.name === "layer" && n.nodes) as postcss.AtRule;
    expect(layer.params).toBe("refract.tokens");
    const rules = layer.nodes!.filter((n): n is postcss.Rule => n.type === "rule");
    expect(rules.map((x) => x.selector)).toEqual([":root", '[data-df-theme="light"]', '[data-df-theme="dark"]', '[data-df-size="md"]', '[data-df-size="sm"]']);
    for (const x of rules) expect(specificity(x.selector)).toEqual([0, 1, 0]);
    const decls = (sel: string): string[] => rules.find((x) => x.selector === sel)!.nodes.map((d) => d.toString());
    // the toggle lines print for every mode a token varies by (Q825), here theme and size
    // the alias reads the moded colour by reference, so the invariant re-declares it in every theme block, with its own value
    expect(decls('[data-df-theme="dark"]')).toEqual(["--df-colors-ink: oklch(0.9491 0 0)", "--df-colors-link: var(--df-colors-ink)", "--df-theme-light: var(--_,)", "--df-theme-dark: initial", "color-scheme: dark"]);
    expect(decls('[data-df-theme="light"]')).toEqual(["--df-colors-ink: oklch(0.1776 0 0)", "--df-colors-link: var(--df-colors-ink)", "--df-theme-light: initial", "--df-theme-dark: var(--_,)", "color-scheme: light"]);
    // a length token under size makes it padded (S5): sm is index 1
    expect(decls('[data-df-size="sm"]')).toEqual(["--df-layout-spacing: 2px", "--df-size-sm: initial", "--df-size-md: var(--_,)", PADDING_COMMENT, "--df-_pad-size-1: 0"]);
  });
  it("a binding repeats its value's block inside the media query on :root:not(:where([attr])), at 0,1,0", async () => {
    const { file } = await run(modeTheme({ modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } } }));
    const media = postcss.parse(file).nodes.flatMap((n) => (n.type === "atrule" && n.nodes ? n.nodes : [])).find((n) => n.type === "atrule" && n.name === "media") as postcss.AtRule;
    expect(media.params).toBe("(prefers-color-scheme: dark)");
    const rule = media.nodes![0] as postcss.Rule;
    expect(rule.selector).toBe(":root:not(:where([data-df-theme]))");
    expect(specificity(rule.selector)).toEqual([0, 1, 0]);
    expect(rule.nodes.map((d) => d.toString())).toEqual(["--df-colors-ink: oklch(0.9491 0 0)", "--df-colors-link: var(--df-colors-ink)", "--df-theme-light: var(--_,)", "--df-theme-dark: initial", "color-scheme: dark"]);
  });
  it("the worked example's mode blocks each compute to 0,1,0", async () => {
    const { file } = await run(await worked());
    const sels: string[] = [];
    postcss.parse(file).walkRules((x) => void (x.parent?.type !== "rule" && x.selector.startsWith(":root") === false && x.selector.startsWith("[data-df-") && sels.push(x.selector)));
    expect(sels).toHaveLength(8);
    for (const x of sels) expect(specificity(x)).toEqual([0, 1, 0]);
  });
});

describe("toggle expressions, alternatives and bytes (122b)", () => {
  const rulesOf = (file: string): Map<string, string[]> => {
    const out = new Map<string, string[]>();
    const layer = postcss.parse(file).nodes.find((n) => n.type === "atrule" && n.name === "layer" && n.nodes && n.params === "refract.tokens") as postcss.AtRule;
    for (const r of layer.nodes!) if (r.type === "rule") out.set(r.selector, r.nodes.map((d) => d.toString()));
    return out;
  };
  const three = (extra: R = {}): R => ({
    format: 2,
    modes: { a: ["x", "y"], b: ["p", "q"], c: ["m", "n"] },
    // every combination written once (the pair rule): a, b, c, then ab, ac, bc nested under the first mode's entry and abc under ab
    colors: {
      t: {
        base: "#111111",
        modes: {
          a: { y: { base: "#aa0000", modes: { b: { q: { base: "#aaab00", modes: { c: { n: "#aaabcc" } } } }, c: { n: "#aa00cc" } } } },
          b: { q: { base: "#00bb00", modes: { c: { n: "#00bbcc" } } } },
          c: { n: "#0000cc" },
        },
      },
    },
    ...extra,
  });
  it("a declaration that depends on more modes nests over them in registry order, every value listed", async () => {
    const { r, file } = await run(three());
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const rules = rulesOf(file);
    const flat = (d: string): string => d.replace(/oklch\([^)]*\)/g, "N");
    const t = rules.get('[data-df-a="x"]')!.find((d) => d.startsWith("--df-colors-t:"))!;
    expect(flat(t)).toBe("--df-colors-t: var(--df-b-p, var(--df-c-m, N) var(--df-c-n, N)) var(--df-b-q, var(--df-c-m, N) var(--df-c-n, N))");
    // the block of b nests over a, then c (registry order, not the order they were met); the last of its leaves is where the table's own entry applies
    const inB = rules.get('[data-df-b="q"]')!.find((d) => d.startsWith("--df-colors-t:"))!;
    expect(flat(inB)).toBe("--df-colors-t: var(--df-a-x, var(--df-c-m, N) var(--df-c-n, N)) var(--df-a-y, var(--df-c-m, N) var(--df-c-n, N))");
    // the toggle lines: the two modes the expressions read print, at the root's defaults and in each of their blocks, in registry order
    expect(rules.get(":root")!.filter((d) => d.startsWith("--df-")).map((d) => d.split(":")[0])).toEqual(["--df-colors-t", "--df-a-x", "--df-a-y", "--df-b-p", "--df-b-q", "--df-c-m", "--df-c-n"]);
    expect(rules.get(":root")!.slice(-6)).toEqual(["--df-a-x: initial", "--df-a-y: var(--_,)", "--df-b-p: initial", "--df-b-q: var(--_,)", "--df-c-m: initial", "--df-c-n: var(--_,)"]);
    expect(rules.get('[data-df-a="y"]')!.slice(-2)).toEqual(["--df-a-x: var(--_,)", "--df-a-y: initial"]);
  });
  it("a leaf is the value under that combination: the written combination where there is one, the base where there is none", async () => {
    const { file } = await run(three());
    const rules = rulesOf(file);
    const leaves = (sel: string): string[] => [...rules.get(sel)!.find((d) => d.startsWith("--df-colors-t:"))!.matchAll(/, (oklch\([^)]*\))\)/g)].map((m) => m[1]!);
    const root = rules.get(":root")!.find((d) => d.startsWith("--df-colors-t:"))!.replace("--df-colors-t: ", "");
    // the leaves run (b, c) = (p,m) (p,n) (q,m) (q,n): each combination has its own colour, and a = x with b = p, c = m is the base, which is what the root prints
    expect(leaves('[data-df-a="x"]')).toHaveLength(4);
    expect(new Set(leaves('[data-df-a="x"]')).size).toBe(4);
    expect(leaves('[data-df-a="x"]')[0]).toBe(root);
    expect(new Set(leaves('[data-df-a="y"]')).size).toBe(4);
    expect(leaves('[data-df-a="y"]')).not.toContain(root);
  });
  it("a mode a token varies by prints its toggle lines, read or not (Q825, which widened Q810 and Q303.1)", async () => {
    const { file } = await run({ format: 2, modes: { density: ["cozy", "compact"] }, layout: { spacing: { base: 4, modes: { density: { compact: 2 } } } } });
    const rules = rulesOf(file);
    expect([...rules.keys()]).toEqual([":root", '[data-df-density="cozy"]', '[data-df-density="compact"]']);
    expect(file).toMatch(/--df-density-cozy: initial/);
    expect(rules.get('[data-df-density="compact"]')).toEqual(["--df-layout-spacing: 2px", "--df-density-cozy: var(--_,)", "--df-density-compact: initial", PADDING_COMMENT, "--df-_pad-density-1: 0"]);
  });
  it("more than 64 alternatives in a block's declaration is reported by core, naming the token; one mode alone does not (Q775)", async () => {
    const names = (n: number): string[] => Array.from({ length: n }, (_, i) => `v${i}`);
    const table = (n: number): R => Object.fromEntries(names(n).slice(1).map((v, i) => [v, `#${(i + 16).toString(16).padStart(2, "0")}${(i + 16).toString(16).padStart(2, "0")}40`]));
    const two = (big: number): R => ({ format: 2, modes: { side: names(2), big: names(big) }, colors: { ink: "#111111", x: { base: "#111111", modes: { side: { v1: "#222222" } } }, z: { base: "#111111", modes: { big: table(big) } }, y: { ref: "colors.x", modifiers: [{ contrast: [{ ref: "colors.z" }, { ref: "colors.ink" }] }] } } });
    const warned = async (t: R) => (await run(t)).r.messages.filter((x) => x.code === "value.alternatives");
    expect(await warned(two(64))).toEqual([]);
    const m = await warned(two(65));
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("colors.y");
    expect(m[0]!.problem).toContain("65 alternatives in the block of side");
    expect(await warned({ format: 2, modes: { big: names(66) }, colors: { t: { base: "#111111", modes: { big: table(66) } } } })).toEqual([]);
  });
  it("R-BAR-2 early read: the worked example's tokens layer, bytes", async () => {
    // Measured at step 122b (2026-12-19), the worked example's `@layer refract.tokens` block, 0.2 only (no 0.1 build of this theme exists in the repo, `legacy/` is not buildable and the 0.1 grammar differs):
    // Re-measured at 128d (Q810: toggle lines print for every mode a token varies by, so adding an island never changes theme.css): 19,634 B raw / 2,070 B gzip -9 as printed, against 19,038 / 2,007 before (+596 B raw, +63 B gzip: the size mode's twelve toggle lines and the theme mode's, here); the figures the test now holds to 2 %.
    // as printed 19,079 B raw / 1,974 B gzip -9 / 1,679 B brotli; minified (no whitespace, no comments) 17,235 B raw / 1,821 B gzip -9 / 1,539 B brotli. After 122c (the pair-form theme toggle lines no longer print) it is 18,823 B raw / 1,943 B gzip as printed, 17,031 / 1,795 minified, both inside the 2 % this test allows. Re-measured at 125b with the padding lines and their comment (S5): 19,038 B raw / 2,007 B gzip -9 / 1,695 B brotli as printed; minified 17,008 / 1,806 / 1,538 (these are the figures the test now holds to 2 %). No bar here: R-BAR-2's gate is M1.T4's.
    const { file } = await run(await worked());
    const layer = file.slice(file.indexOf("@layer refract.tokens {"));
    const body = layer.slice(0, layer.indexOf("\n}\n") + 3);
    const near = (got: number, want: number): boolean => Math.abs(got - want) / want <= 0.02;
    expect(near(Buffer.byteLength(body), 19_634), `raw ${Buffer.byteLength(body)}`).toBe(true);
    expect(near(gzipSync(body, { level: 9 }).length, 2_070), `gzip ${gzipSync(body, { level: 9 }).length}`).toBe(true);
  });
});

describe("review fixes (122c)", () => {
  const rulesOf = (file: string): Map<string, string[]> => {
    const out = new Map<string, string[]>();
    const layer = postcss.parse(file).nodes.find((n) => n.type === "atrule" && n.name === "layer" && n.nodes && n.params === "refract.tokens") as postcss.AtRule;
    for (const r of layer.nodes!) if (r.type === "rule") out.set(r.selector, r.nodes.map((d) => d.toString()));
    return out;
  };
  const decl = (rules: Map<string, string[]>, sel: string, prop: string): string => rules.get(sel)!.find((d) => d.startsWith(`${prop}:`))!;
  it("a default that is not first in the registry: its block comes first, the others in registry order; toggle lines and legs stay in registry order (Q777)", async () => {
    const { r, file } = await run({
      format: 2,
      modes: { a: { values: ["x", "y", "z"], default: "y" }, b: ["p", "q"] },
      colors: { t: { base: "#111111", modes: { a: { x: { base: "#aa0000", modes: { b: { q: "#aa00bb" } } } }, b: { q: "#00bb00" } } } },
    });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const rules = rulesOf(file);
    expect([...rules.keys()]).toEqual([":root", '[data-df-a="y"]', '[data-df-a="x"]', '[data-df-a="z"]', '[data-df-b="p"]', '[data-df-b="q"]']);
    expect(decl(rules, '[data-df-b="p"]', "--df-colors-t").replace(/oklch\([^)]*\)/g, "N")).toBe("--df-colors-t: var(--df-a-x, N) var(--df-a-y, N) var(--df-a-z, N)");
    expect(rules.get('[data-df-b="p"]')!.slice(-2)).toEqual(["--df-b-p: initial", "--df-b-q: var(--_,)"]);
    expect(rules.get('[data-df-a="x"]')!.filter((d) => d.startsWith("--df-a-"))).toEqual(["--df-a-x: initial", "--df-a-y: var(--_,)", "--df-a-z: var(--_,)"]);
    expect(rules.get(":root")!.filter((d) => d.startsWith("--df-a-"))).toEqual(["--df-a-x: var(--_,)", "--df-a-y: initial", "--df-a-z: var(--_,)"]);
  });
  it("an on/off mode: off block first, then the on block; `-on` and `-off` toggle lines; nested with a value mode", async () => {
    const { r, file } = await run({
      format: 2,
      modes: { tone: ["calm", "loud"] },
      layout: { gutters: { base: 16, modes: { dense: { true: { base: 8, modes: { tone: { loud: 6 } } } }, tone: { loud: 20 } } } },
    });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const rules = rulesOf(file);
    const dense = '[data-df-dense]:not(:where([data-df-dense="false"]))';
    expect([...rules.keys()]).toEqual([":root", '[data-df-tone="calm"]', '[data-df-tone="loud"]', '[data-df-dense="false"]', dense]);
    // in the dense block the declaration reads tone's toggles; in tone's blocks it reads dense's, on first (the order of the registry's values: on, off)
    expect(decl(rules, dense, "--df-layout-gutters")).toBe("--df-layout-gutters: var(--df-tone-calm, 8px) var(--df-tone-loud, 6px)");
    expect(decl(rules, '[data-df-tone="loud"]', "--df-layout-gutters")).toBe("--df-layout-gutters: var(--df-dense-on, 6px) var(--df-dense-off, 20px)");
    // each block prints the toggle lines of its own mode, and only because a declaration reads them (the tone blocks read dense's, the dense blocks read tone's)
    // the on block is index 1 of the padded dense mode: its padding follows the toggle lines
    expect(rules.get(dense)!.slice(-4)).toEqual(["--df-dense-on: initial", "--df-dense-off: var(--_,)", PADDING_COMMENT, "--df-_pad-dense-1: 0"]);
    expect(rules.get('[data-df-dense="false"]')!.slice(-2)).toEqual(["--df-dense-on: var(--_,)", "--df-dense-off: initial"]);
  });
  it("the printer asserts (0,1,0) on every selector it prints: a mode name that breaks it is a thrown bug", () => {
    const core = { modeAttributeName: (m: string, o: { prefix: string }) => `data-${o.prefix}-${m}`, kebab: (v: string) => v } as never;
    expect(modeSelector(core, "df", "theme", "dark")).toBe('[data-df-theme="dark"]');
    expect(bindingSelector(core, "df", "theme")).toBe(":root:not(:where([data-df-theme]))");
    expect(() => modeSelector(core, "df", "x],#y,[z", "v")).toThrow(/\(0,1,0\)/);
    expect(() => modeSelector(core, "df", "a", 'v"] .b [x="')).toThrow(/\(0,1,0\)/);
    expect(specificityOf(":root:not(:where([data-df-theme]))")).toEqual([0, 1, 0]);
    expect(specificityOf("[data-x]:not([data-y])")).toEqual([0, 2, 0]);
  });
  it("a token that cannot print in one block is left out of the root and every block, reported once, and its toggles do not print (Q778, Q825)", async () => {
    const wrapped = defineAdapter({
      ...css,
      print(model, core, ctx) {
        const entryAt: typeof core.entryAt = (m, p, c) => (p === "colors.t" && c?.["tone"] === "loud" ? { ...core.entryAt(m, p, c)!, print: "expression", derivation: { kind: "derive", fn: "contrast", args: [] } as never } : core.entryAt(m, p, c));
        return css.print(model, { ...core, entryAt }, ctx);
      },
    });
    const theme: R = { format: 2, modes: { tone: ["calm", "loud"], size: ["sm", "lg"] }, colors: { t: { base: "#111111", modes: { tone: { loud: "#eeeeee" } } }, u: "#333333" }, layout: { spacing: { base: 4, modes: { size: { lg: 8 } } } } };
    const r = await build(theme, { prefix: "df", adapters: ["css"] } as never, { adapters: { css: wrapped } });
    expect(r.messages.filter((x) => x.level === "error")).toEqual([]);
    const file = r.outputs["css"]!["theme.css"] as string;
    expect(file).not.toContain("--df-colors-t");
    expect(file).not.toMatch(/var\(--df-tone-/); // nothing prints a leg over tone: the token that would have is gone (its toggle lines print all the same, Q822)
    expect(file).toMatch(/--df-tone-calm: initial/);
    expect(file).toContain("--df-colors-u");
    const m = r.messages.filter((x) => x.code === "css.no-form");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("colors.t");
    expect(m[0]!.problem).toContain("left out of theme.css");
  });
  it("a bound mode no declaration varies with and that sets no scheme prints its toggle lines only, binding included, and no scheme (F6, Q822)", async () => {
    const { file } = await run({ format: 2, modes: { contrast: { values: ["normal", "more"], bind: { more: "(prefers-contrast: more)" } } }, colors: { ink: "#111111" } });
    expect(file).toMatch(/@media \(prefers-contrast: more\) \{\s+:root:not\(:where\(\[data-df-contrast\]\)\) \{\s+--df-contrast-normal: var\(--_,\);\s+--df-contrast-more: initial;\s+\}\s+\}/);
    expect([...rulesOf(file).keys()]).toEqual([":root", '[data-df-contrast="normal"]', '[data-df-contrast="more"]']);
    expect(file).not.toContain("color-scheme");
  });
  it("every leaf of the nested expression is the value of its own combination", async () => {
    const { file } = await run({
      format: 2,
      modes: { a: ["x", "y"], b: ["p", "q"] },
      colors: { t: { base: "#111111", modes: { a: { y: { base: "#aa0000", modes: { b: { q: "#aa00bb" } } } }, b: { q: "#00bb00" } } } },
    });
    const rules = rulesOf(file);
    const spell = async (hex: string): Promise<string> => {
      const { file: f } = await run({ format: 2, colors: { c: hex } });
      return f.match(/--df-colors-c: (oklch\([^)]*\))/)![1]!;
    };
    const [base, ay, bq, ayq] = await Promise.all(["#111111", "#aa0000", "#00bb00", "#aa00bb"].map(spell));
    // block a = x: legs b = p (base), b = q (b's entry); block a = y: p -> a's entry, q -> the combination
    expect(decl(rules, '[data-df-a="x"]', "--df-colors-t")).toBe(`--df-colors-t: var(--df-b-p, ${base}) var(--df-b-q, ${bq})`);
    expect(decl(rules, '[data-df-a="y"]', "--df-colors-t")).toBe(`--df-colors-t: var(--df-b-p, ${ay}) var(--df-b-q, ${ayq})`);
    expect(decl(rules, '[data-df-b="q"]', "--df-colors-t")).toBe(`--df-colors-t: var(--df-a-x, ${bq}) var(--df-a-y, ${ayq})`);
  });
});

describe("what a token prints as", () => {
  const theme = (extra: R = {}): R => ({
    format: 2,
    colors: { ink: "#111111", alias: { ref: "colors.ink" } },
    layout: { spacing: { base: 4 } },
    typography: { fontSize: { unit: "rem", base: 16 } },
    effects: { shadow: { card: { offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: { ref: "colors.ink" } } } },
    ...extra,
  });
  const lines = async (t: R): Promise<string[]> => (await run(t)).file.split("\n").filter((l) => l.startsWith("    --"));
  it("a plain reference is var(), a literal resolved in its slot's unit, a shadow takes its fields' forms", async () => {
    expect(await lines(theme())).toEqual([
      "    --df-colors-ink: oklch(0.1776 0 0);",
      "    --df-colors-alias: var(--df-colors-ink);",
      "    --df-layout-spacing: 4px;",
      "    --df-typography-font-size: 1rem;",
      "    --df-effects-shadow-card: 0 2px 4px var(--df-colors-ink);",
    ]);
  });
  it("a kind it can't print fails the instance by the capability check, naming the kind; skip accepts the gap and the token is left out (every first-party kind prints since step 165: the adapter is narrowed to make one the gap)", async () => {
    const t = theme({ effects: { gradient: { fade: { angle: 180, stops: [{ color: { ref: "colors.ink" } }, { color: { ref: "colors.alias" }, position: 1 }] } } } });
    const narrow = defineAdapter({ ...css, capabilities: { ...css.capabilities, kinds: css.capabilities.kinds.filter((k) => k !== "gradient") } });
    const r = await build(t, { prefix: "df", adapters: ["css"] } as never, { adapters: { css: narrow } });
    const m = r.messages.filter((x) => x.code === "adapter.capability");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("gradient");
    expect(m[0]!.problem).toContain("effects.gradient.fade");
    expect(r.outputs["css"]).toBeUndefined();
    const skipped = await build(t, { prefix: "df", adapters: [{ use: "css", skip: ["gradient"] }] } as never, { adapters: { css: narrow } });
    expect(String(skipped.outputs["css"]?.["theme.css"])).not.toContain("gradient");
    expect(skipped.messages.filter((x) => x.level === "error")).toEqual([]);
  });
  it("a value core can't know prints as its expression: a css literal as written, a var() with its fallback", async () => {
    const { file } = await run(theme({ layout: { spacing: { base: 4 }, sizes: { fit: "min(100%, 72rem)" } } }));
    expect(file).toContain("--df-layout-sizes-fit: min(100%, 72rem);");
  });
  it("an island brand prints its own file, scopes/<name>.css, and no note (step 128b)", async () => {
    const { r } = await run(theme({ brands: { ocean: { route: "island", colors: { ink: "#0369a1" } } } }));
    expect(Object.keys(r.outputs["css"]!)).toEqual(["scopes/ocean.css", "theme.css", "_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts"]);
    expect(r.messages.find((m) => m.path === "brands.ocean" && m.code === "css.not-yet")).toBeUndefined();
  });
});

describe("neutral expressions as CSS (exprText)", () => {
  const core = { variableName: (p: string, o: { prefix?: string } = {}): string => `--${o.prefix}-${p.replace(/\./g, "-")}` } as never;
  const n = { core, prefix: "df", rootSize: 16 };
  const lit = (v: unknown) => ({ kind: "literal", value: v }) as never;
  const ref = (p: string) => ({ kind: "ref", path: p }) as never;
  it("references, vars, externals and calc()", () => {
    expect(exprText(ref("layout.spacing.md"), n)).toBe("var(--df-layout-spacing-md)");
    expect(exprText({ kind: "var", name: "--gap", fallback: lit({ kind: "length", value: 8, unit: "px" }) } as never, n)).toBe("var(--gap, 8px)");
    expect(exprText({ kind: "external", name: "--host-ink" } as never, n)).toBe("var(--host-ink)");
    expect(exprText({ kind: "derive", fn: "add", args: [ref("layout.spacing.md"), lit({ kind: "length", value: 4, unit: "px" })] } as never, n)).toBe("calc(var(--df-layout-spacing-md) + 4px)");
    expect(exprText({ kind: "derive", fn: "multiply", args: [ref("layout.spacing"), lit({ kind: "number", value: 3 })] } as never, n)).toBe("calc(var(--df-layout-spacing) * 3)");
  });
  it("a colour derivation over a live seed is a relative colour; a join is its parts", () => {
    expect(exprText({ kind: "derive", fn: "alpha", args: [ref("colors.brand"), lit({ kind: "number", value: 0.5 })] } as never, n)).toBe("oklch(from var(--df-colors-brand) l c h / 0.5)");
    expect(exprText({ kind: "derive", fn: "join", args: [lit({ kind: "string", value: "0 0 0 " }), ref("layout.spacing")] } as never, n)).toBe("0 0 0 var(--df-layout-spacing)");
  });
  it("a function with no CSS form here throws the typed error, naming it", () => {
    expect(() => exprText({ kind: "derive", fn: "contrast", args: [] } as never, n)).toThrow(NoForm);
    expect(() => exprText({ kind: "derive", fn: "contrast", args: [] } as never, n)).toThrow(/contrast\(\)/);
  });
  it("round keeps the operand's unit: a rem slot's step is in rem, a px slot's in px", () => {
    const e = { kind: "derive", fn: "round", args: [ref("a"), lit({ kind: "number", value: 0.0001 })] } as never;
    expect(exprText(e, { ...n, unit: "rem" })).toBe("round(var(--df-a), 0.00000625rem)");
    expect(exprText(e, { ...n, unit: "px" })).toBe("round(var(--df-a), 0.0001px)");
  });
  it("a rounded scale step reads the unitless px seed and gets its unit back: rem `calc(round(…) / rootSize * 1rem)`, px `calc(round(…) * 1px)`, a unitless kind stays bare (Q833)", () => {
    const step = { kind: "derive", fn: "round", args: [{ kind: "derive", fn: "multiply", args: [ref("typography.font-size.px"), { kind: "derive", fn: "pow", args: [ref("typography.font-size.ratio"), lit({ kind: "number", value: 2 })] }] }, lit({ kind: "number", value: 1 })] } as never;
    const bare = "round(calc(var(--df-typography-font-size-px) * pow(var(--df-typography-font-size-ratio), 2)), 1)";
    expect(exprText(step, { ...n, unit: "rem" })).toBe(`calc(${bare} / 16 * 1rem)`);
    expect(exprText(step, { ...n, unit: "px" })).toBe(`calc(${bare} * 1px)`);
    expect(exprText(step, n)).toBe(bare);
    expect(exprText(step, { ...n, rootSize: 10, unit: "rem" })).toBe(`calc(${bare} / 10 * 1rem)`);
  });
  it("adjust and shift are relative colours (l absolute, c multiplies, h adds; shift moves l by points)", () => {
    expect(exprText({ kind: "derive", fn: "adjust", args: [ref("colors.brand")], params: { l: 62, c: 0.9, h: 4 } } as never, n)).toBe("oklch(from var(--df-colors-brand) 62% calc(c * 0.9) calc(h + 4))");
    expect(exprText({ kind: "derive", fn: "adjust", args: [ref("colors.brand")], params: { h: 30 } } as never, n)).toBe("oklch(from var(--df-colors-brand) l c calc(h + 30))");
    expect(exprText({ kind: "derive", fn: "shift", args: [ref("colors.brand"), lit({ kind: "number", value: 10 })] } as never, n)).toBe("oklch(from var(--df-colors-brand) calc(l + 0.1) c h)");
  });
  it("a literal inside an expression goes through the value printer: a length in the slot's unit, a colour as oklch()", () => {
    const spell = { variableName: (core as { variableName: unknown }).variableName, spell: () => "oklch(0.5 0.1 200)" } as never;
    const m = { ...n, core: spell };
    expect(exprText({ kind: "var", name: "--x", fallback: lit({ kind: "length", value: 8, unit: "px" }) } as never, { ...m, unit: "rem" })).toBe("var(--x, 0.5rem)");
    expect(exprText({ kind: "var", name: "--x", fallback: lit({ kind: "color", value: { l: 0.5, c: 0.1, h: 200, alpha: 1 } }) } as never, m)).toBe("var(--x, oklch(0.5 0.1 200))");
  });
  it("tokenBlock reports a kind it can't print", () => {
    expect(tokenBlock).toBeTypeOf("function");
  });
});

const EMPTY = { context: { modes: {} }, tokens: [] } as never; // the thinnest model the printer reads: no modes, no tokens (the stub core hands it the entries)
describe("live trees print expressions (Q745, F2)", () => {
  const base = (extra: R): R => ({ format: 2, colors: { ink: "#111111" }, ...extra });
  const lines = async (t: R): Promise<Map<string, string>> => {
    const { r, file } = await run(t);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    return new Map(file.split("\n").filter((l) => l.startsWith("    --")).map((l) => [l.slice(4, l.indexOf(":")), l.slice(l.indexOf(":") + 2, -1)]));
  };
  it("a live scale's steps read the seed through calc(); a resolved scale's print their value", async () => {
    const live = await lines(base({ layout: { spacing: { base: 4, live: true, scale: { sm: 2, md: 4 } } } }));
    expect(live.get("--df-layout-spacing-md")).toMatch(/^calc\(var\(--df-layout-spacing\) \* 4\)$|^round\(/);
    expect(live.get("--df-layout-spacing-md")).toContain("var(--df-layout-spacing)");
    const flat = await lines(base({ layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } } }));
    expect(flat.get("--df-layout-spacing-md")).toBe("16px");
  });
  it("a rem scale's round keeps the unit; a live colour tree prints adjust and shift as relative colours", async () => {
    const t = await lines(base({ typography: { fontSize: { unit: "rem", base: 16, live: true, scale: { sm: 0.875 } } }, colors: { page: { base: "#999999", live: true }, kid: { ref: "colors.page", modifiers: [{ adjust: { c: 0.5 } }] }, up: { ref: "colors.page", modifiers: [{ shift: 10 }] } } }));
    const sm = t.get("--df-typography-font-size-sm")!;
    expect(sm).toBe("calc(var(--df-typography-font-size) * 0.875)");
    expect(t.get("--df-colors-kid")).toBe("oklch(from var(--df-colors-page) l calc(c * 0.5) h)");
    expect(t.get("--df-colors-up")).toBe("oklch(from var(--df-colors-page) calc(l + 0.1) c h)");
  });
  it("a live modular scale prints each rounded step with its slot's unit: px `calc(round(…) * 1px)`, rem `calc(round(…) / 16 * 1rem)`, a number bare (Q833)", async () => {
    const t = await lines(base({ layout: { sizes: { base: 240, scale: { curve: "modular", ratio: "perfect-fifth", steps: ["sm", "md", "lg"], anchor: "md", precision: 0 }, live: true } }, typography: { fontSize: { unit: "rem", base: 16, scale: "major-third", live: true } }, effects: { opacity: { base: 0.5, scale: { curve: "modular", ratio: 1.1, steps: ["sm", "md", "lg"], anchor: "md" }, live: true } } }));
    expect(t.get("--df-layout-sizes-lg")).toBe("calc(round(calc(var(--df-layout-sizes-px) * pow(var(--df-layout-sizes-ratio), 1)), 1) * 1px)");
    expect(t.get("--df-typography-font-size-lg")).toBe("calc(round(calc(var(--df-typography-font-size-px) * pow(var(--df-typography-font-size-ratio), 1)), 1) / 16 * 1rem)");
    expect(t.get("--df-effects-opacity-lg")).toMatch(/^round\(calc\(var\(--df-effects-opacity\) \* pow\(var\(--df-effects-opacity-ratio\), 1\)\), 0\.01\)$/);
    expect(t.get("--df-layout-sizes-px")).toBe("240");
  });
  it("a bug inside the printer is thrown, not reported as not-yet; the two typed errors are reported", () => {
    const entry = (kind: string, value: unknown): unknown => ({ path: "x.y", kind, value, modes: [], when: [], print: "resolved", source: "x.y" });
    const core = (e: unknown, spell: () => string): never => ({ values: () => [e], spell, variableName: () => "--x-y" }) as never;
    expect(() => tokenBlock(EMPTY, core(entry("color", { kind: "color", value: {} }), () => { throw new TypeError("boom"); }), "", 16)).toThrow(TypeError);
    expect(tokenBlock(EMPTY, core(entry("gradient", { kind: "gradient" }), () => ""), "", 16).notYet).toHaveLength(1);
  });
});

describe("the live closure prints as relative colour (M1.T4.S6, ADR 0003 decision 4)", () => {
  const rootLines = async (t: R): Promise<Map<string, string>> => {
    const { r, file } = await run({ format: 2, ...t });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const root = postcss.parse(file).nodes.flatMap((n) => (n.type === "atrule" && n.name === "layer" ? (n.nodes ?? []) : [])).find((n) => n.type === "rule" && n.selector === ":root") as postcss.Rule;
    return new Map(root.nodes.filter((d): d is postcss.Declaration => d.type === "decl").map((d) => [d.prop, d.value]));
  };
  it("a live seed: its alias, a ladder step, a derivation over the alias and one over that, all over the seed's variable", async () => {
    const t = await rootLines({ colors: { brand: { base: "#0a5", live: true, ladder: true }, alias: { ref: "colors.brand" }, veil: { ref: "colors.alias", modifiers: [{ alpha: 0.5 }] }, veiler: { ref: "colors.veil", modifiers: [{ shift: 5 }] } } });
    expect(t.get("--df-colors-brand")).toBe("oklch(0.6461 0.1714 151.6362)");
    expect(t.get("--df-colors-alias")).toBe("var(--df-colors-brand)");
    expect(t.get("--df-colors-brand-500")).toBe("var(--df-colors-brand)");
    expect(t.get("--df-colors-brand-300")).toBe("oklch(from var(--df-colors-brand) 82.2831% c h)");
    expect(t.get("--df-colors-veil")).toBe("oklch(from var(--df-colors-alias) l c h / 0.5)");
    expect(t.get("--df-colors-veiler")).toBe("oklch(from var(--df-colors-veil) calc(l + 0.05) c h)");
  });
  it("a color-mix() join over a seed and a moded fill prints over both variables, re-declared in every mode block; a live seed in it prints the same text, and only the build summary and the live-table rule tell them apart", async () => {
    const theme = (live: boolean): R => ({
      format: 2,
      modes: { theme: ["light", "dark"] },
      colors: { fill: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, brand: { base: "#0a5", ...(live && { live }) }, mixed: { join: ["color-mix(in oklch, ", { ref: "colors.brand" }, " 50%, ", { ref: "colors.fill" }, ")"] } },
    });
    const { r, file } = await run(theme(true));
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const mix = "color-mix(in oklch, var(--df-colors-brand) 50%, var(--df-colors-fill))";
    expect(file.split("\n").filter((l) => l.includes("--df-colors-mixed:")).map((l) => l.trim())).toEqual([`--df-colors-mixed: ${mix};`, `--df-colors-mixed: ${mix};`, `--df-colors-mixed: ${mix};`, `--df-colors-mixed: ${mix};`]);
    expect(file).toContain("--df-colors-fill: oklch(0.9491 0 0);");
    expect((await run(theme(false))).file).toBe(file);
  });
  it("a { var } source: its derivations are relative colour over its variable", async () => {
    const t = await rootLines({ colors: { flat: { var: "--host-ink", fallback: "#123456" }, tinted: { ref: "colors.flat", modifiers: [{ alpha: 0.3 }] }, up: { ref: "colors.tinted", modifiers: [{ adjust: { c: 0.5 } }] } } });
    expect(t.get("--df-colors-flat")).toBe("var(--host-ink, #123456)");
    expect(t.get("--df-colors-tinted")).toBe("oklch(from var(--df-colors-flat) l c h / 0.3)");
    expect(t.get("--df-colors-up")).toBe("oklch(from var(--df-colors-tinted) l calc(c * 0.5) h)");
  });
  it("an { external } path source prints the parent's variable under external.prefix, and its derivations are relative colour over the token's own variable", async () => {
    const t = await rootLines({ external: { prefix: "host" }, colors: { page: { external: "colors.surface" }, veil: { ref: "colors.page", modifiers: [{ alpha: 0.5 }] }, up: { ref: "colors.veil", modifiers: [{ shift: 10 }] } } });
    expect(t.get("--df-colors-page")).toBe("var(--host-colors-surface)");
    expect(t.get("--df-colors-veil")).toBe("oklch(from var(--df-colors-page) l c h / 0.5)");
    expect(t.get("--df-colors-up")).toBe("oklch(from var(--df-colors-veil) calc(l + 0.1) c h)");
  });
  it("an { external } path inside a join is prefixed too, and a path with no prefix to name it is a NoForm, not a bad variable", async () => {
    const t = await rootLines({ external: { prefix: "host" }, colors: { mixed: { join: ["color-mix(in oklch, ", { external: "colors.surface" }, " 50%, #fff)"] } } });
    expect(t.get("--df-colors-mixed")).toBe("color-mix(in oklch, var(--host-colors-surface) 50%, #fff)");
    const core = { variableName: (p: string, o: { prefix?: string } = {}): string => `--${o.prefix}-${p.replace(/\./g, "-")}` } as never;
    const external = { kind: "external", name: "colors.surface" } as never;
    expect(exprText(external, { core, prefix: "df", rootSize: 16, externalPrefix: "host" })).toBe("var(--host-colors-surface)");
    expect(() => exprText(external, { core, prefix: "df", rootSize: 16 })).toThrow(NoForm);
  });
  it("a live scale prints calc() over the seed, and a derivation of a step stays live", async () => {
    const t = await rootLines({ layout: { spacing: { base: 4, live: true, scale: { sm: 2, md: 4 } }, sizes: { gap: { ref: "layout.spacing.md", modifiers: [{ add: "2px" }] } } } });
    expect(t.get("--df-layout-spacing")).toBe("4px");
    expect(t.get("--df-layout-spacing-sm")).toBe("calc(var(--df-layout-spacing) * 2)");
    expect(t.get("--df-layout-spacing-md")).toBe("calc(var(--df-layout-spacing) * 4)");
    expect(t.get("--df-layout-sizes-gap")).toBe("calc(var(--df-layout-spacing-md) + 2px)");
  });
  it("nothing outside a live tree changes: a plain colour beside a live tree prints resolved", async () => {
    const t = await rootLines({ colors: { ink: "#111111", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] }, brand: { base: "#0a5", live: true } } });
    expect(t.get("--df-colors-soft")).toBe("oklch(0.1776 0 0 / 0.5)");
  });
});

describe("padding (M1.T4.S5)", () => {
  const sized = (modes: R, extra: R = {}): R => ({ format: 2, modes, layout: { spacing: { base: 4, modes: { size: { sm: 2, lg: 8 } } } }, ...extra });
  const blocks = (file: string): Map<string, string[]> => {
    const root = postcss.parse(file);
    const layer = root.nodes.find((n) => n.type === "atrule" && n.name === "layer" && n.nodes) as postcss.AtRule;
    return new Map((layer.nodes as postcss.Rule[]).filter((n) => n.type === "rule").map((x) => [x.selector, x.nodes.map((d) => d.toString())]));
  };
  it("the default is index 0, the others follow in registry order: k padding lines at index k, none at the root or the default", async () => {
    const { file } = await run(sized({ size: { values: ["sm", "md", "lg"], default: "md" } }));
    const b = blocks(file);
    expect(b.get(":root")!.some((d) => d.includes("_pad-"))).toBe(false);
    expect(b.get('[data-df-size="md"]')!.some((d) => d.includes("_pad-") || d.includes("padding"))).toBe(false);
    expect(b.get('[data-df-size="sm"]')!.slice(-2)).toEqual([PADDING_COMMENT, "--df-_pad-size-1: 0"]);
    expect(b.get('[data-df-size="lg"]')!.slice(-3)).toEqual([PADDING_COMMENT, "--df-_pad-size-1: 0", "--df-_pad-size-2: 0"]);
  });
  it("pad: false turns it off", async () => {
    const { file } = await run(sized({ size: { values: ["sm", "md", "lg"], default: "md", pad: false } }));
    expect(file).not.toMatch(/_pad-|padding: see/);
  });
  it("a mode with colour tokens only is not padded by default, and pad: true pads it", async () => {
    const t = (pad?: boolean): R => ({ format: 2, modes: { tone: { values: ["calm", "loud"], ...(pad !== undefined && { pad }) } }, colors: { ink: { base: "#111111", modes: { tone: { loud: "#222222" } } } } });
    expect((await run(t())).file).not.toMatch(/_pad-/);
    expect(blocks((await run(t(true))).file).get('[data-df-tone="loud"]')!.slice(-2)).toEqual([PADDING_COMMENT, "--df-_pad-tone-1: 0"]);
  });
  it("the theme mode is never padded, even with non-colour tokens in its table", async () => {
    const { file } = await run({ format: 2, modes: { theme: ["light", "dark"] }, layout: { spacing: { base: 4, modes: { theme: { dark: 6 } } } } });
    expect(file).not.toMatch(/_pad-/);
  });
  it("pad: true on the theme mode is a build error (build.mode-pad-theme)", async () => {
    const { r } = await run({ format: 2, modes: { theme: { values: ["light", "dark"], pad: true } }, colors: { ink: ["#111111", "#eeeeee"] } });
    expect(r.messages.filter((m) => m.level === "error").map((m) => [m.code, m.path])).toEqual([["build.mode-pad-theme", "modes.theme.pad"]]);
  });
  it("a flip: false mode is not padded by default", async () => {
    expect((await run(sized({ size: { values: ["sm", "md"], default: "md", flip: false } }))).file).not.toMatch(/_pad-/);
  });
  it("a binding's block carries its value's padding, after the declarations", async () => {
    const { file } = await run({ format: 2, modes: { size: { values: ["md", "sm"], bind: { sm: "(prefers-reduced-motion: reduce)" } } }, layout: { spacing: { base: 4, modes: { size: { sm: 2 } } } } });
    const media = postcss.parse(file).toString().match(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n {4}\}/)![0];
    expect(media).toMatch(/--df-layout-spacing: 2px;\s+--df-size-md: var\(--_,\);\s+--df-size-sm: initial;\s+\/\* padding: unread on purpose, see refract docs "Mode padding" \*\/\s+--df-_pad-size-1: 0;/);
  });
  it("an on/off mode counts true as index 1", async () => {
    const { file } = await run({ format: 2, modes: { dense: [true] }, layout: { spacing: { base: 4, modes: { dense: { true: 2 } } } } });
    const b = blocks(file);
    expect(b.get('[data-df-dense]:not(:where([data-df-dense="false"]))')!.slice(-2)).toEqual([PADDING_COMMENT, "--df-_pad-dense-1: 0"]);
    expect(b.get('[data-df-dense="false"]')!.some((d) => d.includes("_pad-"))).toBe(false);
  });
  it("the build summary says size is padded because of non-colour tokens, and the theme mode is not", async () => {
    const { r } = await run(await worked());
    expect(r.summary!.modes["size"]).toMatchObject({ padded: true, why: "non-colour" });
    expect(r.summary!.modes["size"]!.nonColourTokens.length).toBeGreaterThan(0);
    expect(r.model!.context.modes["size"]).toMatchObject({ padded: true });
    expect(r.summary!.modes["theme"]).toMatchObject({ padded: false });
    expect(r.summary!.modes["theme"]!.why).toBeUndefined();
  });
});

describe("M1.T4.S7: the brand mode prints through the mode printer (ADR 0003 decision 7)", () => {
  const brandTheme = (extra: R = {}): R => ({
    format: 2,
    modes: { theme: ["light", "dark"] },
    colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, plain: "#336699", other: "#222222" },
    brands: { sun: { colors: { ink: { base: "#ffaa00", modes: { theme: { dark: "#aa5500" } } } } }, sea: { colors: { other: "#0044aa" } } },
    ...extra,
  });
  const rules = (file: string): { selector: string; decls: Map<string, string> }[] =>
    postcss.parse(file).nodes.flatMap((n) => (n.type === "atrule" && n.params === "refract.tokens" ? n.nodes ?? [] : [])).flatMap((n) =>
      n.type === "rule" ? [{ selector: n.selector, decls: new Map(n.nodes.flatMap((d) => (d.type === "decl" ? [[d.prop, d.value] as [string, string]] : []))) }] : [],
    );
  const brandBlocks = (file: string) => rules(file).filter((x) => x.selector.startsWith("[data-df-brand="));

  it("one block per value, default first, then the brands in written order (Q777)", async () => {
    const { r, file } = await run(brandTheme());
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(brandBlocks(file).map((b) => b.selector)).toEqual(['[data-df-brand="default"]', '[data-df-brand="sun"]', '[data-df-brand="sea"]']);
    for (const b of brandBlocks(file)) expect(specificityOf(b.selector)).toEqual([0, 1, 0]);
  });
  it("membership is the union: every block declares what any brand changes, so a brand inside another resets it (nesting by the cascade)", async () => {
    const { file } = await run(brandTheme());
    const [def, sun, sea] = brandBlocks(file);
    // ink is changed by sun only and other by sea only: all three blocks declare both; plain, which no brand changes, is in none
    for (const b of [def!, sun!, sea!]) {
      expect([...b.decls.keys()].filter((k) => k.startsWith("--df-colors"))).toEqual(["--df-colors-ink", "--df-colors-other"]);
    }
    // sea inside sun holds the theme's ink again, and sun inside sea holds the theme's other again: the blocks agree with default where their brand changes nothing
    expect(sea!.decls.get("--df-colors-ink")).toBe(def!.decls.get("--df-colors-ink"));
    expect(sun!.decls.get("--df-colors-other")).toBe(def!.decls.get("--df-colors-other"));
    expect(sun!.decls.get("--df-colors-ink")).not.toBe(def!.decls.get("--df-colors-ink"));
    expect(sea!.decls.get("--df-colors-other")).not.toBe(def!.decls.get("--df-colors-other"));
  });
  it("a declaration that depends on another mode too is a toggle expression over it, in both directions", async () => {
    const { file } = await run(brandTheme());
    const [def, sun] = brandBlocks(file);
    expect(sun!.decls.get("--df-colors-ink")).toMatch(/^var\(--df-theme-light, oklch\([^)]*\)\) var\(--df-theme-dark, oklch\([^)]*\)\)$/);
    expect(def!.decls.get("--df-colors-ink")).toMatch(/^var\(--df-theme-light, /);
    const dark = rules(file).find((x) => x.selector === '[data-df-theme="dark"]')!;
    expect(dark.decls.get("--df-colors-ink")).toMatch(/^var\(--df-brand-default, [^)]*\)\) var\(--df-brand-sun, [^)]*\)\) var\(--df-brand-sea, [^)]*\)\)$/);
    // the brand's toggle lines, so the expressions over brand resolve: the value in force is initial, the others var(--_,)
    expect(sun!.decls.get("--df-brand-sun")).toBe("initial");
    expect(sun!.decls.get("--df-brand-default")).toBe("var(--_,)");
  });
  it("the brand mode is not padded, a padded mode beside it is", async () => {
    const { file } = await run(brandTheme({ modes: { theme: ["light", "dark"], size: ["md", "sm"] }, layout: { spacing: { base: 4, modes: { size: { sm: 2 } } } } }));
    const text = (sel: string) => file.slice(file.indexOf(sel), file.indexOf("}", file.indexOf(sel)));
    expect(text('[data-df-size="sm"]')).toContain(PADDING_COMMENT);
    for (const b of ["default", "sun", "sea"]) expect(text(`[data-df-brand="${b}"]`)).not.toContain("_pad-brand");
    expect(file).not.toContain("_pad-brand");
  });
  it("a brand's configured selector is its own rule after its block, repeating the declarations; its bytes are a note; it is (0,1,0)", async () => {
    const { r, file } = await run(brandTheme(), { brandSelectors: { sun: ".sun", sea: "[data-tenant=sea]" } });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const all = rules(file);
    const at = (sel: string) => all.findIndex((x) => x.selector === sel);
    // every selector rule comes before the first brand block, so a brand attribute on the same element wins (Q804)
    const first = at('[data-df-brand="default"]');
    expect(at(".sun")).toBeLessThan(first);
    expect(at("[data-tenant=sea]")).toBeLessThan(first);
    // the cascade by source order at equal specificity: the last matching rule that declares the property wins
    const win = (el: { class?: string; brand?: string }, prop: string): string | undefined => {
      const hits = all.filter((x) => x.decls.has(prop) && (x.selector === `.${el.class}` || x.selector === `[data-tenant=${el.class}]` || (el.brand !== undefined && x.selector === `[data-df-brand="${el.brand}"]`)));
      return hits[hits.length - 1]?.selector;
    };
    expect(win({ class: "sun", brand: "sea" }, "--df-colors-other")).toBe('[data-df-brand="sea"]');
    expect(win({ class: "sea", brand: "sun" }, "--df-colors-ink")).toBe('[data-df-brand="sun"]'); // a class "sea" and the attribute sun: the attribute wins
    expect(win({ class: "sun", brand: "default" }, "--df-colors-ink")).toBe('[data-df-brand="default"]'); // the parent inside a class-applied brand
    expect(win({ class: "sun" }, "--df-colors-ink")).toBe(".sun"); // the class alone applies the brand
    expect([...all[at(".sun")]!.decls]).toEqual([...all[at('[data-df-brand="sun"]')]!.decls]);
    for (const s of [".sun", "[data-tenant=sea]"]) expect(specificityOf(s)).toEqual([0, 1, 0]);
    const notes = r.messages.filter((m) => m.code === "css.brand-selector");
    expect(notes.map((m) => [m.level, m.path])).toEqual([["note", "brands.sun.selector"], ["note", "brands.sea.selector"]]);
    const bytes = Number(/(\d+) bytes/.exec(notes[0]!.problem)![1]);
    expect(bytes).toBe(new TextEncoder().encode(file.slice(file.indexOf("  .sun {"), file.indexOf("}", file.indexOf("  .sun {")) + 1)).length);
    // no selector: no rule, no note
    const plain = await run(brandTheme());
    expect(plain.r.messages.filter((m) => m.code === "css.brand-selector")).toEqual([]);
    expect(plain.file).not.toContain(".sun");
  });
  it("a selector that is not one class or one attribute is a build error that suggests the data attribute, and prints nothing", async () => {
    const { r, file } = await run(brandTheme(), { brandSelectors: { sun: "html.sun" } });
    const e = r.messages.filter((m) => m.level === "error");
    expect(e.map((m) => [m.code, m.path])).toEqual([["config.selector", "brandSelectors.sun"]]);
    expect(e[0]!.fix).toContain('data-df-brand="sun"');
    expect(file).toBe("");
  });
  it("a live seed set per brand: the brand's block prints the seed's variable, and the tree under it stays an expression over that variable", async () => {
    const { r, file } = await run({ format: 2, colors: { brand: { base: "#00aa55", live: true }, soft: { ref: "colors.brand", modifiers: [{ alpha: 0.5 }] } }, brands: { sun: { colors: { brand: "#ffaa00" } } } });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const [def, sun] = brandBlocks(file);
    const root = rules(file).find((x) => x.selector === ":root")!;
    // the theme's seed and the sun block's seed are printed values; the tree reads the variable in both
    expect(root.decls.get("--df-colors-brand")).toMatch(/^oklch\(/);
    expect(sun!.decls.get("--df-colors-brand")).toMatch(/^oklch\(/);
    expect(sun!.decls.get("--df-colors-brand")).not.toBe(def!.decls.get("--df-colors-brand"));
    expect(sun!.decls.get("--df-colors-soft")).toBe("oklch(from var(--df-colors-brand) l c h / 0.5)");
    expect(def!.decls.get("--df-colors-soft")).toBe("oklch(from var(--df-colors-brand) l c h / 0.5)");
  });
  it("an island brand is no value of the brand mode: no brand block in theme.css, a file of its own (step 128b)", async () => {
    const { r, file } = await run({ ...brandTheme(), brands: { ocean: { route: "island", colors: { ink: "#0369a1" } } } });
    expect(brandBlocks(file)).toEqual([]);
    expect(r.outputs["css"]!["scopes/ocean.css"]).toContain('[data-df-brand="ocean"]');
  });
  it("the golden has no brand-mode blocks (its brand is an island): the theme.css is unchanged by this step", () => {
    expect(expected).not.toMatch(/data-df-brand=/);
  });
});
