// Step 206b (M1.T7.S2 part b): the relatives of a theme in the export: brand-mode brands as the contexts of a `brand` modifier, islands as sets of their own, a child theme exported merged with its own layer verbatim (`own`) and `from` per token,
// the scoped `themes` children in the parent's export, and `partial` as an overlay on the parent's export.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PROFILE = "com.refractkit.profile";
const run = async (theme: () => R, options: { partial?: boolean; themes?: R[]; load?: (target: { kind: string; name?: string }) => Promise<unknown> } = {}) => {
  const config = { prefix: "df", adapters: [{ use: "dtcg", profile: true, ...(options.partial !== undefined && { partial: options.partial }) }], ...(options.themes !== undefined && { themes: options.themes }) };
  const r = await build(theme(), config as never, { adapters: { dtcg }, ...(options.load !== undefined && { load: options.load }) } as never);
  const files = (r.outputs["dtcg"] ?? {}) as Record<string, string>;
  const json = (name: string): R => JSON.parse(files[`dtcg/${name}`] ?? "null") as R;
  const root = (json("theme.resolver.json")?.["sets"]?.["base"]?.["$extensions"] as R | undefined)?.[PROFILE] as R;
  return { r, files, json, root, resolver: json("theme.resolver.json"), errors: r.messages.filter((m) => m.level === "error"), names: Object.keys(files).map((f) => f.replace(/^dtcg\//, "")).sort() };
};
/** Every token of a token file as `path -> token`, a `$root` token at its group's path. */
const tokensOf = (doc: R, prefix = ""): Record<string, R> =>
  Object.fromEntries(Object.entries(doc).flatMap(([k, v]) => (k.startsWith("$") && k !== "$root" ? [] : "$value" in v ? [[`${prefix}${k === "$root" ? "" : k}`.replace(/\.$/, ""), v]] : Object.entries(tokensOf(v, `${prefix}${k}.`)))));
const profileOf = (token: R): R => (token["$extensions"] ?? {})[PROFILE] ?? {};
const hex = (token: R): string => token["$value"]["hex"];
const fromOfTokens = (doc: R): Record<string, unknown> => Object.fromEntries(Object.entries(tokensOf(doc)).map(([p, t]) => [p, profileOf(t)["from"]]));

const parent = (): R => ({
  format: 2,
  modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } },
  colors: { ink: "#111111", flat: "#336699", brand: { ladder: "#6d28d9", on: "#ffffff" }, line: { base: "#cccccc", modes: { theme: { dark: "#444444" } } }, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } },
  components: {
    button: { parts: { root: { css: { color: { ref: "colors.ink" } }, when: [{ if: { state: "hover" }, css: { color: { ref: "colors.flat" } } }, { if: { state: "focus" }, css: { color: { ref: "colors.brand.500" } } }] } } },
    card: { parts: { root: { css: { padding: 4 } } } },
  },
});

