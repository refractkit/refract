// Step 252 (M1.T9.S25, Q1376, Q1377): a mode's blocks hold only the declarations a change of that mode can reach, and a toggle whose legs are the same text prints that text once.
import postcss from "postcss";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { contrast, ref } from "@theme-registry/refract";
import type { Core, ModeInfo } from "@theme-registry/refract/adapter";
import { css } from "../src/index.ts";
import { toggleExpression, tokenBlock } from "../src/tokens.ts";
import { defineAdapter } from "@theme-registry/refract/adapter";
import type { ThemeModel } from "@theme-registry/refract/adapter";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function sheet(theme: R): Promise<string> {
  const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return (r.outputs["css"]?.["theme.css"] ?? "") as string;
}
const rulesOf = (css: string): Map<string, string[]> => {
  const out = new Map<string, string[]>();
  postcss.parse(css).walkRules((r) => {
    if (r.parent?.type === "atrule" && (r.parent as postcss.AtRule).name === "keyframes") return;
    out.set(r.selector, [...(out.get(r.selector) ?? []), ...r.nodes.filter((n): n is postcss.Declaration => n.type === "decl").map((d) => d.prop)]);
  });
  return out;
};

describe("mode-sensitive declarations (acceptance 1)", () => {
  it("palette blocks hold a, b, e and not c, d; the root holds all", async () => {
    const css = await sheet({
      format: 2,
      modes: { palette: ["standard", "pastel"], theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } } },
      colors: {
        a: { base: "#111111", modes: { palette: { pastel: "#eeeeee" } } },
        b: ref("colors.a"),
        c: { base: "#222222", modes: { palette: { pastel: "#222222" } } },
        d: ref("colors.c"),
        e: { base: ref("colors.a"), modes: { theme: { dark: "#ffffff" } } },
      },
    });
    const rules = rulesOf(css);
    const vars = (p: string[]): string[] => p.filter((x) => /^--df-color-[a-e]$/.test(x));
    expect(vars(rules.get(":root")!)).toEqual(["--df-color-a", "--df-color-b", "--df-color-c", "--df-color-d", "--df-color-e"]);
    for (const v of ["standard", "pastel"]) expect(vars(rules.get(`[data-df-palette="${v}"]`)!), v).toEqual(["--df-color-a", "--df-color-b", "--df-color-e"]);
  });
});

describe("one-branch toggles (acceptance 2)", () => {
  const info = (values: string[]): ModeInfo => ({ kind: "values", values, default: values[0]!, order: 0 }) as unknown as ModeInfo;
  const core = { toggleName: (m: string, v: string) => `--df-${m}-${v}` } as unknown as Core;
  const modes = [{ name: "theme", info: info(["light", "dark"]) }, { name: "tone", info: info(["plain", "loud"]) }];
  it("identical legs print one value and read no mode; differing legs are unchanged; nested toggles collapse inner-first", () => {
    const reads = new Set<string>();
    expect(toggleExpression(core, "df", modes.slice(0, 1), {}, () => "X", reads)).toBe("X");
    expect([...reads]).toEqual([]);
    const r2 = new Set<string>();
    expect(toggleExpression(core, "df", modes.slice(0, 1), {}, (c) => (c["theme"] === "dark" ? "B" : "A"), r2)).toBe("var(--df-theme-light, A) var(--df-theme-dark, B)");
    expect([...r2]).toEqual(["theme"]);
    // inner tone legs are the same under each theme value, the theme legs differ: theme stays, tone goes
    const r3 = new Set<string>();
    expect(toggleExpression(core, "df", modes, {}, (c) => (c["theme"] === "dark" ? "B" : "A"), r3)).toBe("var(--df-theme-light, A) var(--df-theme-dark, B)");
    expect([...r3]).toEqual(["theme"]);
    // the inner legs differ, the outer legs are then equal texts: the outer toggle goes, the inner stays
    const r4 = new Set<string>();
    expect(toggleExpression(core, "df", modes, {}, (c) => (c["tone"] === "loud" ? "B" : "A"), r4)).toBe("var(--df-tone-plain, A) var(--df-tone-loud, B)");
    expect([...r4]).toEqual(["tone"]);
  });
});

