// M1.T6.S8 and S9 (steps 168, 169): the manifest's contract part, core's, against the goldens (ADR 0005 decisions 1, 2 and 8): `manifest`, `theme`, `fonts`, `modes`, `breakpoints`, `containers`, `components`, `elements`, `scopes`,
// `structures`, `tokens`, `peers`, `outputs`. `presets` and `utilities` stay `{}` (M3, M2.5); the whole-file equality is T6.S10's. Every key is compared serialised, so its order at every depth is pinned.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { defineAdapter, FIRST_PARTY_KINDS } from "@theme-registry/refract/adapter";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const gold = (...p: string[]): R => JSON.parse(readFileSync(golden(...p), "utf8")) as R;
// a stand-in for a second adapter (the real json instance is checked in refract-json): one file, one subpath
const other = defineAdapter({ name: "json", capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" }, exports: () => ({ "./theme.json": "theme.json" }), print: (_m, _c, ctx) => (ctx.brand === undefined ? [{ path: "theme.json", contents: "{}" }] : []) });
const OWNED: string[] = ["manifest", "theme", "fonts", "modes", "breakpoints", "containers", "components", "elements", "scopes", "structures", "tokens", "peers", "outputs"];
const EMPTY = ["presets", "utilities"];
const worked = async (adapters: (R | string)[], extra: R = {}) => {
  const theme = await load("theme", "theme.ts");
  const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }], adapters, ...extra } as never, { adapters: { css, json: other }, theme: "diffract" } as never);
  return { r, manifest: JSON.parse(r.files["manifest.json"] as string) as R };
};
const errors = (r: { messages: { level: string; problem?: string }[] }) => r.messages.filter((m) => m.level === "error");

/** Per key, serialised: the key order is pinned at every depth (M5). */
const same = (m: R, g: R, keys: string[]): void => {
  for (const k of keys) expect(JSON.stringify(m[k]), k).toBe(JSON.stringify(g[k]));
};
const SHARED = ["manifest", "theme", "modes", "breakpoints", "containers", "tokens", "peers"];

describe("the manifest against the css-only golden", () => {
  it("every key this step owns equals the golden's, key by key, in the golden's key order", async () => {
    const { r, manifest } = await worked([{ use: "css", forcedColors: true }]);
    expect(errors(r)).toEqual([]);
    const g = gold("expected", "css-only", "manifest.json");
    expect(Object.keys(manifest)).toEqual(Object.keys(g));
    same(manifest, g, [...OWNED]);
    for (const k of EMPTY) expect(manifest[k], k).toEqual({});
  });
  it("the css-components golden's theme and outputs are equal: the components subpath is listed", async () => {
    const { manifest } = await worked([{ use: "css", forcedColors: true, files: "components" }]);
    same(manifest, gold("expected", "css-components", "manifest.json"), ["theme", "outputs", "tokens", "modes", "components", "scopes", "elements", "structures"]);
  });
  it("the full golden's contract keys are equal (its scss and styled outputs wait for their adapters)", async () => {
    const { manifest } = await worked([{ use: "css", forcedColors: true }]);
    same(manifest, gold("expected", "full", "manifest.json"), ["manifest", "theme", "modes", "breakpoints", "containers", "components", "elements", "scopes", "structures", "tokens"]);
    expect(JSON.stringify(manifest["outputs"]["css"])).toBe(JSON.stringify(gold("expected", "full", "manifest.json")["outputs"]["css"]));
  });
  it("manifest.json is the build's own file, one per theme, whatever the adapters print", async () => {
    const { r } = await worked([{ use: "css", forcedColors: true }]);
    expect(Object.keys(r.files)).toEqual(["manifest.json", "diagnostics.json"]);
    expect(Object.keys(r.outputs["css"]!)).not.toContain("manifest.json");
  });
});