describe("1. brand-mode brands are the contexts of the `brand` modifier", () => {
  const brands = (): R => ({ ocean: { colors: { ink: "#0369a1", line: { base: "#bbbbbb", modes: { theme: { dark: "#333333" } } } } }, sun: { colors: { ink: "#ffaa00", flat: "#aa5500" } } });
  const themed = (): R => ({ ...parent(), brands: brands() });

  it("`brand` is last in the resolution order, default the base theme, one context per brand with a file of the tokens it changes; the root records each child's kind, route and selector; the brands' raw is in `owners.brands`", async () => {
    const { resolver, root, errors, json, names } = await run(themed, { themes: [{ name: "main", theme: themed() }, { name: "acme", theme: { extends: themed(), colors: { soft: "#999999" } }, route: "mode", selector: ".acme" }] });
    expect(errors).toEqual([]);
    expect(resolver["resolutionOrder"]).toEqual([{ $ref: "#/sets/base" }, { $ref: "#/modifiers/theme" }, { $ref: "#/modifiers/brand" }]);
    expect(Object.keys(resolver["modifiers"])).toEqual(["theme", "brand"]);
    expect(resolver["modifiers"]["brand"]["default"]).toBe("default");
    expect(resolver["modifiers"]["brand"]["contexts"]).toEqual({ default: [], ocean: [{ $ref: "brand.ocean.tokens.json" }], sun: [{ $ref: "brand.sun.tokens.json" }], acme: [{ $ref: "brand.acme.tokens.json" }] });
    expect(resolver["modifiers"]["brand"]["$extensions"][PROFILE]).toEqual({ mode: "brand", generated: true });
    expect(names).toEqual(["base.tokens.json", "brand.acme.tokens.json", "brand.ocean.tokens.json", "brand.sun.tokens.json", "theme.dark.tokens.json", "theme.resolver.json"]);
    expect(Object.keys(tokensOf(json("brand.ocean.tokens.json"))).sort()).toEqual(["colors.ink", "colors.line", "colors.soft"]); // soft reads ink
    expect(hex(tokensOf(json("brand.ocean.tokens.json"))["colors.ink"]!)).toBe("#0369a1");
    expect(Object.keys(tokensOf(json("brand.sun.tokens.json"))).sort()).toEqual(["colors.flat", "colors.ink", "colors.soft"]);
    expect(Object.keys(tokensOf(json("brand.acme.tokens.json")))).toEqual(["colors.soft"]);
    expect(hex(tokensOf(json("base.tokens.json"))["colors.ink"]!)).toBe("#111111"); // the base is the theme's
    // a `brands` entry is in `owners.brands`, verbatim; a `themes` entry is a child with its own layer
    expect(Object.keys(root["children"])).toEqual(["acme"]); // a raw `brands` entry has no stub: it is in `owners.brands` alone
    expect(root["children"]["acme"]).toMatchObject({ route: "mode", selector: ".acme" });
    expect(root["owners"]["brands"]).toEqual(brands());
    expect(root["brands"]).toBeUndefined();
  });

  it("a brand that changes what a mode also changes: the pair's value is in `owners.brands`, `written` has the brand cells, and the note says where", async () => {
    const { json, root, r } = await run(themed);
    const soft = profileOf(tokensOf(json("base.tokens.json"))["colors.soft"]!);
    expect(soft["origin"]).toBe("derived");
    expect(Object.keys(soft["written"])).toEqual(["default", "brand=ocean", "brand=sun"]);
    expect(tokensOf(json("theme.dark.tokens.json"))["colors.line"]).toBeDefined();
    expect(tokensOf(json("brand.ocean.tokens.json"))["colors.line"]).toBeDefined(); // the brand's base, in the later file
    expect(root["owners"]["brands"]["ocean"]["colors"]["line"]["modes"]["theme"]["dark"]).toBe("#333333"); // brand=ocean,theme=dark: only here
    const note = r.messages.filter((m) => m.code === "dtcg.combination" && m.problem.includes("theme=dark,brand=ocean"));
    expect(note).toHaveLength(1);
    expect(note[0]!.fix).toContain("owners.brands");
  });

  it("a theme with no brand has no `brand` modifier, no `children` and no `from`", async () => {
    const { resolver, root, names } = await run(parent);
    expect(Object.keys(resolver["modifiers"])).toEqual(["theme"]);
    for (const k of ["children", "own", "from", "extends", "extendsImported"]) expect(root[k], k).toBeUndefined();
    expect(names.filter((n) => n.startsWith("brand."))).toEqual([]);
  });
});