// ---- every writer of a mode's blocks, the decls list, closures, brands, islands and retheme ----
const names = (css: string, selector: string): string[] => {
  const out: string[] = [];
  postcss.parse(css).walkRules((r) => {
    if (r.selector === selector) out.push(...r.nodes.filter((n): n is postcss.Declaration => n.type === "decl" && /^--df-color-[a-z0-9-]+$/.test(n.prop)).map((d) => d.prop.slice(11)));
  });
  return out;
};
async function full(theme: R, config: R = {}): Promise<{ files: Record<string, string>; model: ThemeModel; core: Core }> {
  let kept: { model: ThemeModel; core: Core } | undefined;
  const spy = defineAdapter({ ...css, print: (m, c, ctx) => ((kept = kept ?? { model: m, core: c }), css.print(m, c, ctx)) });
  const r = await build(theme as never, { prefix: "df", adapters: ["css"], ...config } as never, { adapters: { css: spy } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return { files: r.outputs["css"] as Record<string, string>, ...kept! };
}
const two = (v: string): R => ({ base: v, modes: { palette: { pastel: v } } });

describe("every writer of a mode's blocks holds the pruned list (S1)", () => {
  const theme: R = {
    format: 2,
    modes: { palette: ["standard", "pastel"], theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } }, dense: { values: [true], bind: { true: "(prefers-contrast: more)" } } },
    colors: {
      a: { base: "#111111", modes: { palette: { pastel: "#eeeeee" } } },
      b: ref("colors.a"),
      b2: ref("colors.b"), // a second hop
      c: two("#222222"),
      d: ref("colors.c"),
      e: { base: ref("colors.a"), modes: { theme: { dark: "#ffffff" } } },
      g: { base: "#555555", modes: { dense: { true: "#000000" } } },
      h: ref("colors.g"),
      t: { base: "#888888", modes: { theme: { dark: "#888888" } } }, // one value under theme
      ta: ref("colors.t"),
      x: { base: "#777777", modes: { dense: { true: "#777777" } } }, // one value under dense
      xa: ref("colors.x"),
    },
    components: { box: { parts: { root: { css: { color: ref("colors.a") }, sets: { palette: "pastel" } } } } },
  };
  it("value blocks, the on block, the binding blocks and the sets rule list what the mode can change; the root lists all", async () => {
    const { files } = await full(theme);
    const sheet = files["theme.css"]!;
    expect(names(sheet, ":root")).toEqual(["a", "b", "b2", "c", "d", "e", "g", "h", "t", "ta", "x", "xa"]);
    // fails on a tree that prints every `vary` token in every block: it would list c, d under palette
    for (const v of ["standard", "pastel"]) expect(names(sheet, `[data-df-palette="${v}"]`), v).toEqual(["a", "b", "b2", "e"]);
    const sets = [...postcss.parse(sheet).nodes.flatMap((n) => (n.type === "atrule" ? (n.nodes ?? []) : []))].filter((n): n is postcss.Rule => n.type === "rule" && /\.df-box/.test(n.selector) && n.nodes.some((d) => d.type === "decl" && d.prop.startsWith("--df-palette-")));
    expect(sets.length).toBeGreaterThan(0);
    for (const r of sets) expect(r.nodes.filter((d): d is postcss.Declaration => d.type === "decl" && /^--df-color-/.test(d.prop)).map((d) => d.prop.slice(11))).toEqual(["a", "b", "b2", "e"]);
    // the theme blocks and the OS binding hold e only: t and ta have one value under theme
    expect(names(sheet, '[data-df-theme="dark"]')).toEqual(["e"]);
    expect(names(sheet, '[data-df-theme="light"]')).toEqual(["e"]);
    expect(names(sheet, ":root:not(:where([data-df-theme]))")).toEqual(["e"]);
    // the on block and its binding hold g and h: x and xa have one value under dense
    expect(names(sheet, "[data-df-dense]:not(:where([data-df-dense=\"false\"]))")).toEqual(["g", "h"]);
    expect(names(sheet, ":root:not(:where([data-df-dense]))")).toEqual(["g", "h"]);
    expect(names(sheet, '[data-df-dense="false"]')).toEqual(["g", "h"]);
  });
  it("the decls list (manifest, readable, conformance) holds what is printed: no palette declaration for c and d, none for t under theme", async () => {
    const { model, core } = await full(theme);
    const block = tokenBlock(model, core, "df", 16);
    const modeOf = (p: string): (string | undefined)[] => (block.decls.get(p) ?? []).map((d) => d.mode);
    expect(modeOf("colors.c")).not.toContain("palette");
    expect(modeOf("colors.d")).not.toContain("palette");
    expect(modeOf("colors.t")).not.toContain("theme");
    expect(modeOf("colors.a").filter((m) => m === "palette")).toHaveLength(2);
    expect(modeOf("colors.b2").filter((m) => m === "palette")).toHaveLength(2);
    expect(block.decls.get("colors.c")![0]!.mode).toBeUndefined(); // its root declaration stays
    expect([...block.pruned.get("palette")!].sort()).toEqual(["colors.c", "colors.d", "colors.t", "colors.ta", "colors.x", "colors.xa"].filter((p) => block.pruned.get("palette")!.has(p)).sort());
    expect(block.pruned.get("palette")!.has("colors.c")).toBe(true);
  });
});

