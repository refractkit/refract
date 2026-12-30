// Step 127a (M1.T4.S7 part 1): the generated `brand` mode of the main model (ADR 0003 decision 7, "Brand mode (same page)"): the brand-mode brands as values of one mode, membership as the union, nested `extends`, the errors and the
// warning, and the build summary's brand report. Islands (`route: "island"`) keep their brand calls (step 128).
import { describe, expect, it } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import type { RefractConfig } from "../src/config";
import { brandChanges, withBrandEntries, withBrandMode } from "../src/core/build/brand-mode";
import { valueAt } from "../src/core/build/values";
import type { Context, Token } from "../src/core/model/types";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const run = (theme: R, config: RefractConfig = NONE, options: R = {}): Promise<BuildResult> => build({ format: 2, ...theme } as never, config, options as never);
const errors = (r: BuildResult) => r.messages.filter((m) => m.level === "error");
const tok = (r: BuildResult, p: string): Token => r.model!.tokens.find((t) => t.path === p)!;
const hex = (r: BuildResult, p: string, modes: Record<string, string | boolean> = {}): string => {
  const v = valueAt(r.model!, p, modes) as { value: Record<string, number> } | undefined;
  return v === undefined ? "" : JSON.stringify(Object.entries(v.value).map(([k, n]) => [k, Math.round(n * 1000) / 1000]));
};
const alpha = (from: string) => ({ ref: from, modifiers: [{ alpha: 0.5 }] });
const base = { colors: { ink: "#111111", soft: alpha("colors.ink"), other: "#222222", alias: { ref: "colors.soft" } } };
const brands = { sun: { colors: { ink: "#ffaa00" } }, sea: { colors: { other: "#0044aa" } } };

describe("1. the brand mode is generated from the brand-mode brands", () => {
  it("default first, then the brands in written order; user-flipped, unbound, not padded", async () => {
    const r = await run({ ...base, brands });
    expect(errors(r)).toEqual([]);
    const m = r.model!.context.modes["brand"]!;
    expect(m).toMatchObject({ kind: "values", values: ["default", "sun", "sea"], default: "default", pad: false, generated: true });
    expect(m.flip).toBeUndefined();
    expect((m as { bind?: unknown }).bind).toBeUndefined();
    expect(m.padded).toBeUndefined();
    expect(m.order).toBe(Math.max(...Object.values(r.model!.context.modes).map((x) => x.order)));
  });
  it("a theme with no brands has no brand mode; an island is not a value of it (it stays a brand call)", async () => {
    expect(Object.keys((await run(base)).model!.context.modes)).not.toContain("brand");
    const island = await run({ ...base, brands }, { adapters: [], brands: "island" } as unknown as RefractConfig);
    expect(Object.keys(island.model!.context.modes)).not.toContain("brand");
    const one = await run({ ...base, brands: { sun: brands.sun, sea: { ...brands.sea, route: "island" } } });
    expect(one.model!.context.modes["brand"]).toMatchObject({ values: ["default", "sun"] });
  });
  it("brand is a reserved mode name, written or implied by a table", async () => {
    const a = await run({ ...base, modes: { brand: ["x", "y"] } });
    expect(errors(a).map((m) => [m.code, m.path])).toEqual([["name.reserved", "modes.brand"]]);
    const b = await run({ colors: { ink: { base: "#111111", modes: { brand: { x: "#222222" } } } } });
    expect(errors(b).map((m) => [m.code, m.path])).toEqual([["name.reserved", "modes.brand"]]);
    expect(errors(a)[0]!.problem).toContain("generated brand mode");
  });
});