describe("2. an island is a set of its own", () => {
  const themed = (): R => ({ ...parent(), brands: { ocean: { colors: { ink: "#0369a1" } }, lake: { route: "island", colors: { ink: "#115e59" } } } });

  it("a complete set `island.<name>` in `island.<name>.tokens.json`, not a context, not in the resolution order, recorded with its route; no `raw`, `origin`, `written` or `from` on its tokens", async () => {
    const { resolver, root, errors, json, names } = await run(themed, { themes: [{ name: "main", theme: themed() }, { name: "blue", theme: { extends: themed(), colors: { flat: "#1d4ed8" } }, route: "island" }] });
    expect(errors).toEqual([]);
    expect(names).toEqual(["base.tokens.json", "brand.ocean.tokens.json", "island.blue.tokens.json", "island.lake.tokens.json", "theme.dark.tokens.json", "theme.resolver.json"]);
    expect(Object.keys(resolver["sets"])).toEqual(["base", "island.lake", "island.blue"]);
    expect(resolver["sets"]["island.lake"]).toEqual({ sources: [{ $ref: "island.lake.tokens.json" }] });
    expect(resolver["resolutionOrder"]).toEqual([{ $ref: "#/sets/base" }, { $ref: "#/modifiers/theme" }, { $ref: "#/modifiers/brand" }]);
    expect(Object.keys(resolver["modifiers"]["brand"]["contexts"])).toEqual(["default", "ocean"]); // an island is not a context
    const base = tokensOf(json("base.tokens.json"));
    const lake = tokensOf(json("island.lake.tokens.json"));
    expect(Object.keys(lake)).toEqual(Object.keys(base)); // complete
    expect(hex(lake["colors.ink"]!)).toBe("#115e59");
    expect(hex(lake["colors.flat"]!)).toBe(hex(base["colors.flat"]!));
    expect(hex(tokensOf(json("island.blue.tokens.json"))["colors.flat"]!)).toBe("#1d4ed8");
    for (const [p, t] of Object.entries(lake)) for (const k of ["raw", "origin", "written", "from"]) expect(profileOf(t)[k], `${p} ${k}`).toBeUndefined();
    expect(root["children"]).toEqual({ blue: { route: "island", extendsImported: true, own: { colors: { flat: "#1d4ed8" } } } });
    expect(root["owners"]["brands"]["lake"]["route"]).toBe("island"); // one home
  });

  it("an island named `base` or `tokens`, or with a mode brand's name, collides with no set and no file", async () => {
    const t = (): R => ({ ...parent(), brands: { base: { colors: { ink: "#0369a1" } }, tokens: { route: "island", colors: { ink: "#115e59" } } } });
    const { resolver, errors, json, names, root } = await run(t, { themes: [{ name: "main", theme: t() }, { name: "theme", theme: { extends: t(), colors: { flat: "#1d4ed8" } }, route: "island" }] });
    expect(errors).toEqual([]);
    expect(Object.keys(resolver["sets"])).toEqual(["base", "island.tokens", "island.theme"]);
    expect(resolver["sets"]["base"]["sources"]).toEqual([{ $ref: "base.tokens.json" }]);
    expect(names).toEqual(["base.tokens.json", "brand.base.tokens.json", "island.theme.tokens.json", "island.tokens.tokens.json", "theme.dark.tokens.json", "theme.resolver.json"]);
    expect(hex(tokensOf(json("base.tokens.json"))["colors.ink"]!)).toBe("#111111");
    expect(Object.keys(resolver["modifiers"]["brand"]["contexts"])).toEqual(["default", "base"]);
    expect(Object.keys(root["children"])).toEqual(["theme"]);
  });
});

