// Step 128a (M1.T4.S8 part 1): what an island prints, as data (`ThemeModel.scope`, `ThemeModel.scopes`): changed tokens by reachability on the island's own graph, depth from `extends`, the copies of mode blocks, Q456, Q457.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { NAMESPACES } from "./var-name";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import type { RefractConfig } from "../src/config";
import { createCore } from "../src/core/build/adapter-core";
import type { ScopeInfo, ThemeModel } from "../src/core/model/types";
import { canonCss, golden } from "@theme-registry/theme-fixtures";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const errors = (r: BuildResult) => r.messages.filter((m) => m.level === "error");
const core = createCore(new Set(), "tokens", NAMESPACES);

/** A probe adapter: keeps each call's model (the island calls, then the theme's). */
const probe = () => {
  const calls: { brand?: string; model: ThemeModel }[] = [];
  const adapter = defineAdapter({ name: "probe", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: (model, _core, ctx) => (calls.push({ ...(ctx.brand !== undefined && { brand: ctx.brand }), model }), []) });
  return { calls, adapter };
};
const run = async (theme: R, config: R = {}, options: R = {}) => {
  const p = probe();
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: p.adapter }], ...config } as unknown as RefractConfig, options as never);
  return { r, ...p, scope: (name: string): ScopeInfo => p.calls.find((c) => c.brand === name)!.model.scope!, theme: p.calls.find((c) => c.brand === undefined)?.model };
};

// ---- the worked example: scopes/blue.css is the expected
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
const blue = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;
/** The golden's declarations of custom properties by selector, in order (`canonCss` lines: at-rule chain | selector chain | declaration). */
const lines = canonCss(readFileSync(golden("expected", "css-only", "scopes", "blue.css"), "utf8"), { layer: "refract.scopes.d1", statement: false }).map((l) => l.split(" | ") as [string, string, string]);
const bySelector = new Map<string, string[]>();
for (const [, selector, decl] of lines) if (decl.startsWith("--")) bySelector.set(selector, [...(bySelector.get(selector) ?? []), decl.slice(0, decl.indexOf(":"))]);
const goldenRoot = bySelector.get("[data-df-brand=blue]")!;
const goldenCopies = [...bySelector].flatMap(([selector, vars]) => {
  const m = /:where\(\[data-df-([\w-]+)=([\w-]+)\]\)/.exec(selector);
  return m === null ? [] : [{ mode: m[1]!, value: m[2]!, vars }];
});

describe("the worked example's island (scopes/blue.css)", () => {
  const built = async () => run(await worked(), { themes: [{ name: "diffract", theme: await worked() }, { name: "blue", theme: await blue(), route: "island" }] }, { theme: "diffract" });
  const variable = (p: string): string => core.variableName(p, { prefix: "df" });

  it("builds with no error and the island's call holds its scope", async () => {
    const b = await built();
    expect(errors(b.r)).toEqual([]);
    expect(b.calls.map((c) => c.brand)).toEqual(["blue", undefined]);
    expect(b.theme!.scope).toBeUndefined();
    expect(b.theme!.scopes!.map((s) => s.name)).toEqual(["blue"]);
    const { model, ...entry } = b.theme!.scopes![0]!;
    expect(entry).toEqual(b.scope("blue")); // the entry the theme's call lists is the island's scope, with the island's own model beside it (Q821)
    expect(model!.scope).toBe(b.scope("blue"));
  });
  it("the changed set equals the golden's root block's tokens, in order", async () => {
    const b = await built();
    expect(b.scope("blue").changed.map(variable)).toEqual(goldenRoot);
  });
  it("the copies equal the golden's copy blocks: the mode, the value and the tokens, in order", async () => {
    const b = await built();
    expect(b.scope("blue").copies.map((c) => ({ mode: c.mode, value: c.value, vars: c.tokens.map(variable) }))).toEqual(goldenCopies);
  });
  it("depth 1, the deepest 1, no brand mode so no reset, themeSurface noted, and no depth report", async () => {
    const b = await built();
    const s = b.scope("blue");
    expect([s.depth, s.deepest, s.resets, s.themeSurface]).toEqual([1, 1, undefined, true]);
    expect(b.r.messages.filter((m) => m.code === "build.scope-depth")).toEqual([]);
    expect(b.r.summary!.scopes.map((x) => [x.name, x.depth, x.tokens.length])).toEqual([["blue", 1, goldenRoot.length]]);
  });
  it("adding the island changes nothing in the theme's own values (an island is outside the main sheet's graph, question 153)", async () => {
    const without = await run(await worked(), { themes: [{ name: "diffract", theme: await worked() }] }, { theme: "diffract" });
    const withIsland = await built();
    const digest = (m: ThemeModel) => JSON.stringify(m.tokens.map((t) => [t.path, t.vary, t.dep, t.form, t.cells]));
    expect(digest(withIsland.theme!)).toBe(digest(without.theme!));
  });
});