describe("2. membership is the union: what a brand changes, and what depends on it", () => {
  it("a token changed by one brand has the brand in vary and dep, with the theme's value under the other brand and under default", async () => {
    const r = await run({ ...base, brands });
    expect(errors(r)).toEqual([]);
    const ink = tok(r, "colors.ink");
    expect(ink.vary).toEqual(["brand"]);
    expect(ink.dep).toEqual(["brand"]);
    expect(ink.cells!.map((c) => c.modes)).toEqual([{ brand: "default" }, { brand: "sun" }, { brand: "sea" }]);
    const [def, sun, sea] = ["default", "sun", "sea"].map((b) => hex(r, "colors.ink", { brand: b }));
    expect(sea).toEqual(def); // sea does not change ink: it keeps the theme's value
    expect(sun).not.toEqual(def);
    // the entries are the brand's own: one per brand that changes the token, and none for the other
    expect(ink.overrides.map((o) => o.condition.mode)).toEqual([{ brand: "sun" }]);
    expect(tok(r, "colors.other").overrides.map((o) => o.condition.mode)).toEqual([{ brand: "sea" }]);
  });
  it("what depends on a changed token varies by brand too, by value (a derivation) or by reference (an alias)", async () => {
    const r = await run({ ...base, brands });
    expect(tok(r, "colors.soft").vary).toEqual(["brand"]);
    expect(tok(r, "colors.soft").dep).toEqual(["brand"]); // a derivation prints per brand: it folds
    expect(tok(r, "colors.alias").vary).toEqual(["brand"]);
    expect(tok(r, "colors.alias").dep).toEqual([]); // an alias reads var() of the soft one
    expect(hex(r, "colors.soft", { brand: "sun" })).not.toEqual(hex(r, "colors.soft", { brand: "default" }));
    expect(hex(r, "colors.soft", { brand: "sea" })).toEqual(hex(r, "colors.soft", { brand: "default" }));
  });
  it("a brand-changed derivation folds per brand value (the brand writes a different modifier)", async () => {
    const r = await run({ colors: { ink: "#111111", soft: alpha("colors.ink") }, brands: { clear: { colors: { soft: { ref: "colors.ink", modifiers: [{ alpha: 0.1 }] } } } } });
    expect(errors(r)).toEqual([]);
    const soft = tok(r, "colors.soft");
    expect(soft.dep).toEqual(["brand"]);
    expect(soft.cells!.map((c) => c.modes)).toEqual([{ brand: "default" }, { brand: "clear" }]);
    expect(hex(r, "colors.soft", { brand: "clear" })).not.toEqual(hex(r, "colors.soft", { brand: "default" }));
  });
  it("a brand with a table on another mode: the brand's own pick under each combination, both brands and the parent resolve per combination", async () => {
    const r = await run({
      modes: { theme: ["light", "dark"] },
      colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } },
      brands: { sun: { colors: { ink: { base: "#ffaa00", modes: { theme: { dark: "#aa5500" } } } } }, plain: { colors: { ink: "#336699" } } },
    });
    expect(errors(r)).toEqual([]);
    expect(tok(r, "colors.ink").vary).toEqual(["theme", "brand"]);
    const at = (brand: string, theme: string) => hex(r, "colors.ink", { brand, theme });
    expect(at("default", "light")).toEqual(hex(r, "colors.ink", {}));
    expect(at("default", "dark")).not.toEqual(at("default", "light"));
    expect(at("sun", "light")).not.toEqual(at("default", "light"));
    expect(at("sun", "dark")).not.toEqual(at("sun", "light"));
    expect(at("sun", "dark")).not.toEqual(at("default", "dark"));
    // `plain` writes one bare colour: it merges cell by cell, so the theme's dark cell stays (Q378) and only the light value is the brand's
    expect(at("plain", "dark")).toEqual(at("default", "dark"));
    expect(at("plain", "light")).not.toEqual(at("default", "light"));
  });
  it("a token no brand changes is not a member: no entry, no brand in vary", async () => {
    const r = await run({ ...base, colors: { ...base.colors, fixed: "#abcdef" }, brands });
    expect(tok(r, "colors.fixed").vary).toEqual([]);
    expect(tok(r, "colors.fixed").overrides).toEqual([]);
  });
});