describe("3. a child theme exports merged, with its own layer verbatim and `from` per token", () => {
  const child = (): R => ({
    extends: parent(),
    colors: { ink: "#222222" },
    components: { button: { parts: { root: { when: [{ if: { state: "hover" }, css: { color: { ref: "colors.brand.700" } } }] } } } },
  });

  it("the token files are the merged theme; `from: child` is on exactly the token, the `when` entry the child wrote, `parent` elsewhere; an object parent says `extendsImported`", async () => {
    const { json, root, errors, r } = await run(child);
    expect(errors).toEqual([]);
    const all = tokensOf(json("base.tokens.json"));
    expect(hex(all["colors.ink"]!)).toBe("#222222"); // merged
    expect(hex(all["colors.flat"]!)).toBe("#336699");
    expect(Object.keys(all).length).toBe(r.model!.tokens.length);
    expect(root["extends"]).toBeUndefined();
    expect(root["extendsImported"]).toBe(true);
    const from = fromOfTokens(json("base.tokens.json"));
    expect(Object.entries(from).filter(([, v]) => v === "child").map(([p]) => p)).toEqual(["colors.ink"]);
    expect(Object.values(from).every((v) => v === "child" || v === "parent")).toBe(true);
    // the child's layer, verbatim: what it wrote and nothing else, no `format` the build added; the parent comes from `extends` (an object here)
    expect(root["own"]).toEqual({ colors: { ink: "#222222" }, components: { button: { parts: { root: { when: [{ if: { state: "hover" }, css: { color: { ref: "colors.brand.700" } } }] } } } } });
    // a rebuild from the layer and its parent is the same export, byte for byte
    const again = await run(() => ({ ...root["own"], extends: parent() }));
    expect(again.files).toEqual((await run(child)).files);
    expect(root["owners"]["components"]["button"]["parts"]["root"]["when"][0]["css"]["color"]).toEqual({ ref: "colors.brand.700" }); // the merged owner, verbatim
    expect(root["from"]).toBeUndefined();
    expect(root["listEntries"]).toBeUndefined();
    expect(root["removed"]).toBeUndefined();
  });

  it("a package specifier in `extends` is recorded as written; a chain of two records the child's own layer only", async () => {
    const grand = { format: 2, colors: { ink: "#111111", flat: "#336699", sky: "#38bdf8" } };
    const leaf = (): R => ({ extends: { extends: grand, colors: { flat: "#445566" } }, colors: { sky: "#0ea5e9" } });
    const { json, errors } = await run(leaf);
    expect(errors).toEqual([]);
    expect(fromOfTokens(json("base.tokens.json"))).toEqual({ "colors.ink": "parent", "colors.flat": "parent", "colors.sky": "child" }); // the middle theme's change is the parent's too
    expect(hex(tokensOf(json("base.tokens.json"))["colors.flat"]!)).toBe("#445566");
    const named = await run(() => ({ extends: "@acme/system/raw", colors: { sky: "#0ea5e9" } }), { load: async (target) => (target.name === "@acme/system/raw" ? grand : undefined) });
    expect(named.errors).toEqual([]);
    expect(named.root["extends"]).toBe("@acme/system/raw");
    expect(named.root["extendsImported"]).toBeUndefined();
    expect(hex(tokensOf(named.json("base.tokens.json"))["colors.ink"]!)).toBe("#111111");
  });

  it("a ladder's seed written by the child makes every step the child's, and a parent's token beside the ladder stays the parent's", async () => {
    const seed = await run(() => ({ extends: parent(), colors: { brand: "#1d4ed8" } }));
    const all = tokensOf(seed.json("base.tokens.json"));
    const steps = Object.entries(all).filter(([p]) => /^colors\.brand\.\d+$/.test(p));
    expect(steps.length).toBeGreaterThan(5);
    expect(steps.every(([, t]) => profileOf(t)["from"] === "child")).toBe(true);
    expect(profileOf(all["colors.brand"]!)["from"]).toBe("child"); // the seed itself
    expect(profileOf(all["colors.brand.on"]!)["from"]).toBe("parent"); // the parent's `on`, written beside the ladder
    const beside = await run(() => ({ extends: parent(), colors: { brand: { on: "#000000" } } }));
    const b = tokensOf(beside.json("base.tokens.json"));
    expect(profileOf(b["colors.brand.on"]!)["from"]).toBe("child");
    expect(profileOf(b["colors.brand.500"]!)["from"]).toBe("parent");
    expect(profileOf(b["colors.brand"]!)["from"]).toBe("parent");
  });

  it("a child's `$description` on a token is the child's, and one on a ladder's group moves no step; a left-out child token does not make its group the child's", async () => {
    const described = await run(() => ({ extends: parent(), colors: { flat: { base: "#336699", $description: "the flat one" }, brand: { $description: "the brand" } } }));
    const all = tokensOf(described.json("base.tokens.json"));
    expect(profileOf(all["colors.flat"]!)["from"]).toBe("child");
    expect(profileOf(all["colors.brand.500"]!)["from"]).toBe("parent");
    const kids = (): R => ({ format: 2, external: { prefix: "ds" }, colors: { brand: "#6d28d9", other: "#000000", sand: { base: "#eeeeee", ext: { external: "colors.brand" } } } });
    const left = await run(() => ({ extends: kids(), colors: { sand: { ext: { external: "colors.other" } } } }));
    expect(left.errors).toEqual([]);
    const sand = tokensOf(left.json("base.tokens.json"))["colors.sand"]!;
    expect(profileOf(sand)["from"]).toBe("parent"); // `ext` is left out (external), and it is the child's; the group `sand` is not
    expect(left.root["own"]).toEqual({ colors: { sand: { ext: { external: "colors.other" } } } });
  });

  it("`own` is the child's layer verbatim: registry, settings, `null`s, `remove: true` entries, `$new` and `$replace` markers, a mode-only change, a brand cell and a `css: null`; own + extends is the authored child", async () => {
    const grand = (): R => ({ ...parent(), brands: { sun: { colors: { flat: "#aa5500" } } }, components: { ...parent().components, tag: { parts: { root: { css: { margin: 2, padding: 1 } } } }, chip: { parts: { root: { css: { padding: 1 } }, icon: { css: { margin: 1 } } } } } });
    const authored = (): R => ({
      extends: "@acme/system/raw",
      $description: "a child",
      breakpoints: { md: 768 },
      modes: { density: ["roomy", "tight"] },
      colors: { line: null, sky: { base: "#0ea5e9", $new: true }, ink: { modes: { theme: { dark: "#dddddd" } } }, brand: { $description: "the brand" } },
      brands: { sun: null, ocean: { colors: { flat: "#0369a1" } } },
      components: {
        card: null,
        chip: { $replace: true, parts: { root: { css: { padding: 3 } } } },
        tag: { parts: { root: { css: { margin: null } } } },
        button: { parts: { root: { when: [{ if: { state: "focus" }, remove: true }, { if: { state: "active" }, css: { color: { ref: "colors.ink" } } }] } } },
      },
    });
    const r = await run(authored, { load: async (target) => (target.name === "@acme/system/raw" ? grand() : undefined) });
    expect(r.errors).toEqual([]);
    const { extends: parentName, ...own } = authored();
    expect(r.root["extends"]).toBe(parentName);
    expect(r.root["own"]).toEqual(own); // every null, marker and entry is here
    const again = await run(() => ({ ...r.root["own"], extends: r.root["extends"] }), { load: async (target) => (target.name === "@acme/system/raw" ? grand() : undefined) });
    expect(again.errors).toEqual([]);
    expect(again.files).toEqual(r.files); // a rebuild from `own` + `extends` is the same export, byte for byte
    expect(r.root["own"]["format"]).toBeUndefined();
    expect(JSON.stringify(r.root["own"])).toContain('"remove":true');
    expect(r.root["own"]["components"]["chip"]["$replace"]).toBe(true);
    expect(r.root["own"]["colors"]["sky"]["$new"]).toBe(true);
    expect(tokensOf(r.json("base.tokens.json"))["colors.line"]).toBeUndefined();
    // per token: the layer reached it (`ink` through a mode cell, `brand.500` not at all)
    const from = fromOfTokens(r.json("base.tokens.json"));
    expect(from["colors.ink"]).toBe("child");
    expect(from["colors.sky"]).toBe("child");
    expect(from["colors.brand.500"]).toBe("parent");
  });

  it("the layer of a chain's child is its own, not the middle theme's", async () => {
    const mid = (): R => ({ extends: parent(), colors: { flat: "#445566" } });
    const { root } = await run(() => ({ extends: mid(), colors: { ink: "#222222" } }));
    expect(root["own"]).toEqual({ colors: { ink: "#222222" } });
  });
});

