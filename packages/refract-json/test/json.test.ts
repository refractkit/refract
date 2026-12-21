// Step 123 (M1.T4.S14): the token-only JSON adapter, against the golden and a few small themes. Written against the package exports.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R, options: R = {}) => {
  const r = await build(theme, { prefix: "df", adapters: ["json"] } as never, { adapters: { json }, ...options });
  const text = r.outputs["json"]?.["theme.json"] as string | undefined;
  return { r, text, doc: (text === undefined ? {} : JSON.parse(text)) as R };
};
const small = (extra: R = {}): R => ({
  format: 2,
  modes: { theme: ["light", "dark"], density: ["cozy", "compact"] },
  colors: {
    ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
    alias: { ref: "colors.ink" },
    plain: "#336699",
    camelCase: "#abcdef",
  },
  ...extra,
});

describe("the JSON token adapter", () => {
  it("prints the worked example's token half as the token golden (the rules half has its own golden, rules.test.ts)", async () => {
    const worked = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const { r, doc } = await run(worked);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const { version, rootSize, modes, tokens } = doc;
    expect(JSON.stringify({ version, rootSize, modes, tokens }, null, 2) + "\n").toBe(readFileSync(golden("expected", "json-tokens", "theme.json"), "utf8"));
  });

  it("version 0 while experimental, rootSize, and a minimal modes block in registry order", async () => {
    const { doc } = await run(small());
    expect(doc.version).toBe(0);
    expect(doc.rootSize).toBe(16);
    expect(doc.modes).toEqual({ theme: { values: ["light", "dark"], default: "light" }, density: { values: ["cozy", "compact"], default: "cozy" } });
  });

  it("a colour is a DTCG colour object: components, a numeric alpha that is never quantised, the opaque hex", async () => {
    const { doc } = await run(small({ colors: { a: "#336699", b: { ref: "colors.a", modifiers: [{ alpha: 0.001 }] } } }));
    expect(doc.tokens["colors.a"].value).toEqual({ colorSpace: "srgb", components: [0.2, 0.4, 0.6], alpha: 1, hex: "#336699" });
    expect(doc.tokens["colors.b"].value.alpha).toBe(0.001);
    expect(doc.tokens["colors.b"].value.hex).toBe("#336699");
  });

  it("a keyword colour is unknown, with the keyword as its derivation", async () => {
    const { doc } = await run(small({ colors: { c: "currentColor" } }));
    expect(doc.tokens["colors.c"]).toEqual({ kind: "color", source: "colors.c", unknown: "keyword", derivation: "currentColor" });
  });

  it("a token with a mode has a value per combination; two used modes give the full product", async () => {
    const { doc, r } = await run(small({ colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" }, density: { compact: { base: "#222222", modes: { theme: { dark: "#333333" } } } } } } } }));
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const t = doc.tokens["colors.ink"];
    expect(t.value.hex).toBe("#111111");
    expect(t.values.map((v: R) => v.modes)).toEqual([
      { theme: "light", density: "cozy" }, { theme: "light", density: "compact" }, { theme: "dark", density: "cozy" }, { theme: "dark", density: "compact" },
    ]);
    expect(t.values.map((v: R) => v.value.hex)).toEqual(["#111111", "#222222", "#eeeeee", "#333333"]);
  });

  it("an on/off mode is valued false and true", async () => {
    const { doc, r } = await run({ format: 2, modes: { contrast: [true] }, colors: { ink: { base: "#111111", modes: { contrast: { true: "#000000" } } } } });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(doc.modes.contrast).toEqual({ values: [false, true], default: false });
    expect(doc.tokens["colors.ink"].values.map((v: R) => [v.modes, v.value.hex])).toEqual([[{ contrast: false }, "#111111"], [{ contrast: true }, "#000000"]]);
  });

  it("an alias keeps its path, each mode entry describes itself, and a literal in a mode carries no alias", async () => {
    const { doc } = await run(small({ colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, b: { base: { ref: "colors.ink" }, modes: { theme: { dark: "#abcdef" } } } } }));
    const b = doc.tokens["colors.b"];
    expect(b.alias).toBe("colors.ink");
    expect(b.values[0]).toMatchObject({ modes: { theme: "light" }, alias: "colors.ink" });
    expect(b.values[1].alias).toBeUndefined();
    expect(b.values[1].value.hex).toBe("#abcdef");
  });

  it("keys are the path as written: a camelCase path stays camel", async () => {
    const { doc } = await run(small());
    expect(Object.keys(doc.tokens)).toContain("colors.camelCase");
    expect(Object.keys(doc.tokens).some((k) => k.includes("camel-case"))).toBe(false);
  });

  it("$description and $extensions are printed when written", async () => {
    const { doc } = await run(small({ colors: { ink: { base: "#111111", $description: "Body text", $extensions: { "com.x": 1 } } } }));
    expect(doc.tokens["colors.ink"].$description).toBe("Body text");
    expect(doc.tokens["colors.ink"].$extensions).toEqual({ "com.x": 1 });
  });

  it("a value over { external } or { var } has no value, only unknown and its derivation, at the top and in a mode entry", async () => {
    const { doc, r } = await run(small({ external: { prefix: "host" }, colors: { ink: "#111111", ext: { external: "colors.brand" }, v: { var: "--mat-sys-bg" }, m: { base: "#111111", modes: { theme: { dark: { var: "--dark-bg" } } } } } }));
    for (const [path, kind] of [["colors.ext", "external"], ["colors.v", "var"]] as const) {
      const e = doc.tokens[path];
      expect(e.value).toBeUndefined();
      expect(e.unknown).toBe(kind);
      expect(e.derivation).toBeDefined();
      expect(r.messages.some((m) => m.path.startsWith(path))).toBe(true);
    }
    const dark = doc.tokens["colors.m"].values[1];
    expect(dark.value).toBeUndefined();
    expect(dark.unknown).toBe("var");
    expect(dark.derivation).toMatchObject({ var: "--dark-bg" });
  });

  it("a length is { value, unit }, a shadow field is a dimension, a time is { value, unit: ms }", async () => {
    const { doc } = await run(small({ layout: { gutters: { base: 16 } }, animation: { duration: { base: 200 } }, effects: { shadow: { card: { offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: { ref: "colors.plain" } } } } }));
    expect(doc.tokens["layout.gutters"].value).toEqual({ value: 16, unit: "px" });
    expect(doc.tokens["animation.duration"].value).toEqual({ value: 200, unit: "ms" });
    expect(doc.tokens["effects.shadow.card"].value[0].offsetY).toEqual({ value: 2, unit: "px" });
    expect(doc.tokens["effects.shadow.card"].value[0].color.hex).toBe("#336699");
  });

  it("an easing is four numbers or a string, a font family an array", async () => {
    const { doc } = await run(small({ animation: { easing: { a: "ease", b: "steps(4)", c: "cubic-bezier(0.2, 0, 0, 1)" } }, typography: { fontFamily: { base: "Inter, 'Foo Bar', sans-serif" } } }));
    expect(doc.tokens["animation.easing.a"].value).toEqual([0.25, 0.1, 0.25, 1]);
    expect(doc.tokens["animation.easing.b"].value).toBe("steps(4)");
    expect(doc.tokens["animation.easing.c"].value).toEqual([0.2, 0, 0, 1]);
    expect(doc.tokens["typography.fontFamily"].value).toEqual(["Inter", "Foo Bar", "sans-serif"]);
  });

  it("a gradient and a transition print their fields as values, with no internal kind wrappers", async () => {
    const { doc, r } = await run(small({
      effects: { gradient: { g: { type: "linear", stops: [{ color: { ref: "colors.plain" }, position: 0 }, { color: { ref: "colors.ink" }, position: 1 }] } } },
      animation: { transitions: { fade: { property: "all", duration: 200 } } },
    }));
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const g = doc.tokens["effects.gradient.g"].value[0];
    expect(g.type).toBe("linear");
    expect(g.stops[0].color.hex).toBe("#336699");
    expect(JSON.stringify(doc.tokens["effects.gradient.g"])).not.toContain('"kind":"string"');
    expect(doc.tokens["animation.transitions.fade"].value[0]).toEqual({ property: "all", duration: { value: 200, unit: "ms" } });
  });

  it("a derivation prints only with a non-literal node, literal leaves bare", async () => {
    const { doc } = await run(small({ colors: { plain: "#336699", soft: { ref: "colors.plain", modifiers: [{ alpha: 0.5 }] } } }));
    expect(doc.tokens["colors.plain"].derivation).toBeUndefined();
    expect(doc.tokens["colors.soft"].derivation).toEqual({ fn: "alpha", args: [{ ref: "colors.plain" }, 0.5] });
  });

  it("M1.T4.S7: a brand-mode brand is a value of the `brand` mode: in `modes`, and in the `values` of every token it changes; no file of its own", async () => {
    const { r, doc } = await run(small({ brands: { blue: { colors: { plain: "#112233" } }, red: { colors: { plain: "#aa1122" } } } }));
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(Object.keys(r.outputs["json"] ?? {})).toEqual(["theme.json"]);
    expect(doc.modes.brand).toEqual({ values: ["default", "blue", "red"], default: "default" });
    const plain = doc.tokens["colors.plain"];
    expect(plain.values.map((v: R) => v.modes)).toEqual([{ brand: "default" }, { brand: "blue" }, { brand: "red" }]);
    expect(plain.values[1].value).not.toEqual(plain.values[0].value);
    expect(doc.tokens["colors.camelCase"].values).toBeUndefined(); // no brand changes it
    expect(doc.tokens["colors.ink"].values.map((v: R) => v.modes)).toEqual([{ theme: "light" }, { theme: "dark" }]); // ink varies with theme only
  });

  it("an island prints scopes/<name>.json: what it changes, at the defaults and per mode (step 128c, Q780)", async () => {
    const t = small({ colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, alias: { ref: "colors.ink" }, plain: "#336699", camelCase: "#abcdef" }, brands: { blue: { route: "island", colors: { ink: { base: "#112244", modes: { theme: { dark: "#ccddff" } } } } } } });
    const r = await build(t, { prefix: "df", adapters: ["json"] } as never, { adapters: { json } });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const paths = Object.keys(r.outputs["json"] ?? {}).sort();
    expect(paths).toEqual(["scopes/blue.json", "theme.json"]);
    const island = JSON.parse(r.outputs["json"]!["scopes/blue.json"] as string) as R;
    expect([island.route, island.name, island.depth, island.version]).toEqual(["island", "blue", 1, 0]);
    // ink changes, alias reads it through var(): both are in the island's block; plain and camelCase are the theme's and are not here
    expect(Object.keys(island.tokens)).toEqual(["colors.ink", "colors.alias"]);
    expect(island.tokens["colors.ink"].values.map((v: R) => v.modes)).toEqual([{ theme: "light" }, { theme: "dark" }]);
    const theme = JSON.parse(r.outputs["json"]!["theme.json"] as string) as R;
    expect(island.tokens["colors.ink"].value).not.toEqual(theme.tokens["colors.ink"].value);
    expect(island.tokens["colors.ink"].values[1].value).not.toEqual(theme.tokens["colors.ink"].values[1].value);
    expect(Object.keys(theme.tokens)).toContain("colors.plain");
    expect(theme.scopes).toBeUndefined();
  });

  it("the worked example's island holds the golden island's tokens: the changed set of scopes/blue.css, nothing else", async () => {
    const worked = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const blue = (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;
    const r = await build(worked, { prefix: "df", themes: [{ name: "diffract", theme: worked }, { name: "blue", theme: blue, route: "island" }], adapters: ["json"] } as never, { adapters: { json }, theme: "diffract" });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const island = JSON.parse(r.outputs["json"]!["scopes/blue.json"] as string) as R;
    const css = readFileSync(golden("expected", "css-only", "scopes", "blue.css"), "utf8");
    const root = css.slice(css.indexOf('[data-df-brand="blue"] {'), css.indexOf("}", css.indexOf('[data-df-brand="blue"] {')));
    const want = [...root.matchAll(/^\s+--df-([\w-]+):/gm)].map((m) => m[1]!);
    expect(Object.keys(island.tokens).map((p) => p.replace(/^colors\./, "color.").replace(/^effects\.shadow/, "shadow").replace(/\./g, "-").toLowerCase())).toEqual(want); // the CSS variable of the path: the namespace replaces the domain (Q1013);
    // a token the island changes by a table keeps its values per mode, as the theme's file does
    expect(island.tokens["colors.accent.subtle"].values.map((v: R) => v.modes)).toEqual([{ theme: "light" }, { theme: "dark" }]);
  });

  it("imports core through ./adapter only, and no package but the DTCG adapter (which owns the value shapes, Q1116), in any import form", () => {
    const src = readFileSync("src/index.ts", "utf8"); // vitest runs in the package root
    const specs = [
      ...[...src.matchAll(/\bfrom\s*(["'])([^"']+)\1/g)].map((m) => m[2]),
      ...[...src.matchAll(/\bimport\s*(["'])([^"']+)\1/g)].map((m) => m[2]),
      ...[...src.matchAll(/\bimport\s*\(\s*(["'])([^"']+)\1/g)].map((m) => m[2]),
      ...[...src.matchAll(/\brequire\s*\(\s*(["'])([^"']+)\1/g)].map((m) => m[2]),
    ];
    expect(specs.length).toBeGreaterThan(0);
    expect(specs.every((x) => x === "@theme-registry/refract/adapter" || x === "@refractkit/dtcg")).toBe(true);
  });
});