describe("3. nesting: each brand is one value holding its full difference from the root theme", () => {
  it("an unscoped chain C extends B extends A: the brands are inherited and re-derived over the child's values (chained children as brand values need themes entries: M1.T4.S8)", async () => {
    const a = { format: 2, colors: { ink: "#111111", soft: alpha("colors.ink"), other: "#222222" }, brands: { warm: { colors: { ink: "#aa5500" } } } };
    const b = { format: 2, extends: a, colors: { other: "#334455" }, brands: { cool: { colors: { ink: "#0055aa" } } } };
    const c = { format: 2, extends: b, colors: { ink: "#112233" }, brands: { warm: null, loud: { colors: { ink: "#ff0000" } } } };
    const r = await build(c as never, NONE);
    expect(errors(r)).toEqual([]);
    expect(r.model!.context.modes["brand"]).toMatchObject({ values: ["default", "cool", "loud"] });
    const ink = (brand: string) => hex(r, "colors.ink", { brand });
    // default is the child's own ink; cool and loud each write theirs; none of them is another's
    expect(new Set([ink("default"), ink("cool"), ink("loud")]).size).toBe(3);
    // `other` is changed by no brand and holds the middle layer's value under all of them
    expect(tok(r, "colors.other").vary).toEqual([]);
    expect(hex(r, "colors.soft", { brand: "loud" })).not.toEqual(hex(r, "colors.soft", { brand: "default" }));
  });
  it("a full-difference chain: C holds B's change and its own, B holds its own, the theme neither (the function, without a build)", () => {
    const t = (path: string, v: string): Token => ({ path, kind: "string", value: { kind: "literal", value: { kind: "string", value: v } }, overrides: [], source: path }) as unknown as Token;
    const root = [t("a", "root"), t("b", "root"), t("c", "root")];
    const B = [t("a", "B"), t("b", "root"), t("c", "root")];
    const C = [t("a", "B"), t("b", "C"), t("c", "root")]; // C extends B: it keeps B's `a` and changes `b`
    const r = brandChanges(root, [{ name: "B", tokens: B }, { name: "C", tokens: C }]);
    expect(r.changed).toEqual({ B: ["a"], C: ["a", "b"] });
    const context = withBrandMode({ modes: {}, breakpoints: [] } as unknown as Context, ["B", "C"]);
    const [main] = withBrandEntries([{ scope: "", tokens: root, context }, { scope: "brands.B", tokens: B, context }, { scope: "brands.C", tokens: C, context }]);
    const entries = (p: string) => main!.tokens.find((x) => x.path === p)!.overrides.map((o) => [o.condition.mode, (o.value as { value: { value: string } }).value.value]);
    expect(entries("a")).toEqual([[{ brand: "B" }, "B"], [{ brand: "C" }, "B"]]);
    expect(entries("b")).toEqual([[{ brand: "C" }, "C"]]);
    expect(entries("c")).toEqual([]);
    expect(r.added).toEqual([]);
  });
});