describe("a brand-mode brand: its blocks stay complete, a token it changes stays in every mode's block (B1, B2 of round 2)", () => {
  const base: R = {
    format: 2,
    modes: { palette: ["standard", "pastel"] },
    colors: { white: "#ffffff", black: "#000000", plain: "#123456", on: contrast("colors.plain", [ref("colors.white"), ref("colors.black")]), label: ref("colors.on"), c: two("#abcdef"), accent: ref("colors.c"), link: ref("colors.accent"), red: "#cc0000" },
  };
  const brands = { acme: { colors: { plain: "#221133", accent: ref("colors.red") } } };
  it("the brand block holds the tokens a brand can change, with the ones that coincide across brands; a token the brand changes stays in the palette blocks", async () => {
    const { files } = await full(base, { themes: [{ name: "main", theme: base }, { name: "acme", theme: { format: 2, extends: base, colors: brands.acme.colors }, route: "mode", selector: ".acme" }] });
    const sheet = files["theme.css"]!;
    for (const sel of ['[data-df-brand="acme"]', '[data-df-brand="default"]', ".acme"]) expect(names(sheet, sel), sel).toEqual(expect.arrayContaining(["plain", "on", "label"]));
    // fails when brand blocks are pruned: on and label coincide across brands (white on both) and would leave them
    expect(names(sheet, '[data-df-brand="acme"]')).toEqual(expect.arrayContaining(["on", "label"]));
    // accent and link vary by brand and by palette (through c): in every palette block, with their brand toggles
    for (const v of ["standard", "pastel"]) expect(names(sheet, `[data-df-palette="${v}"]`), v).toEqual(expect.arrayContaining(["accent", "link"]));
    expect(sheet).toContain(".acme {");
  });
});

describe("islands: theme.css does not change, the island's file says the rest (S2, goal 6)", () => {
  const parent = (): R => ({
    format: 2,
    modes: { palette: ["standard", "pastel"] },
    colors: { white: "#ffffff", black: "#000000", edge: ["#336699", "#2a5580"], on: contrast("colors.edge", [ref("colors.white"), ref("colors.black")]), label: ref("colors.on"), tint: two("#101010"), tintAlias: ref("colors.tint"), other: two("#444444") },
  });
  const child = (): R => ({ extends: parent(), colors: { edge: ["#003366", "#ffee88"], tint: { modes: { palette: { pastel: "#fefefe" } } } } });
  it("theme.css is byte-equal with and without the island although the theme prunes tokens the island changes", async () => {
    const alone = await full(parent(), { themes: [{ name: "main", theme: parent() }] });
    const withIsland = await full(parent(), { themes: [{ name: "main", theme: parent() }, { name: "blue", theme: child(), route: "island" }] });
    expect(withIsland.files["theme.css"]).toBe(alone.files["theme.css"]);
    // something is pruned (fails if nothing is: the equality would be empty)
    expect(names(alone.files["theme.css"]!, '[data-df-palette="pastel"]')).toEqual([]);
    expect(Object.keys(withIsland.files)).toContain("scopes/blue.css");
  });
  it("the island's file re-declares, in a block of every value of the mode, the changed tokens the theme left out (tint, its alias)", async () => {
    const { files } = await full(parent(), { themes: [{ name: "main", theme: parent() }, { name: "blue", theme: child(), route: "island" }] });
    const sheet = files["scopes/blue.css"]!;
    for (const v of ["standard", "pastel"]) expect(names(sheet, `[data-df-brand="blue"] :where([data-df-palette="${v}"])`), v).toEqual(["tint", "tint-alias"]);
    // `other` is no island change: it is in no block of the island
    expect(sheet).not.toContain("--df-color-other");
  });
});