// ---- small themes
const base = (extra: R = {}): R => ({
  modes: { theme: { values: ["light", "dark"], scheme: { light: "light", dark: "dark" } } },
  colors: {
    ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
    soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] },
    link: { ref: "colors.ink" },
    same: "#445566",
    other: "#223344",
    pick: { ref: "colors.other", modifiers: [{ contrast: ["#ffffff", "#000000"] }] },
  },
  ...extra,
});
const child = (parent: R, own: R): R => ({ format: 2, extends: { format: 2, ...parent }, ...own });
const withIsland = (parent: R, own: R, extra: R = {}) => run({ ...parent }, { themes: [{ name: "main", theme: { format: 2, ...parent } }, { name: "isle", theme: child(parent, own), route: "island" }], ...extra }, { theme: "main" });

describe("changed tokens (Q207)", () => {
  it("a seed, an alias target, a table cell and a derivation whose result differs are changed; the rest are not", async () => {
    const x = await withIsland(base(), { colors: { ink: "#220000", other: "#001122" } });
    expect(errors(x.r)).toEqual([]);
    const s = x.scope("isle");
    expect(s.changed).toContain("colors.ink");
    expect(s.changed).toContain("colors.soft"); // derived from ink
    expect(s.changed).toContain("colors.link"); // an alias of ink reaches it through var()
    expect(s.changed).not.toContain("colors.same");
  });
  it("an `on` colour picking the same candidate is not changed", async () => {
    const x = await withIsland(base(), { colors: { other: "#001122" } }); // both are dark: the white candidate wins either way
    const s = x.scope("isle");
    expect(s.changed).toContain("colors.other");
    expect(s.changed).not.toContain("colors.pick");
    const y = await withIsland(base(), { colors: { other: "#ffffff" } }); // the pick flips to black
    expect(y.scope("isle").changed).toContain("colors.pick");
  });
  it("a token reaching a changed one through var() is re-declared with the parent's text, transitively, and one that reads by value is only changed by its value", async () => {
    const t = base({ colors: { ink: "#111111", mid: { ref: "colors.ink" }, top: { ref: "colors.mid" }, flat: "#445566" } });
    const x = await withIsland(t, { colors: { ink: "#221100" } });
    expect(x.scope("isle").changed).toEqual(["colors.ink", "colors.mid", "colors.top"]);
  });
  it("a token whose value only differs inside another mode's cell is changed", async () => {
    const x = await withIsland(base(), { colors: { ink: { modes: { theme: { dark: "#aabbcc" } } } } });
    expect(x.scope("isle").changed).toContain("colors.ink");
  });
  it("an island that changes nothing the theme prints has an empty scope", async () => {
    const x = await withIsland(base(), { colors: { same: "#445566" } });
    expect(x.scope("isle").changed).toEqual([]);
    expect(x.scope("isle").copies).toEqual([]);
  });
});