describe("4. errors and the warning", () => {
  it("a brand holding a token the theme lacks is reported with its kind (the function)", () => {
    const t = (path: string): Token => ({ path, kind: "string", value: { kind: "literal", value: { kind: "string", value: "x" } }, overrides: [] }) as unknown as Token;
    expect(brandChanges([t("a")], [{ name: "B", tokens: [t("a"), t("z")] }]).added).toEqual([{ brand: "B", path: "z", kind: "string" }]);
  });
  it("a scoped child (route mode) adding a token or a mode is merge.scoped-structure, once each; a value change is not", async () => {
    const parent = { format: 2, colors: { ink: "#111111" } };
    const mode = async (child: R) => {
      const t = { format: 2, extends: parent, ...child };
      return build(t as never, { adapters: [], prefix: "st", themes: [{ name: "main", theme: parent }, { name: "acme", theme: t, route: "mode" }] } as never, { theme: "acme" });
    };
    const found = (r: BuildResult) => r.messages.filter((m) => m.code === "merge.scoped-structure").map((m) => `${m.path}: ${m.problem.replace(/\(first.*$/, "").trim()}`);
    expect(found(await mode({ colors: { fresh: "#abcdef" } }))).toEqual(["colors.fresh: a scoped child adds the token colors.fresh"]);
    expect(found(await mode({ modes: { tone: ["calm", "loud"] }, colors: { ink: { base: "#111111", modes: { tone: { loud: "#222222" } } } } }))).toEqual(["modes.tone: a scoped child adds the mode tone"]);
    expect(found(await mode({ colors: { ink: "#222222" } }))).toEqual([]);
  });
  it("a brand writing `modes` can't change another mode's default: the error says to set that mode's attribute beside the brand", async () => {
    const r = await run({ modes: { theme: ["light", "dark"] }, ...base, brands: { night: { modes: { theme: { default: "dark" } }, colors: { ink: "#eeeeee" } } } });
    const e = errors(r).find((m) => m.path === "brands.night.modes")!;
    expect(e).toBeDefined();
    expect(e.problem).toContain("can't change a mode's default");
    expect(e.fix).toContain("set that mode's attribute beside the brand attribute");
  });
  it("the warning above 4 brands: five warn (build.brand-count), four don't; islands are not counted", async () => {
    const many = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`b${i}`, { colors: { ink: `#${String(i + 1).repeat(6)}` } }]));
    const five = await run({ ...base, brands: many(5) });
    expect(five.messages.filter((m) => m.code === "build.brand-count").map((m) => [m.level, m.path])).toEqual([["warning", "brands"]]);
    expect(five.messages.find((m) => m.code === "build.brand-count")!.fix).toContain("island");
    expect((await run({ ...base, brands: many(4) })).messages.filter((m) => m.code === "build.brand-count")).toEqual([]);
    expect((await run({ ...base, brands: many(5) }, { adapters: [], brands: "island" } as unknown as RefractConfig)).messages.filter((m) => m.code === "build.brand-count")).toEqual([]);
  });
  it("what Q462 and Q575 refuse is refused already: $new, null, mixins, structure settings and globals in a brand", async () => {
    // the cases live in grammar-brands-child.test.ts ("a brand changes token values only (Q575)", "an entry that holds more than values is refused with its rule"); one is checked here end to end
    const refuse = async (brand: R) => errors(await run({ ...base, brands: { bad: brand } })).map((m) => [m.code, m.path]);
    expect(await refuse({ colors: { ink: null } })).toEqual([["shape.wrong-form", "brands.bad.colors.ink"]]);
    expect(await refuse({ colors: { ink: { base: "#000000", $new: true } } })).toEqual([["shape.unknown-key", "brands.bad.colors.ink[\"$new\"]"]]);
    expect(await refuse({ colors: { ink: { base: "#000000", $replace: true } } })).toEqual([["shape.unknown-key", "brands.bad.colors.ink[\"$replace\"]"]]);
    expect(await refuse({ layout: { columns: {} } })).toEqual([["shape.unknown-key", "brands.bad.layout.columns"]]);
    expect(await refuse({ colors: { ink: "#000000" }, globals: {} })).toEqual([["shape.unknown-key", "brands.bad.globals"]]);
  });
  it("a configured selector is one class or one attribute; any other is the config.selector error suggesting the data attribute", async () => {
    const ok = await run({ ...base, brands }, { adapters: [], prefix: "df" } as unknown as RefractConfig, { brandSelectors: { sun: ".sun", sea: "[data-tenant=sea]" } });
    expect(errors(ok)).toEqual([]);
    expect((ok.model!.context.modes["brand"] as { selectors?: unknown }).selectors).toEqual({ sun: ".sun", sea: "[data-tenant=sea]" });
    const bad = await run({ ...base, brands }, { adapters: [], prefix: "df" } as unknown as RefractConfig, { brandSelectors: { sun: "html.sun" } });
    const e = errors(bad);
    expect(e.map((m) => [m.code, m.path])).toEqual([["config.selector", "brandSelectors.sun"]]);
    expect(e[0]!.fix).toContain('data-df-brand="sun"');
    const unknown = await run({ ...base, brands }, NONE, { brandSelectors: { nope: ".nope" } });
    expect(errors(unknown).map((m) => [m.code, m.path])).toEqual([["config.selector", "brandSelectors.nope"]]);
  });
  it("a cycle only the union holds names the brand that writes it, on the brand-mode route too", async () => {
    const r = await run({ colors: { t: { ref: "colors.u" }, u: "#111111", w: "#222222" }, brands: { a: { colors: { u: { ref: "colors.t" }, t: { ref: "colors.w" } } } } });
    const m = r.messages.filter((x) => x.code === "ref.cycle");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("colors.u reads colors.t in brands.a");
  });
});