describe("the extras and harmony goldens", () => {
  const one = async (theme: R, prefix: string, name: string) => {
    const r = await build(theme as never, { prefix, themes: [{ name, theme }], adapters: ["css"] } as never, { adapters: { css }, theme: name } as never);
    expect(errors(r)).toEqual([]);
    return JSON.parse(r.files["manifest.json"] as string) as R;
  };
  it("extras: contract keys equal in order (containers in the order Q433 ranks them); the fonts and the css subpaths too (T6.S21)", async () => {
    const m = await one(await load("extras", "theme", "extras.ts"), "ex", "extras");
    const g = gold("extras", "expected", "manifest.json");
    same(m, g, [...SHARED, "fonts", "components", "elements", "scopes", "structures"]);
    expect(Object.keys(m["containers"])).toEqual(Object.keys(g["containers"]));
    expect(JSON.stringify(m["outputs"]["css"]["options"])).toBe(JSON.stringify(g["outputs"]["css"]["options"]));
    expect(m["outputs"]["css"]["subpath"]).toBe("./theme.css");
    expect(m["outputs"]["css"]["subpaths"]).toEqual(g["outputs"]["css"]["subpaths"]); // ./fonts.css follows the main sheet
  });
  it("structures: the generated owners, grouped by kind first, equal in order (ADR 0005 decision 8)", async () => {
    const m = await one(await load("structures", "theme", "structures.ts"), "st", "structures");
    same(m, gold("structures", "expected", "manifest.json"), [...SHARED, "components", "structures"]);
  });
  it("harmony: tokens (the harmony members carry $extensions, Q511), theme, modes and outputs equal in order", async () => {
    const m = await one(await load("harmony", "theme", "harmony.ts"), "hm", "harmony");
    const g = gold("harmony", "expected", "manifest.json");
    same(m, g, [...SHARED, "components", "elements", "scopes", "structures", "outputs"]);
    expect(Object.values(m["tokens"]).some((t) => (t as R)["$extensions"] !== undefined)).toBe(true);
  });
});

describe("modes and options", () => {
  const modes = async (m: R) => {
    const base = await load("theme", "theme.ts");
    const theme = { ...base, modes: { ...base.modes, ...m } };
    const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    if (r.files["manifest.json"] === undefined) throw new Error(JSON.stringify(errors(r)));
    return JSON.parse(r.files["manifest.json"] as string)["modes"] as R;
  };
  it("a mode value spelt in camelCase prints kebab in values, default and the keys of bind and scheme (Q962)", async () => {
    const m = await modes({ look: { values: ["calm", "highContrast"], default: "calm", bind: { highContrast: "(prefers-contrast: more)" } } });
    expect(m["look"]).toEqual({ attribute: "data-df-look", values: ["calm", "high-contrast"], default: "calm", bind: { "high-contrast": "(prefers-contrast: more)" } });
  });
  it("an on/off mode prints values [false, true], default false and bind under true, as the JSON printer does (Q963)", async () => {
    const m = await modes({ contrast: { values: [true], bind: { true: "(prefers-contrast: more)" } } });
    expect(m["contrast"]).toEqual({ attribute: "data-df-contrast", values: [false, true], default: false, bind: { true: "(prefers-contrast: more)" } });
  });
  it("the css defaults the manifest lists are what an instance that writes none does (Q964): one theme.css, no forced-colors fix, no baked values", async () => {
    expect(css.defaults).toEqual({ files: "single", values: "live", forcedColors: false });
    const theme = await load("theme", "theme.ts");
    const print = async (o: R) => (await build(theme as never, { prefix: "df", adapters: [{ use: "css", ...o }] } as never, { adapters: { css } } as never)).outputs["css"]!;
    const plain = await print({});
    expect(Object.keys(plain).filter((k) => k.endsWith(".css"))).toEqual(["theme.css"]); // files: "single"
    expect(plain["theme.css"]).toBe((await print({ forcedColors: false }))["theme.css"]); // forcedColors: false
    expect(plain["theme.css"]).not.toContain("forced-colors");
    expect(plain["theme.css"]).toContain("var(--df-"); // values: "live": tokens stay variables
    expect((await print({ forcedColors: true }))["theme.css"]).toContain("forced-colors");
  });
  it("options include minify when set", async () => {
    const { manifest } = await worked([{ use: "css", minify: true }]);
    expect(manifest["outputs"]["css"]["options"]).toEqual({ files: "single", values: "live", forcedColors: false, minify: true });
  });
});