describe("3b. a scoped `themes` child rides in its parent's export", () => {
  it("its route, selector, `extends` and own layer are in `children.<name>`, and its own layer + extends restores the child", async () => {
    const acme = (): R => ({ extends: "@acme/system/raw", colors: { flat: "#9f1239" }, components: { card: { parts: { root: { css: { padding: 8 } } } } } });
    const lake = (): R => ({ extends: "@acme/system/raw", colors: { ink: "#115e59" } });
    const main = (): R => ({ ...parent(), brands: { ocean: { colors: { ink: "#0369a1" } } } });
    const r = await run(main, { themes: [{ name: "main", theme: main() }, { name: "acme", theme: acme(), route: "mode", selector: ".acme" }, { name: "lake", theme: lake(), route: "island" }], load: async (t) => (t.name === "@acme/system/raw" ? main() : undefined) });
    expect(r.errors).toEqual([]);
    const c = r.root["children"] as R;
    expect(Object.keys(c)).toEqual(["acme", "lake"]);
    expect(c["acme"]).toEqual({ route: "mode", selector: ".acme", extends: "@acme/system/raw", own: { colors: { flat: "#9f1239" }, components: { card: { parts: { root: { css: { padding: 8 } } } } } } });
    expect(c["lake"]).toEqual({ route: "island", extends: "@acme/system/raw", own: { colors: { ink: "#115e59" } } });
    // the child's entry rebuilt from its own layer and `extends` gives the same export, byte for byte
    const load = async (t: { name?: string }): Promise<unknown> => (t.name === "@acme/system/raw" ? main() : undefined);
    const again = await run(main, { themes: [{ name: "main", theme: main() }, { name: "acme", theme: { ...c["acme"].own, extends: c["acme"].extends }, route: "mode", selector: ".acme" }, { name: "lake", theme: { ...c["lake"].own, extends: c["lake"].extends }, route: "island" }], load });
    expect(again.errors).toEqual([]);
    expect(again.files).toEqual(r.files);
    expect(r.root["own"]).toBeUndefined(); // the parent extends nothing
  });
});