describe("5. padding and reports", () => {
  it("the brand mode is not padded, while a brand's non-colour table still pads the other mode (Q794)", async () => {
    const r = await run({ modes: { size: ["md", "sm"] }, colors: { ink: "#111111" }, layout: { spacing: 4 }, brands: { roomy: { layout: { spacing: { modes: { size: { sm: 2 } } } } }, sun: { colors: { ink: "#ffaa00" } } } });
    expect(errors(r)).toEqual([]);
    expect(r.model!.context.modes["size"]).toMatchObject({ padded: true });
    expect(r.model!.context.modes["brand"]!.padded).toBeUndefined();
    expect(r.summary!.modes["brand"]).toMatchObject({ padded: false, nonColourTokens: [], padLines: 0 });
    expect(r.summary!.modes["size"]).toMatchObject({ padded: true, why: "non-colour", nonColourTokens: ["layout.spacing"] });
  });
  it("the summary lists per brand the tokens it changes, and says once that a brand change rebuilds the main sheet", async () => {
    const r = await run({ ...base, brands });
    expect(r.summary!.brands).toEqual([
      { name: "sun", route: "mode", tokens: ["colors.ink", "colors.soft", "colors.alias"] }, // soft is derived from ink and alias reads soft: their values under sun differ
      { name: "sea", route: "mode", tokens: ["colors.other"] },
    ]);
    expect(r.summary!.brandRebuildsMain).toBe(true);
    expect((await run(base)).summary).toMatchObject({ brands: [] });
    expect((await run(base)).summary!.brandRebuildsMain).toBeUndefined();
  });
  it("an island is a brand call, not a value: no brand report, no note, its model still reaches the adapters", async () => {
    const seen: (string | undefined)[] = [];
    const adapter = { use: defineAdapter({ name: "probe", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: (_m, _c, ctx) => (seen.push((ctx as { brand?: string }).brand), []) }) };
    const r = await build({ format: 2, ...base, brands } as never, { adapters: [adapter], brands: "island" } as never);
    expect(errors(r)).toEqual([]);
    expect(r.summary!.brands).toEqual([]);
    expect(r.summary!.brandRebuildsMain).toBeUndefined();
    expect(seen).toEqual(["sun", "sea", undefined]);
  });
  it("a live seed set per brand is no error and the brand's entry holds the seed's own value", async () => {
    const r = await run({ colors: { brand: { base: "#0a5", live: true }, soft: alpha("colors.brand") }, brands: { sun: { colors: { brand: "#fa0" } } } });
    expect(errors(r)).toEqual([]);
    const seed = tok(r, "colors.brand");
    expect(seed.live).toBe(true);
    expect(seed.overrides.map((o) => o.condition.mode)).toEqual([{ brand: "sun" }]);
    expect(seed.vary).toEqual(["brand"]);
    expect(tok(r, "colors.soft").vary).toEqual(["brand"]); // the tree is re-declared under the brand, over the seed's variable
    expect(r.summary!.live).toEqual([{ seed: "colors.brand", tokens: 2 }]);
  });
});