describe("exports subpaths", () => {
  const withExports = (exports: Record<string, string>) => defineAdapter({ name: "x-adapter", capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" }, exports: () => exports, print: (_m, _c, ctx) => (ctx.brand === undefined ? [{ path: "x.txt", contents: "" }] : []) });
  const run = async (exports: Record<string, string>, extra: R = {}) => {
    const theme = await load("theme", "theme.ts");
    return build(theme as never, { prefix: "df", adapters: [{ use: "x-adapter", ...extra }] } as never, { adapters: { "x-adapter": withExports(exports) } } as never);
  };
  it(". is the instance's folder: the main subpath of a folder instance, and . itself without one", async () => {
    const a = JSON.parse((await run({ ".": "index.js" })).files["manifest.json"] as string);
    expect(a["outputs"]["x-adapter"]["subpaths"]).toEqual(["."]);
    const b = JSON.parse((await run({ ".": "index.js", "./sub/*": "sub/*" }, { name: "pkg", out: "pkg" })).files["manifest.json"] as string);
    expect(b["outputs"]["pkg"]["subpaths"]).toEqual(["./pkg", "./pkg/sub/*"]);
  });
  it("a key that is neither . nor ./... fails the instance with adapter.failed", async () => {
    const r = await run({ "theme.css": "theme.css" });
    expect(r.messages.find((m) => m.code === "adapter.failed")?.problem).toContain('"theme.css"');
    expect(r.outputs["x-adapter"]).toBeUndefined();
  });
});

describe("the class side is not needed for the contract part", () => {
  it("a css and json build lists both outputs, in the order written, each under its own name", async () => {
    const { manifest } = await worked([{ use: "css", forcedColors: true }, "json"]);
    expect(Object.keys(manifest["outputs"])).toEqual(["css", "json"]);
    expect(manifest["outputs"]["css"]).toEqual(gold("expected", "css-only", "manifest.json")["outputs"]["css"]);
    expect(manifest["outputs"]["json"]).toEqual({ adapter: "json", subpath: "./theme.json", subpaths: ["./theme.json"], options: {} });
  });
  it("a second instance of one adapter lists its folder in front of its subpaths", async () => {
    const { manifest } = await worked([{ use: "css" }, { use: "css", name: "min", minify: true }]);
    expect(manifest["outputs"]["min"]["subpaths"]).toEqual(["./min/theme.css", "./min/scopes/*.css"]);
    expect(manifest["outputs"]["css"]["subpaths"]).toEqual(["./theme.css", "./scopes/*.css"]);
  });
  it("no adapter at all still writes the manifest, with no outputs", async () => {
    const { manifest } = await worked([]);
    expect(manifest["outputs"]).toEqual({});
    expect(manifest["tokens"]).toEqual(gold("expected", "css-only", "manifest.json")["tokens"]);
  });
});

describe("components, elements, scopes (step 169)", () => {
  const ref = (path: string) => ({ ref: path });
  const theme = {
    colors: { brand: "#0a7f5a", ink: "#1a1a1a" },
    layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } },
    brands: { acme: { colors: { brand: "#2563eb" } }, plain: { colors: { brand: "#111111" } } },
    components: {
      card: {
        $description: "A card.",
        $extensions: { "com.refractkit.profile": { name: "Card" } },
        axes: { size: { md: {}, sm: {} } },
        parts: {
          root: { $description: "The card.", vars: { pad: ref("layout.spacing.md") }, css: { display: "grid" }, states: { hover: { vars: { pad: ref("layout.spacing.sm") } } } },
          body: { css: { padding: { local: "pad" } } },
        },
      },
    },
    globals: { elements: { a: { name: "link", axes: { kind: { plain: {}, subtle: { css: { color: ref("colors.ink") } } } }, css: { color: ref("colors.brand") } } } },
    presets: { radix: { name: "radix", version: "1.0.0", library: { "radix-ui": "^1.4.0" }, states: { open: [{ data: { state: "open" } }] }, attributes: { "data-state": ["open", "closed"] } } },
  };
  const blue = (t: R) => ({ extends: t, colors: { brand: "#0000ff" } });
  const run = async (adapters: (R | string)[], t: R = theme, island = false) => {
    const themes = [{ name: "main", theme: t }, ...(island ? [{ name: "blue", theme: blue(t), route: "island" }] : [])];
    const r = await build(t as never, { prefix: "df", adapters, themes } as never, { adapters: { css, json: other }, theme: "main", ...(t["brands"] !== undefined && { brandSelectors: { acme: ".acme" } }) } as never);
    if (r.files["manifest.json"] === undefined) throw new Error(JSON.stringify(errors(r)));
    return { r, m: JSON.parse(r.files["manifest.json"] as string) as R };
  };
  it("a part's class is the anchor when no adapter has a markup hook, and an island has no file", async () => {
    const { m } = await run(["json"]);
    expect(m["components"]["card"]["parts"]["body"]["className"]).toBe("df-card-body");
    expect(m["components"]["card"]["parts"]["body"]["anchor"]).toBe("df-card-body");
  });
  it("the css instance writes the class side: an island's file lies under the instance's folder", async () => {
    const t = { ...theme, brands: undefined };
    const a = (await run(["css"], t, true)).m;
    expect(a["scopes"]["blue"]).toEqual({ route: "island", attributes: { "data-df-brand": "blue" }, depth: 1, file: "./scopes/blue.css" });
    const b = (await run([{ use: "css", name: "pkg", out: "pkg" }], t, true)).m;
    expect(b["scopes"]["blue"]["file"]).toBe("./pkg/scopes/blue.css");
    expect((await run(["json"], t, true)).m["scopes"]["blue"]).toEqual({ route: "island", attributes: { "data-df-brand": "blue" }, depth: 1 });
  });
  it("a brand-mode brand lists its attribute, and the class of its selector", async () => {
    const { m } = await run(["css"]);
    expect(m["scopes"]["acme"]).toEqual({ route: "mode", attributes: { "data-df-brand": "acme" }, class: "acme" });
    expect(m["scopes"]["plain"]).toEqual({ route: "mode", attributes: { "data-df-brand": "plain" } });
  });
  it("$description and the profile extensions sit on a component and each part (the written profile keys kept, source first)", async () => {
    const { m } = await run(["css"]);
    const c = m["components"]["card"];
    expect(Object.keys(c).slice(0, 3)).toEqual(["$description", "$extensions", "parts"]);
    expect(c["$extensions"]).toEqual({ "com.refractkit.profile": { source: "components.card", name: "Card" } });
    expect(Object.keys(c["parts"]["root"]["$extensions"]["com.refractkit.profile"])).toEqual(["source"]);
    expect(c["parts"]["root"]["$description"]).toBe("The card.");
    expect(c["parts"]["body"]["$description"]).toBeUndefined();
  });
  it("setBy lists, per read component variable, the part and the state condition that set it (D8)", async () => {
    const { m } = await run(["css"]);
    expect(m["components"]["card"]["parts"]["body"]["styles"]["properties"]["padding"]).toEqual({ conditions: ["base"], axes: [], reads: ["--df-card-pad"], setBy: { "--df-card-pad": [{ part: "root", condition: "hover" }] } });
  });
  it("elements lists a global element that names itself and has axes, by its name", async () => {
    const { m } = await run(["css"]);
    expect(m["elements"]).toEqual({ link: { selector: "a", attributes: ["data-df-link-kind"], axes: { kind: { attribute: "data-df-link-kind", values: ["plain", "subtle"], default: "plain" } }, $extensions: { "com.refractkit.profile": { source: "globals.elements.a" } } } });
  });
  it("a theme with presets keeps presets and utilities as {}", async () => {
    const { m } = await run(["css"]);
    expect(m["presets"]).toEqual({});
    expect(m["utilities"]).toEqual({});
  });
  it("a token's $description prints before its $extensions", async () => {
    const { m } = await run(["css"], { ...theme, brands: undefined, colors: { brand: { base: "#0a7f5a", $description: "The brand." }, ink: "#1a1a1a" } });
    expect(m["tokens"]["colors.brand"]).toEqual({ variable: "--df-color-brand", kind: "color", $description: "The brand." });
  });
});