describe("the copies of mode blocks", () => {
  it("a token whose text in a mode's block differs gets a copy; one whose text is the parent's does not", async () => {
    const x = await withIsland(base(), { colors: { ink: { base: "#220000", modes: { theme: { dark: "#ddeeff" } } } } });
    const s = x.scope("isle");
    // ink is resolved in every block: its text differs. link prints var(--color-ink) in the blocks: same text, resolved on the element, so no copy
    expect(s.copies.map((c) => [c.mode, c.value, c.tokens])).toEqual([["theme", "light", ["colors.ink", "colors.soft"]], ["theme", "dark", ["colors.ink", "colors.soft"]]]);
    expect(s.changed).toContain("colors.link");
  });
  it("a copy no token needs is not listed", async () => {
    const x = await withIsland(base(), { colors: { other: "#001122" } });
    expect(x.scope("isle").copies).toEqual([]);
  });
});

describe("depth and nesting (ADR 0004 decision 7)", () => {
  const parent = base();
  const B = child(parent, { colors: { ink: "#220000" } });
  const C = { format: 2, extends: B, colors: { other: "#334455" } };
  const nested = (themes: R[]) => run({ ...parent }, { themes: [{ name: "main", theme: { format: 2, ...parent } }, ...themes] }, { theme: "main" });

  it("an island extending the theme is depth 1; one extending an island is depth 2, with its full difference from the root", async () => {
    const x = await nested([{ name: "b", theme: B, route: "island" }, { name: "c", theme: C, route: "island" }]);
    expect(errors(x.r)).toEqual([]);
    expect([x.scope("b").depth, x.scope("c").depth]).toEqual([1, 2]);
    expect(x.scope("b").deepest).toBe(2);
    expect(x.scope("c").changed).toEqual(expect.arrayContaining(["colors.ink", "colors.other"])); // C holds B's ink too: right alone and nested
    expect(x.scope("b").changed).not.toContain("colors.other");
    expect([x.scope("b").inside, x.scope("c").inside]).toEqual([undefined, ["b"]]);
  });
  it("Q812: no message per island: the build prints no build.scope-depth; the summary lists the depths", async () => {
    const x = await nested([{ name: "b", theme: B, route: "island" }, { name: "c", theme: C, route: "island" }]);
    expect(x.r.messages.filter((m) => m.code === "build.scope-depth")).toEqual([]);
    expect(x.r.summary!.scopes.map((s) => [s.name, s.depth])).toEqual([["b", 1], ["c", 2]]);
  });
  it("Q808 (F1): C extends B and reverts B's ink: C still prints ink (and the copies B prints), so it is right alone and nested", async () => {
    const revert = { format: 2, extends: B, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } } };
    const x = await nested([{ name: "b", theme: B, route: "island" }, { name: "c", theme: revert, route: "island" }]);
    expect(errors(x.r)).toEqual([]);
    const [b, c] = [x.scope("b"), x.scope("c")];
    expect(b.changed).toContain("colors.ink");
    expect(c.changed).toContain("colors.ink"); // equal to the root's own value, yet B's ink is inherited from the element B declares it on
    for (const copy of b.copies) expect(c.copies.find((k) => k.mode === copy.mode && k.value === copy.value)?.tokens).toEqual(expect.arrayContaining([...copy.tokens]));
    expect(b.copies.length).toBeGreaterThan(0);
  });
  it("Q813: a route: mode ancestor is no layer: an island extending a brand-mode child is depth 1", async () => {
    const mode = child(parent, { colors: { other: "#0a0a0a" } });
    const isle = { format: 2, extends: mode, colors: { same: "#654321" } };
    const x = await nested([{ name: "m", theme: mode, route: "mode" }, { name: "i", theme: isle, route: "island" }]);
    expect(errors(x.r)).toEqual([]);
    expect(x.scope("i").depth).toBe(1);
    expect(x.scope("i").deepest).toBe(1);
  });
  it("F4: two islands with equal data are two islands: the one extending the first is depth 2, the other depth 1, and each is not-inside the other", async () => {
    const twin = child(parent, { colors: { ink: "#220000" } }); // equal to B as data, another object
    const onB = { format: 2, extends: B, colors: { other: "#334455" } };
    const x = await nested([{ name: "b", theme: B, route: "island" }, { name: "twin", theme: twin, route: "island" }, { name: "c", theme: onB, route: "island" }]);
    expect([x.scope("b").depth, x.scope("twin").depth, x.scope("c").depth]).toEqual([1, 1, 2]);
    expect(x.scope("c").notExtended).toEqual(["twin"]);
  });
  it("Q814: an island that changes nothing is a warning naming it", async () => {
    const x = await nested([{ name: "none", theme: child(parent, {}), route: "island" }]);
    const w = x.r.messages.filter((m) => m.code === "build.scope-empty");
    expect(w.map((m) => [m.level, m.path])).toEqual([["warning", "themes[1]"]]);
    expect(x.scope("none").changed).toEqual([]);
  });
  it("F6: an island that adds a token is merge.scoped-structure (a font family excepted), like a brand-mode brand", async () => {
    const x = await nested([{ name: "add", theme: child(parent, { colors: { fresh: "#abcdef" } }), route: "island" }]);
    expect(errors(x.r).map((m) => m.code)).toContain("merge.scoped-structure");
    const ok = await nested([{ name: "fam", theme: child(parent, { typography: { fonts: { body: "Georgia, serif" } } }), route: "island" }]);
    expect(errors(ok.r).filter((m) => m.code === "merge.scoped-structure")).toEqual([]);
  });
  it("an island declared beside one it does not extend names it (the mix, a dev warning and the HTML lint)", async () => {
    const other = child(parent, { colors: { other: "#abcdef" } });
    const x = await nested([{ name: "b", theme: B, route: "island" }, { name: "c", theme: C, route: "island" }, { name: "o", theme: other, route: "island" }]);
    expect(x.scope("c").notExtended).toEqual(["o"]); // c extends b, and does not extend o
    expect(x.scope("o").notExtended).toEqual(["b", "c"]);
    expect(x.scope("b").notExtended).toEqual(["c", "o"]); // b inside c would be under c's layer, and b does not extend c: c extends b, not the other way
  });
});