describe("6. review fixes (Q801-Q807)", () => {
  const twinTheme = { ...base };
  it("Q802: more than 4 brands is build.brand-count, a warning that budget.strict does not raise", async () => {
    const many = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`b${i}`, { colors: { ink: `#${String(i + 1).repeat(6)}` } }]));
    const r = await run({ ...base, brands: many, messages: undefined }, { adapters: [], budget: { strict: true } } as unknown as RefractConfig);
    expect(r.messages.filter((m) => m.code === "build.brand-count").map((m) => m.level)).toEqual(["warning"]);
    expect(errors(r)).toEqual([]);
    expect(r.model).toBeDefined();
  });
  it("Q803 (step 128c): a themes entry with route mode is built, not a build.not-yet: a value of the brand mode, by the same path as a brands entry", async () => {
    const parent = { format: 2, ...base };
    const child = { format: 2, extends: parent, colors: { ink: "#222222" } };
    const r = await build(parent as never, { adapters: [], prefix: "st", themes: [{ name: "main", theme: parent }, { name: "acme", theme: child, route: "mode" }] } as never, { theme: "main" });
    expect(r.messages.filter((m) => m.code === "build.not-yet")).toEqual([]);
    expect(errors(r)).toEqual([]);
    expect(r.model!.context.modes["brand"]).toMatchObject({ values: ["default", "acme"] });
    expect(r.summary!.brands.map((b) => [b.name, b.route, b.tokens.includes("colors.ink")])).toEqual([["acme", "mode", true]]);
    expect(hex(r, "colors.ink", { brand: "acme" })).not.toBe(hex(r, "colors.ink", { brand: "default" }));
  });
  it("Q802: config.selector's path is the config entry that writes it (the config route, and the internal option over it)", async () => {
    const parent = { format: 2, ...base };
    const child = { format: 2, extends: parent, colors: { ink: "#222222" } };
    const themes = (selector: string) => [{ name: "main", theme: parent }, { name: "sun", theme: child, route: "mode", selector }];
    // a bad selector written in the config is the config check's own error (shape.pattern at the entry); the build checks what reaches it past the config, with the entry's path
    const viaOption = await build(parent as never, { adapters: [], prefix: "df", themes: themes(".sun") } as never, { theme: "main", brandSelectors: { sun: "html.sun" } } as never);
    expect(errors(viaOption).map((m) => [m.code, m.path])).toEqual([["config.selector", "themes[1].selector"]]);
    const good = await build(parent as never, { adapters: [], prefix: "df", themes: themes(".sun") } as never, { theme: "main" });
    expect(errors(good)).toEqual([]);
    expect(good.model!.context.modes["brand"]).toMatchObject({ selectors: { sun: ".sun" } });
  });
  it("Q805: a token whose value differs under the brand only in another mode's non-default cell is listed", async () => {
    const r = await run({ modes: { theme: ["light", "dark"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, soft: alpha("colors.ink") }, brands: { dusk: { colors: { ink: { modes: { theme: { dark: "#aa5500" } } } } } } });
    expect(errors(r)).toEqual([]);
    expect(r.summary!.brands).toEqual([{ name: "dusk", route: "mode", tokens: ["colors.ink", "colors.soft"] }]);
  });
  it("Q806: a scoped child or a brand may add a font family; any other token, and any removal, is merge.scoped-structure", async () => {
    const parent = { format: 2, colors: { ink: "#111111", gone: "#222222" }, typography: { fontFamily: { base: "Inter, sans-serif" } } };
    const mode = async (child: R) => {
      const t = { format: 2, extends: parent, ...child };
      return build(t as never, { adapters: [], prefix: "st", themes: [{ name: "main", theme: parent }, { name: "acme", theme: t, route: "island" }] } as never, { theme: "acme" });
    };
    const found = (r: BuildResult) => r.messages.filter((m) => m.code === "merge.scoped-structure").map((m) => `${m.path}: ${m.problem}`);
    expect(found(await mode({ typography: { fontFamily: { display: "Georgia, serif" } } }))).toEqual([]);
    expect(found(await mode({ colors: { gone: null } } as R))).toEqual(["colors.gone: a scoped child removes the token colors.gone"]);
    const e = errors(await mode({ colors: { fresh: "#abcdef" } }));
    expect(e[0]!.fix).toBe("make it an unscoped child (white-label) or add it to the parent");
  });
  it("a scoped child adding or removing a part, an axis, an axis value or a mode value: merge.scoped-structure on both scoped routes", async () => {
    const comp = (parts: R, axes: R) => ({ components: { box: { parts, axes } } });
    const parent = { format: 2, colors: { ink: "#111111" }, modes: { tone: ["calm", "loud"] }, ...comp({ root: { css: { padding: 4 } } }, { size: { sm: { css: { padding: 2 } } } }) };
    for (const route of ["mode", "island"]) {
      const child = async (c: R) => {
        const t = { format: 2, extends: parent, ...c };
        return build(t as never, { adapters: [], prefix: "st", themes: [{ name: "main", theme: parent }, { name: "acme", theme: t, route }] } as never, { theme: "acme" });
      };
      const found = async (c: R) => (await child(c)).messages.filter((m) => m.code === "merge.scoped-structure").map((m) => m.problem);
      expect(await found(comp({ icon: { css: { margin: 1 } } }, {}))).toEqual(["a scoped child adds the part components.box.parts.icon"]);
      expect(await found(comp({}, { tone: { a: { css: { margin: 1 } } } }))).toEqual(["a scoped child adds the axis components.box.axes.tone", "a scoped child adds the axis value components.box.axes.tone.a"]);
      expect(await found(comp({}, { size: { lg: { css: { padding: 6 } } } }))).toEqual(["a scoped child adds the axis value components.box.axes.size.lg"]);
      expect(await found({ modes: { tone: ["calm", "loud", "wild"] } })).toEqual(["a scoped child adds the value wild to the mode tone"]);
      expect(await found({ colors: { ink: "#222222" } })).toEqual([]);
    }
  });
  it("Q801: an island beside a brand-mode brand is pinned to the brand's default: no `brand` in its vary, dep or cells, and every adapter prints", async () => {
    const seen: { brand?: string; vary: string[]; cells: unknown }[] = [];
    const adapter = defineAdapter({ name: "probe", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: (m, _c, ctx) => (seen.push({ brand: (ctx as { brand?: string }).brand, vary: [...(m.tokens.find((t) => t.path === "colors.ink")!.vary ?? [])], cells: m.tokens.find((t) => t.path === "colors.ink")!.cells }), []) });
    const r = await build({ format: 2, ...base, brands: { sun: brands.sun, isle: { route: "island", colors: { ink: "#0369a1" } } } } as never, { adapters: [{ use: adapter }] } as never);
    expect(errors(r)).toEqual([]);
    expect(seen.map((x) => x.brand)).toEqual(["isle", undefined]);
    expect(seen[0]!.vary).toEqual([]);
    expect(seen[0]!.cells).toBeUndefined();
    expect(seen[1]!.vary).toEqual(["brand"]);
    expect(r.model!.context.modes["brand"]).toMatchObject({ values: ["default", "sun"] });
  });
  it("twin of the union tests on the brand-mode route: a derivation in one layer and an alias in the other, dep asserted, either way", async () => {
    const modes = { theme: ["light", "dark"] };
    const ink = { base: "#111111", modes: { theme: { dark: "#eeeeee" } } };
    const one = await run({ modes, colors: { ink, soft: { ref: "colors.ink" } }, brands: { sun: { colors: { soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } } } });
    expect(errors(one)).toEqual([]);
    expect(tok(one, "colors.soft").reads).toEqual([{ path: "colors.ink", by: "value" }]);
    expect(tok(one, "colors.soft").dep).toEqual(["theme", "brand"]);
    const two = await run({ modes, colors: { ink, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } }, brands: { sun: { colors: { soft: { ref: "colors.ink" } } } } });
    expect(errors(two)).toEqual([]);
    expect(tok(two, "colors.soft").reads).toEqual([{ path: "colors.ink", by: "value" }]);
    expect(tok(two, "colors.soft").dep).toEqual(["theme", "brand"]);
  });
  it("twin: value.alternatives above 64 under the brand mode (a brand adds a 65-value mode table to a token another mode's block prints)", async () => {
    const names = (n: number): string[] => Array.from({ length: n }, (_, i) => `v${i}`);
    const table = Object.fromEntries(names(65).slice(1).map((v, i) => [v, `#22${String(i).padStart(2, "0")}`.padEnd(7, "0")]));
    const r = await run({
      modes: { side: names(2), big: names(65) },
      colors: { ink: "#111111", x: { base: "#111111", modes: { side: { v1: "#222222" } } }, z: "#111111", y: { ref: "colors.x", modifiers: [{ contrast: [{ ref: "colors.z" }, { ref: "colors.ink" }] }] } },
      brands: { sun: { colors: { z: { base: "#111111", modes: { big: table } } } } },
    });
    const w = r.messages.filter((m) => m.code === "value.alternatives");
    expect(w.length).toBeGreaterThan(0);
    expect(w.map((m) => m.path)).toEqual(["colors.z", "colors.y"]); // the brand route folds the table into the theme's own token too: z prints 65 legs in the block of brand
  });
  it("twin: an unknowable token is reported once, at the theme, whatever the brands; an adapter report from the one call names the token's own path", async () => {
    const tok2 = defineAdapter({ name: "tok", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "tokens" }, print: (_m, _c, ctx) => (ctx.report({ code: "tok.thing", path: "colors.ink", level: "warning", problem: "p", fix: "f" }), []) });
    const r = await build({ format: 2, ...base, layout: { spacing: { base: 4 }, sizes: { fit: "min(100%, 72rem)" } }, brands } as never, { adapters: [{ use: tok2 }] } as never);
    expect(r.messages.filter((m) => m.code === "adapter.unknowable").map((m) => m.path)).toEqual(["layout.sizes.fit"]);
    expect(r.messages.filter((m) => m.code === "tok.thing").map((m) => m.path)).toEqual(["colors.ink"]);
  });
  void twinTheme;
});