describe("4. partial", () => {
  const child = (): R => ({ extends: parent(), colors: { ink: { base: "#222222", modes: { theme: { dark: "#dddddd" } } } } });

  it("writes only the tokens the child wrote, the files that have any, and says so at the root", async () => {
    const full = await run(child);
    const part = await run(child, { partial: true });
    expect(part.errors).toEqual([]);
    expect(Object.keys(tokensOf(part.json("base.tokens.json")))).toEqual(["colors.ink", "colors.soft"]); // soft derives from ink
    expect(Object.keys(tokensOf(full.json("base.tokens.json"))).length).toBeGreaterThan(5);
    expect(part.names).toEqual(["base.tokens.json", "theme.dark.tokens.json", "theme.resolver.json"]);
    expect(Object.keys(tokensOf(part.json("theme.dark.tokens.json")))).toEqual(["colors.ink", "colors.soft"]);
    expect(part.root["partial"]).toBe(true);
    expect(part.root["extendsImported"]).toBe(true);
    expect(full.root["partial"]).toBeUndefined();
    expect(tokensOf(part.json("base.tokens.json"))["colors.ink"]).toEqual(tokensOf(full.json("base.tokens.json"))["colors.ink"]);
  });

  it("a mode file the child's tokens do not appear in is an empty context, and a child that writes no token writes empty files", async () => {
    const { resolver, json, names } = await run(() => ({ extends: parent(), colors: { flat: "#445566" } }), { partial: true });
    expect(names).toEqual(["base.tokens.json", "theme.resolver.json"]);
    expect(resolver["modifiers"]["theme"]["contexts"]).toEqual({ light: [], dark: [] });
    expect(Object.keys(tokensOf(json("base.tokens.json")))).toEqual(["colors.flat"]);
    const none = await run(() => ({ extends: parent(), components: { card: { parts: { root: { css: { padding: 8 } } } } } }), { partial: true });
    expect(none.json("base.tokens.json")).toEqual({});
  });

  it("a brand file keeps the cells the child wrote for a brand, on a parent's token too; the brands the child did not touch stay out", async () => {
    const t = (): R => ({ extends: { ...parent(), brands: { sun: { colors: { flat: "#aa5500" } } } }, brands: { ocean: { colors: { flat: "#0369a1" } } }, colors: { ink: "#222222" } });
    const full = await run(t);
    const part = await run(t, { partial: true });
    expect(part.errors).toEqual([]);
    expect(Object.keys(full.resolver["modifiers"]["brand"]["contexts"])).toEqual(["default", "sun", "ocean"]);
    expect(Object.keys(tokensOf(part.json("brand.ocean.tokens.json")))).toEqual(["colors.flat"]); // a parent token, the child's brand cell
    expect(profileOf(tokensOf(part.json("base.tokens.json"))["colors.ink"]!)["from"]).toBe("child");
    expect(part.files["dtcg/brand.sun.tokens.json"]).toBeUndefined(); // the parent's brand, not the child's
    expect(Object.keys(tokensOf(part.json("base.tokens.json")))).toEqual(["colors.ink", "colors.soft"]); // soft derives from ink
  });

  it("an island the child's layer names is written whole; a parent's island holds the child's tokens and what changed in it", async () => {
    const t = (): R => ({ extends: { ...parent(), brands: { dusk: { route: "island", colors: { flat: "#223344" } } } }, colors: { ink: "#222222" }, brands: { lake: { route: "island", colors: { flat: "#115e59" } } } });
    const part = await run(t, { partial: true });
    expect(part.errors).toEqual([]);
    expect(Object.keys(tokensOf(part.json("island.lake.tokens.json"))).length).toBe(Object.keys(tokensOf((await run(t)).json("island.lake.tokens.json"))).length); // the child's own island is written whole: the parent's export has no set to overlay it on
    expect(Object.keys(tokensOf(part.json("island.dusk.tokens.json"))).sort()).toEqual(["colors.ink", "colors.soft"]); // the parent's island: the child's token only
  });

  it("a token whose value derives from a child token is in the partial files, marked `parent`; an alias of it is not", async () => {
    const t = (): R => ({ extends: { ...parent(), colors: { ...parent().colors, same: { ref: "colors.ink" } } }, colors: { ink: "#222222" } });
    const part = await run(t, { partial: true });
    const all = tokensOf(part.json("base.tokens.json"));
    expect(Object.keys(all).sort()).toEqual(["colors.ink", "colors.soft"]);
    expect(profileOf(all["colors.soft"]!)["from"]).toBe("parent");
    expect(profileOf(all["colors.ink"]!)["from"]).toBe("child");
  });

  describe("a safe overlay", () => {
    const base = (): R => ({ ...parent(), colors: { ...parent().colors, edge: { ref: "colors.brand.500", modifiers: [{ alpha: 0.5 }] } }, brands: { ocean: { colors: { ink: "#0369a1" } }, dusk: { route: "island", colors: { ink: "#334455" } } } });
    /** The values of a token file by path, as JSON. */
    const valuesIn = (doc: R): Record<string, string> => Object.fromEntries(Object.entries(tokensOf(doc)).map(([p, t]) => [p, JSON.stringify(t["$value"])]));
    /** The parent's export with the partial's files laid over it, token by token, `$value` replaced. */
    const overlaid = (parentRun: Awaited<ReturnType<typeof run>>, part: Awaited<ReturnType<typeof run>>): Record<string, Record<string, string>> => {
      const out: Record<string, Record<string, string>> = {};
      for (const f of parentRun.names) if (f !== "theme.resolver.json") out[f] = valuesIn(parentRun.json(f));
      for (const f of part.names) if (f !== "theme.resolver.json") out[f] = { ...out[f], ...valuesIn(part.json(f)) };
      return out;
    };
    /** What a reader sees for each token in each file: a context file falls back to the base; a set (the base, an island) is complete. */
    const resolved = (files: Record<string, Record<string, string>>, names: Iterable<string>): Record<string, Record<string, string>> => {
      const basis = files["base.tokens.json"] ?? {};
      return Object.fromEntries([...names].map((f) => [f, f === "base.tokens.json" || f.startsWith("island.") ? (files[f] ?? {}) : { ...basis, ...files[f] }]));
    };
    const overlayHolds = async (child: () => R, load?: NonNullable<Parameters<typeof run>[1]>["load"]): Promise<void> => {
      const parentRun = await run(base);
      const part = await run(child, { partial: true, ...(load !== undefined && { load }) });
      const full = await run(child, load !== undefined ? { load } : {});
      expect(part.errors).toEqual([]);
      expect(full.errors).toEqual([]);
      const want: Record<string, Record<string, string>> = {};
      for (const f of full.names) if (f !== "theme.resolver.json") want[f] = valuesIn(full.json(f));
      const got = overlaid(parentRun, part);
      const names = new Set([...Object.keys(got), ...Object.keys(want)]);
      const a = resolved(got, names);
      const b = resolved(want, names);
      for (const f of names) expect(a[f], f).toEqual(b[f]);
    };

    it("a derivation in a brand and in an island cell, a scale step under a seed change, a `$replace` that drops a mode cell: parent + partial = the child's full export", async () => {
      const child = (): R => ({
        extends: base(),
        colors: { brand: "#1d4ed8", line: { $replace: true, base: "#999999" } },
        brands: { ocean: { colors: { ink: "#0ea5e9" } }, dusk: { colors: { ink: "#445566" } }, lake: { route: "island", colors: { flat: "#115e59" } } },
      });
      await overlayHolds(child);
      const part = await run(child, { partial: true });
      // the derived tokens are in the brand and island files they go stale in, and `line` writes its dropped dark cell
      expect(Object.keys(tokensOf(part.json("brand.ocean.tokens.json")))).toContain("colors.soft");
      expect(Object.keys(tokensOf(part.json("island.dusk.tokens.json")))).toContain("colors.soft");
      expect(hex(tokensOf(part.json("theme.dark.tokens.json"))["colors.line"]!)).toBe("#999999");
    });

    it("each part alone holds: a derivation in a brand cell, one in an island cell, a replaced mode cell", async () => {
      await overlayHolds(() => ({ extends: base(), brands: { ocean: { colors: { ink: "#0ea5e9" } } } }));
      await overlayHolds(() => ({ extends: base(), brands: { dusk: { colors: { ink: "#445566" } } } }));
      await overlayHolds(() => ({ extends: base(), colors: { line: { $replace: true, base: "#999999" } } }));
      await overlayHolds(() => ({ extends: base(), colors: { brand: "#1d4ed8" } }));
    });

    it("a registry or settings change that moves values writes every token and says so; a removal is noted with its paths", async () => {
      const moved = await run(() => ({ extends: base(), rootSize: 20 }), { partial: true });
      const full = await run(() => ({ extends: base(), rootSize: 20 }));
      expect(moved.errors).toEqual([]);
      expect(Object.keys(tokensOf(moved.json("base.tokens.json")))).toEqual(Object.keys(tokensOf(full.json("base.tokens.json"))));
      expect(moved.r.messages.filter((m) => m.code === "dtcg.partial-registry").map((m) => [m.level, m.problem.includes("rootSize")])).toEqual([["note", true]]);
      expect(profileOf(tokensOf(moved.json("base.tokens.json"))["colors.flat"]!)["from"]).toBe("parent"); // `from` is the entry rule, not the values
      const gone = await run(() => ({ extends: base(), colors: { line: null } }), { partial: true });
      expect(gone.errors).toEqual([]);
      const notes = gone.r.messages.filter((m) => m.code === "dtcg.partial-removed");
      expect(notes.map((m) => m.level)).toEqual(["note"]);
      expect(notes[0]!.problem).toContain("colors.line");
      expect(gone.root["own"]["colors"]["line"]).toBeNull(); // an overlay reader takes the removal from `own`
      expect((await run(() => ({ extends: base(), colors: { ink: "#222222" } }), { partial: true })).r.messages.filter((m) => m.code === "dtcg.partial-registry" || m.code === "dtcg.partial-removed")).toEqual([]);
    });
  });

  it("on a theme that extends nothing it says so (a note) and writes everything", async () => {
    const full = await run(parent);
    const part = await run(parent, { partial: true });
    expect(part.root["partial"]).toBeUndefined();
    expect(Object.keys(tokensOf(part.json("base.tokens.json")))).toEqual(Object.keys(tokensOf(full.json("base.tokens.json"))));
    expect(part.r.messages.filter((m) => m.code === "dtcg.partial-no-parent").map((m) => m.level)).toEqual(["note"]);
  });

  it("two builds of fresh objects are byte-equal", async () => {
    const make = (): R => ({ ...child(), brands: { ocean: { colors: { ink: "#0369a1" } } } });
    const a = await run(make, { partial: true });
    const b = await run(make, { partial: true });
    expect(a.files).toEqual(b.files);
    const c = await run(make);
    const d = await run(make);
    expect(c.files).toEqual(d.files);
  });
});
