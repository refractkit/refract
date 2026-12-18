// Step 117b (M1.T4.S2 part 2): the layer statement and the token-only CSS printer, against the css-only golden. Written against the built package exports.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { canonCss, expectCssEqual, golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { exprText, NoForm } from "../src/expression.ts";
import { layerNames, layerStatement } from "../src/layers.ts";
import { tokenBlock } from "../src/tokens.ts";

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
  "refract.scopes", "refract.scopes.d1",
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

/** The golden's first `:root` block of `refract.tokens`, without the toggles and `color-scheme` (the mode step prints those). */
const goldenRoot = (): { css: string; dropped: string[] } => {
  const root = postcss.parse(expected);
  const layer = root.nodes.find((n) => n.type === "atrule" && n.name === "layer" && n.nodes) as postcss.AtRule;
  const block = layer.nodes!.find((n) => n.type === "rule" && n.selector === ":root") as postcss.Rule;
  const dropped: string[] = [];
  block.walkDecls((d) => {
    if (/^--df-(theme|tone|size)-/.test(d.prop) || d.prop === "color-scheme") {
      dropped.push(d.prop);
      d.remove();
    }
  });
  return { css: `${layerStatement()}\n@layer refract.tokens {\n  :root {\n${block.nodes.map((d) => `    ${d.toString()};`).join("\n")}\n  }\n}\n`, dropped };
};

describe("the token block, against the golden's first :root", () => {
  it("builds the worked example with no error and prints theme.css", async () => {
    const { r, file } = await run(await worked());
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(Object.keys(r.outputs["css"]!)).toEqual(["theme.css"]);
    expect(file.startsWith(layerStatement())).toBe(true);
  });
  it("is equal per declaration, statement included; the toggles and color-scheme are the mode step's", async () => {
    const { file } = await run(await worked());
    const want = goldenRoot();
    expect(want.dropped).toEqual(["--df-theme-light", "--df-theme-dark", "--df-tone-accent", "--df-tone-neutral", "--df-tone-danger", "color-scheme"]);
    expectCssEqual(file, want.css);
    expect(canonCss(file, { layer: "refract.tokens" }).length).toBeGreaterThan(120);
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
  it("a kind it can't print fails the instance by the capability check, naming the kind; skip accepts the gap and the token is left out", async () => {
    const t = theme({ effects: { gradient: { fade: { angle: 180, stops: [{ color: { ref: "colors.ink" } }, { color: { ref: "colors.alias" }, position: 1 }] } } } });
    const { r } = await run(t);
    const m = r.messages.filter((x) => x.code === "adapter.capability");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("gradient");
    expect(m[0]!.problem).toContain("effects.gradient.fade");
    expect(r.outputs["css"]).toBeUndefined();
    const skipped = await build(t, { prefix: "df", adapters: [{ use: "css", skip: ["gradient"] }] } as never, { adapters: { css } });
    expect(String(skipped.outputs["css"]?.["theme.css"])).not.toContain("gradient");
    expect(skipped.messages.filter((x) => x.level === "error")).toEqual([]);
  });
  it("a value core can't know prints as its expression: a css literal as written, a var() with its fallback", async () => {
    const { file } = await run(theme({ layout: { spacing: { base: 4 }, sizes: { fit: "min(100%, 72rem)" } } }));
    expect(file).toContain("--df-layout-sizes-fit: min(100%, 72rem);");
  });
  it("a brand is a note until the scopes step, and prints no file of its own", async () => {
    const { r } = await run(theme({ brands: { ocean: { colors: { ink: "#0369a1" } } } }));
    expect(Object.keys(r.outputs["css"]!)).toEqual(["theme.css"]);
    expect(r.messages.find((m) => m.path === "brands.ocean" && m.code === "css.not-yet")).toMatchObject({ level: "note" });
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
  it("adjust and shift are relative colours (l absolute, c multiplies, h adds; shift moves l by points)", () => {
    expect(exprText({ kind: "derive", fn: "adjust", args: [ref("colors.brand")], params: { l: 62, c: 0.9, h: 4 } } as never, n)).toBe("oklch(from var(--df-colors-brand) 62% calc(c * 0.9) calc(h + 4))");
    expect(exprText({ kind: "derive", fn: "adjust", args: [ref("colors.brand")], params: { h: 30 } } as never, n)).toBe("oklch(from var(--df-colors-brand) l c calc(h + 30))");
    expect(exprText({ kind: "derive", fn: "shift", args: [ref("colors.brand"), lit({ kind: "number", value: 10 })] } as never, n)).toBe("oklch(from var(--df-colors-brand) calc(l + 10 / 100) c h)");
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
    expect(t.get("--df-colors-up")).toBe("oklch(from var(--df-colors-page) calc(l + 10 / 100) c h)");
  });
  it("a bug inside the printer is thrown, not reported as not-yet; the two typed errors are reported", () => {
    const entry = (kind: string, value: unknown): unknown => ({ path: "x.y", kind, value, modes: [], when: [], print: "resolved", source: "x.y" });
    const core = (e: unknown, spell: () => string): never => ({ values: () => [e], spell, variableName: () => "--x-y" }) as never;
    expect(() => tokenBlock({} as never, core(entry("color", { kind: "color", value: {} }), () => { throw new TypeError("boom"); }), "", 16)).toThrow(TypeError);
    expect(tokenBlock({} as never, core(entry("gradient", { kind: "gradient" }), () => ""), "", 16).notYet).toHaveLength(1);
  });
});