describe("the fix round of step 169", () => {
  const ref = (path: string) => ({ ref: path });
  const base: R = {
    modes: { density: ["comfortable", "compact"] },
    colors: { white: "#ffffff", ink: "#0e1117", a: { base: "#ffffff", modes: { theme: { dark: "#0e1117" } } }, b: ref("colors.a"), c: ref("colors.b") },
    layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } },
  };
  const go = async (theme: R, adapters: (R | string)[] = ["css"], opts: R = {}, themes?: R[]) => {
    const r = await build(theme as never, { prefix: "df", adapters, themes: themes ?? [{ name: "main", theme }] } as never, { adapters: { css, json: other }, theme: "main", ...opts } as never);
    return { r, m: r.files["manifest.json"] === undefined ? ({} as R) : (JSON.parse(r.files["manifest.json"] as string) as R) };
  };
  const props = (m: R, c: string, p: string) => m["components"][c]["parts"][p]["styles"]["properties"] as R;

  it("setBy: a variable set under a state and a mode (a varying) and one set under a within read are setters (M1, Q967)", async () => {
    const card = {
      parts: {
        root: { vars: { pad: ref("layout.spacing.md") }, css: { display: "block" }, when: [{ if: { state: "hover", mode: { density: "compact" } }, vars: { pad: ref("layout.spacing.sm") } }] },
        body: { css: { padding: { local: "pad" }, margin: { local: "inner" } }, when: [{ if: { within: { part: "root", state: "active" } }, vars: { inner: ref("layout.spacing.sm") } }] },
      },
    };
    const { r, m } = await go({ ...base, components: { card } });
    expect(errors(r)).toEqual([]);
    const p = props(m, "card", "body");
    expect(p["padding"]["setBy"]).toEqual({ "--df-card-pad": [{ part: "root", condition: "hover" }, { part: "root", condition: "mode.density=compact:hover" }] });
    expect(p["margin"]["setBy"]).toEqual({ "--df-card-inner": [{ part: "body", condition: "within(root/active)" }] });
  });

  it("modes: a component variable's value reads a token that varies by a mode, through an alias chain (M2)", async () => {
    const { r, m } = await go({ ...base, components: { box: { parts: { root: { vars: { fg: ref("colors.c") }, css: { display: "block" } }, body: { css: { color: { local: "fg" } } } } } } });
    expect(errors(r)).toEqual([]);
    expect(Object.keys(m["components"]["box"]["modes"])).toEqual(["theme"]);
    expect(m["components"]["box"]["parts"]["body"]["attributes"]).toContain("data-df-theme");
  });

  it("stateAttributes lists the attributes of the theme's own attribute states a part reads; core states stay out (M3, Q968)", async () => {
    const t = {
      ...base,
      states: { busy: [{ aria: "busy" }, { data: "loading" }], ascending: [{ aria: { sort: "ascending" } }], descending: [{ aria: { sort: "descending" } }] },
      components: {
        sort: { css: { display: "block" }, states: { ascending: { css: { color: ref("colors.ink") } }, descending: { css: { color: ref("colors.white") } }, hover: { css: { color: ref("colors.ink") } } } },
        card: { css: { display: "block" }, states: { busy: { css: { cursor: "progress" } } } },
        plain: { css: { display: "block" } },
      },
    };
    const { r, m } = await go(t);
    expect(errors(r)).toEqual([]);
    expect(m["components"]["sort"]["parts"]["root"]["stateAttributes"]).toEqual({ "aria-sort": ["ascending", "descending"] });
    expect(m["components"]["card"]["parts"]["root"]["stateAttributes"]).toEqual({ "aria-busy": ["true"], "data-loading": [] });
    expect(m["components"]["plain"]["parts"]["root"]["stateAttributes"]).toEqual({});
  });

  it("an instance part reads the parent's axis from the parent's root (M5, ADR 0005 decision 4)", async () => {
    const t = {
      ...base,
      components: {
        button: { css: { display: "block" } },
        rail: { axes: { collapsed: [true] }, parts: { root: { css: { display: "flex" } }, itemHidden: { instance: "button", when: [{ if: { axis: { collapsed: true } }, css: { display: "none" } }] } } },
      },
    };
    const { r, m } = await go(t);
    expect(errors(r)).toEqual([]);
    const part = m["components"]["rail"]["parts"]["itemHidden"];
    expect(part["requires"]).toEqual({ within: "root" });
    expect(part["styles"]["properties"]["display"]["conditions"]).toEqual(["within(root/collapsed)"]);
    expect(part["attributes"]).toEqual([]);
    const sheet = r.outputs["css"]!["theme.css"] as string;
    expect(sheet).toContain("[data-df-rail-collapsed]");
    expect(sheet).not.toMatch(/\.df-rail-item-hidden:where\(\[data-df-rail-collapsed\]\)/);
  });

  it("markup is checked: a class that is no string, an unknown part, a scope file without ./ and an unknown island fail the instance (L1)", async () => {
    const bad = (markup: R) => defineAdapter({ name: "m-bad", capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" }, markup: (() => markup) as never, print: (_m, _c, ctx) => (ctx.brand === undefined ? [{ path: "x.txt", contents: "" }] : []) });
    const t = { ...base, components: { card: { css: { display: "block" } } } };
    for (const markup of [{ classes: { "card.root": 1 } }, { classes: { "nope.root": "x" } }, { scopes: { blue: "scopes/blue.css" } }, { scopes: { nope: "./scopes/nope.css" } }]) {
      const r = await build(t as never, { prefix: "df", adapters: [{ use: "m-bad" }] } as never, { adapters: { "m-bad": bad(markup) } } as never);
      expect(r.messages.find((x) => x.code === "adapter.failed")?.problem, JSON.stringify(markup)).toContain("markup");
    }
    const r = await build(t as never, { prefix: "df", adapters: [{ use: "m-bad" }] } as never, { adapters: { "m-bad": bad({ classes: { "card.root": "df-card extra" } }) } } as never);
    expect(errors(r)).toEqual([]);
    expect(JSON.parse(r.files["manifest.json"] as string)["components"]["card"]["parts"]["root"]["className"]).toBe("df-card extra");
  });

  it("the class-side writer is the css instance when configured, else the first instance whose adapter prints classes, whatever its name (L6, ADR 0005 d1)", async () => {
    const first = defineAdapter({ name: "x-classes", capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" }, markup: () => ({ classes: { "card.root": "mine" } }), print: (_m, _c, ctx) => (ctx.brand === undefined ? [{ path: "x.txt", contents: "" }] : []) });
    const t = { ...base, components: { card: { css: { display: "block" } } } };
    const alone = await build(t as never, { prefix: "df", adapters: ["x-classes"] } as never, { adapters: { "x-classes": first } } as never);
    expect(JSON.parse(alone.files["manifest.json"] as string)["components"]["card"]["parts"]["root"]["className"]).toBe("mine");
    const r = await build(t as never, { prefix: "df", adapters: ["x-classes", "css"] } as never, { adapters: { "x-classes": first, css } } as never);
    expect(JSON.parse(r.files["manifest.json"] as string)["components"]["card"]["parts"]["root"]["className"]).toBe("df-card"); // css wins; the disagreeing x-classes fails alone
  });

  it("a brand-mode brand with an attribute selector lists the attribute too; any other selector prints selector (L4)", async () => {
    const t = { ...base, brands: { acme: { colors: { white: "#eeeeee" } }, beta: { colors: { white: "#dddddd" } }, gamma: { colors: { white: "#cccccc" } } } };
    const { r, m } = await go(t, ["css"], { brandSelectors: { acme: "[data-tenant=acme]", beta: '[data-tenant="beta"]', gamma: ".gamma" } });
    expect(errors(r)).toEqual([]);
    expect(m["scopes"]["acme"]["attributes"]).toEqual({ "data-df-brand": "acme", "data-tenant": "acme" });
    expect(m["scopes"]["beta"]["attributes"]).toEqual({ "data-df-brand": "beta", "data-tenant": "beta" });
    expect(m["scopes"]["gamma"]).toEqual({ route: "mode", attributes: { "data-df-brand": "gamma" }, class: "gamma" });
  });

  it("an island's file is named in kebab case, in the printer and in the manifest (L9)", async () => {
    const t = { ...base, components: {} };
    const { r, m } = await go(t, ["css"], {}, [{ name: "main", theme: t }, { name: "brandB", theme: { extends: t, colors: { white: "#eeeeee" } }, route: "island" }]);
    expect(errors(r)).toEqual([]);
    expect(Object.keys(r.outputs["css"]!)).toContain("scopes/brand-b.css");
    expect(m["scopes"]["brandB"]["file"]).toBe("./scopes/brand-b.css");
  });
});