describe("retheme over a pruned sheet (B2)", () => {
  const load = async (derivations: string): Promise<{ retheme: (s: R, o?: R) => { css: string }; data: R }> => {
    const dir = mkdtempSync(join(tmpdir(), "rv252-"));
    writeFileSync(join(dir, "package.json"), '{"type":"module"}');
    writeFileSync(join(dir, "derivations.js"), derivations);
    return (await import(pathToFileURL(join(dir, "derivations.js")).href)) as never;
  };
  const theme: R = {
    format: 2,
    colors: { white: "#ffffff", black: "#000000", edge: ["#336699", "#2a5580"], on: contrast("colors.edge", [ref("colors.white"), ref("colors.black")]), label: ref("colors.on"), accent: ["#2563eb", "#2563eb"], link: ref("colors.accent") },
  };
  it("a pair is accepted for a seed whose two sides are equal at build time; its types keep the pair", async () => {
    const { files } = await full(theme);
    const m = await load(files["derivations.js"]!);
    expect(() => m.retheme({ colors: { accent: ["#1d4ed8", "#93c5fd"] } })).not.toThrow();
    expect(files["derivations.d.ts"]).toMatch(/"accent"\?: string \| \[string, string\]/);
  });
  it("a seed that varies by a brand only takes one value: the type says so and the runtime agrees", async () => {
    const t: R = { format: 2, colors: { accent: "#2563eb" }, brands: { acme: { colors: { accent: "#cc0000" } } } };
    const { files } = await full(t);
    const m = await load(files["derivations.js"]!);
    expect(files["derivations.d.ts"]).toMatch(/"accent"\?: string;/);
    expect(() => m.retheme({ colors: { accent: ["#111111", "#eeeeee"] } })).toThrow(/not a pair/);
  });
  it("an alias the theme blocks left out is written into the mode copies (the build's block no longer re-declares it)", async () => {
    const { files } = await full(theme);
    expect(names(files["theme.css"]!, '[data-df-theme="dark"]')).not.toContain("label");
    const m = await load(files["derivations.js"]!);
    const out = m.retheme({ colors: { edge: ["#003366", "#ffee88"] } }).css;
    for (const v of ["light", "dark"]) expect(out).toMatch(new RegExp(`:where\\(\\[data-df-theme="${v}"\\]\\) \\{[^}]*--df-color-label: var\\(--df-color-on\\);`));
  });
  it("a token that varies by a brand and coincides under a mode keeps its brand text in the mode's blocks, so retheme writes no copy over it", async () => {
    const t: R = { format: 2, modes: { palette: ["standard", "pastel"] }, colors: { red: "#cc0000", c: two("#abcdef"), accent: ref("colors.c"), link: ref("colors.accent") }, brands: { acme: { colors: { accent: ref("colors.red") } } } };
    const { files } = await full(t);
    expect(names(files["theme.css"]!, '[data-df-palette="pastel"]')).toEqual(expect.arrayContaining(["accent", "link"]));
    const m = await load(files["derivations.js"]!);
    expect(m.retheme({ colors: { c: "#112233" } }).css).not.toMatch(/--df-color-accent: [^;]*;\s*\n?\s*--df-color-link[^}]*:where\(\[data-df-palette/);
  });
});