describe("Q456: no container sizes in an island", () => {
  it("an island changing a container size is an error naming the size, through the build", async () => {
    const parent = base({ containers: { $sizes: { sm: 320, md: 480 }, card: {} } });
    const x = await withIsland(parent, { containers: { $sizes: { md: 500 } } });
    const e = errors(x.r);
    expect(e.length).toBeGreaterThan(0);
    expect(e.map((m) => m.code)).toContain("merge.container-size");
    expect(e[0]!.problem).toContain("container sizes");
  });
});

describe("Q457 (Q809): an island resets the brand by re-declaring what a brand-mode brand changes", () => {
  it("the island re-declares every token a brand-mode brand changes (and what reads them), at its own value; `resets` stays as data; without brand-mode brands there is none", async () => {
    const t = base({ brands: { sun: { colors: { ink: "#ffaa00" } }, isle: { route: "island", colors: { other: "#001122" } } } });
    const x = await run(t);
    expect(errors(x.r)).toEqual([]);
    expect(x.scope("isle").resets).toEqual({ mode: "brand", value: "default" });
    expect(x.scope("isle").changed).toEqual(expect.arrayContaining(["colors.other", "colors.ink", "colors.soft", "colors.link"]));
    const y = await run(base({ brands: { isle: { route: "island", colors: { other: "#001122" } } } }));
    expect(y.scope("isle").resets).toBeUndefined();
    expect(y.scope("isle").changed).not.toContain("colors.ink");
  });
});

describe("a brands entry with route island, and brands: island", () => {
  it("each brand of `brands` is an island at depth 1 with its scope", async () => {
    const x = await run(base({ brands: { a: { colors: { other: "#001122" } }, b: { colors: { same: "#112233" } } } }), { brands: "island" });
    expect(errors(x.r)).toEqual([]);
    expect(x.theme!.scopes!.map((s) => [s.name, s.depth, s.changed])).toEqual([["a", 1, ["colors.other"]], ["b", 1, ["colors.same"]]]);
  });
});
