import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { rawThemeOf } from "../src/core/grammar/top";
import { CODES } from "../src/core/messages/codes";
import { buildContext } from "../src/core/model/context";
import type { ImpliedRegistry } from "../src/core/model/context";
import { referencesOf } from "../src/core/model/refs";
import { impliedRegistry } from "../src/core/model/registry";
import { buildTokens, tokenSlotsOf } from "../src/core/model/tokens";
import type { Expr, Override, Token } from "../src/core/model/types";
import { defineSubsystem, token } from "../src/core/subsystem";
import { checkShape } from "../src/core/schema/index";
import { RawTheme, RawThemeJson, SUBSYSTEMS } from "../src/subsystems/index";

// The reference examples import their helpers from the package's published name: here that is this package's source.
vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const MODES = { theme: ["light", "dark"], tone: ["neutral", "danger", "warning"] };
/** Builds the tokens of a theme; `modes` is the written registry (default: theme and tone), `implied` the S10 seam passed to buildContext. */
function build(theme: R, o: { modes?: R | false; implied?: ImpliedRegistry; grammar?: typeof RawTheme } = {}) {
  const raw = { format: 2, ...(o.modes === false ? {} : { modes: o.modes ?? MODES }), ...theme } as never;
  const { context, messages } = buildContext(raw, o.implied);
  expect(messages, "the context builds clean").toEqual([]);
  return buildTokens(raw, context, { grammar: o.grammar ?? RawTheme, units: {} });
}
const byPath = (tokens: readonly Token[]): Record<string, Token> => Object.fromEntries(tokens.map((t) => [t.path, t]));
const codes = (r: { messages: { code: string }[] }) => r.messages.map((m) => m.code);
const lit = (kind: string, value: unknown, unit?: string, from?: "string"): Expr => ({ kind: "literal", value: { kind, value, ...(unit && { unit }), ...(from && { from }) } as never });
const cellText = (o: Override): string => {
  const c = o.condition;
  const parts = Object.entries(c.mode ?? {}).map(([k, v]) => `${k}=${v}`);
  if (c.at) parts.push(`at:${Object.entries(c.at).map(([k, v]) => `${k}:${v}`).join("/")}`);
  if (c.container) parts.push("container");
  return parts.join("+");
};
/** An Expr as one line: a literal `kind:value`, `ref path`, `fn(args)`, `struct kind[layers]`, opaque `css(text)`. */
const show = (e: Expr): string => {
  switch (e.kind) {
    case "literal": {
      const v = e.value as { kind: string; value?: unknown; unit?: string; text?: string };
      return v.kind === "css" ? `css(${v.text})` : `${v.kind}:${String(v.value)}${v.unit ?? ""}`;
    }
    case "ref": return `ref ${e.path}`;
    case "derive": return `${e.fn}(${e.args.map(show).join(", ")}${e.params ? ` ${JSON.stringify(e.params)}` : ""})`;
    case "struct": return `struct ${e.valueKind}[${e.layers.length}]`;
    case "external": return `external ${e.name}`;
    default: return e.kind;
  }
};
const cells = (t: Token | undefined): string[] => (t?.overrides ?? []).map(cellText);

// ---- 89a: the walk, child paths, values

describe("the walk finds token slots by the grammar", () => {
  it("makes a token per slot key, with the slot's kind", () => {
    const r = build({
      colors: { brand: "#0a5" },
      layout: { spacing: { base: 4 } },
      typography: { fontWeight: { bold: 700 } },
      effects: { shadow: { md: [{ offsetY: 2, blur: 4, color: "#000" }] } },
    });
    expect(r.messages).toEqual([]);
    const t = byPath(r.tokens);
    expect(Object.keys(t)).toEqual(["colors.brand", "layout.spacing", "typography.fontWeight.bold", "effects.shadow.md"]);
    expect(Object.values(t).map((x) => x.kind)).toEqual(["color", "length", "fontWeight", "shadow"]);
    expect(t["colors.brand"]!.source).toBe("colors.brand");
  });
  it("skips what is not a token slot (a setting, mixins, a component)", () => {
    const r = build({ colors: { brand: "#0a5", mixins: { solid: { css: { color: "red" } } } }, typography: { fontFaces: {} }, components: { button: { css: { color: "red" } } } });
    expect(r.tokens.map((t) => t.path)).toEqual(["colors.brand"]);
  });
  it("names no domain: a subsystem the grammar is composed with is walked the same", () => {
    const widgets = defineSubsystem({ key: "widgets", schema: { "*": token("number") } });
    const grammar = rawThemeOf("ts", [...SUBSYSTEMS, widgets]);
    const r = build({ widgets: { depth: 3 } }, { grammar: grammar as never });
    expect(r.tokens).toEqual([{ path: "widgets.depth", kind: "number", value: lit("number", 3), overrides: [], source: "widgets.depth", rawPath: "widgets.depth" }]);
    expect(tokenSlotsOf({ widgets: { depth: 3 } }, grammar).map((s) => `${s.domain}.${s.key}`)).toEqual(["widgets.depth"]);
  });
  it("walks the JSON grammar too, and reads the alias string as a reference", () => {
    const r = build({ colors: { brand: "#0a5", link: "{colors.brand}" } }, { grammar: RawThemeJson as never });
    expect(byPath(r.tokens)["colors.link"]!.value).toEqual({ kind: "ref", path: "colors.brand" });
  });
});

describe("child paths and extras", () => {
  it("children beside base are tokens at child paths, an extra such as on too", () => {
    const r = build({ colors: { brand: { base: "#0a5", hover: "#094", on: "#fff", pressed: { base: "#083", live: true } } } });
    expect(r.messages).toEqual([]);
    const t = byPath(r.tokens);
    expect(Object.keys(t)).toEqual(["colors.brand", "colors.brand.hover", "colors.brand.pressed", "colors.brand.on"]);
    expect(t["colors.brand.hover"]!.value).toEqual(lit("color", "#094"));
    expect(t["colors.brand.on"]!.source).toBe("colors.brand.on");
    expect(t["colors.brand.pressed"]!.live).toBe(true);
    expect(t["colors.brand"]!.live).toBeUndefined();
  });
  it("a token with children only has no token of its own", () => {
    const r = build({ colors: { action: { primary: "#111", secondary: "#222" } } });
    expect(r.tokens.map((t) => t.path)).toEqual(["colors.action.primary", "colors.action.secondary"]);
  });
  it("an extra and a child with one name is an error naming both", () => {
    // one object cannot hold the key twice: a key spelt with a dot, as a program-built theme might write it, meets the extra
    const r = build({ colors: { brand: { base: "#0a5", on: "#fff" }, "brand.on": "#111" } });
    expect(codes(r)).toEqual(["name.clash"]);
    const m = r.messages[0]!;
    expect(m.path).toBe('colors["brand.on"]');
    expect(m.sources).toEqual([{ path: "colors.brand.on" }]);
    expect(m.problem).toContain("as the key");
    expect(m.problem).toContain("as an extra of colors.brand");
  });
  it("the same path from a child and a key spelt with a dot is the same error", () => {
    const r = build({ colors: { brand: { base: "#0a5", hover: "#094" }, "brand.hover": "#111" } });
    expect(codes(r)).toEqual(["name.clash"]);
    expect(r.messages[0]!.sources).toEqual([{ path: "colors.brand.hover" }]);
    expect(r.messages[0]!.problem).toContain("as a child of colors.brand");
  });
});

describe("each Expr kind comes from its value form", () => {
  const colour = (v: unknown) => byPath(build({ colors: { x: v } }).tokens)["colors.x"]!.value;
  it("a literal: a colour string, a length string, a number is px whatever the rem slot's unit (F15; the unit is how it prints)", () => {
    expect(colour("#0a5")).toEqual(lit("color", "#0a5"));
    const l = (v: unknown, unit?: string) => byPath(build({ layout: { spacing: { m: v, ...(unit && { unit }) } } }).tokens)["layout.spacing.m"]!.value;
    expect(l("1.5rem")).toEqual(lit("length", 1.5, "rem", "string")); // Q632: a length from a string prints as written
    expect(l(16)).toEqual(lit("length", 16, "px"));
    expect(l("0")).toEqual(lit("length", 0, "px", "string"));
    expect(l("auto")).toEqual(lit("string", "auto"));
    expect(l("min(100%, 72rem)")).toEqual({ kind: "literal", value: { kind: "css", text: "min(100%, 72rem)" } }); // opaque CSS text (Q593)
    const withUnit = byPath(build({ layout: { spacing: { unit: "rem", base: 1, md: 2 } } }).tokens);
    expect(withUnit["layout.spacing"]!.value).toEqual(lit("length", 1, "px"));
    expect(withUnit["layout.spacing.md"]!.value).toEqual(lit("length", 2, "px"));
  });
  it("{ ref } and the JSON alias are a ref; { literal } is a literal", () => {
    expect(colour({ ref: "colors.brand" })).toEqual({ kind: "ref", path: "colors.brand" });
    expect(colour({ literal: "{not a ref}" })).toEqual(lit("color", "{not a ref}"));
  });
  it("a derivation is a derive with its operands as Expr, one per modifier, the previous one first", () => {
    expect(colour({ ref: "colors.brand", modifiers: [{ alpha: 0.5 }, { shift: -10 }] })).toEqual({
      kind: "derive",
      fn: "shift",
      args: [{ kind: "derive", fn: "alpha", args: [{ kind: "ref", path: "colors.brand" }, lit("number", 0.5)] }, lit("number", -10)],
    });
    expect(colour({ ref: "colors.brand", modifiers: [{ adjust: { l: 60, c: 0.1 } }] })).toEqual({ kind: "derive", fn: "adjust", args: [{ kind: "ref", path: "colors.brand" }], params: { l: 60, c: 0.1 } });
    expect(colour({ ref: "colors.brand", modifiers: [{ contrast: { candidates: [{ ref: "colors.white" }, "#111"], method: "apca" } }] })).toEqual({
      kind: "derive",
      fn: "contrast",
      args: [{ kind: "ref", path: "colors.brand" }, { kind: "ref", path: "colors.white" }, lit("color", "#111")],
      params: { method: "apca" },
    });
    expect(colour({ ref: "colors.a", modifiers: [{ add: { ref: "colors.b", modifiers: [{ multiply: 2 }] } }] })).toMatchObject({
      fn: "add",
      args: [{ kind: "ref" }, { kind: "derive", fn: "multiply" }],
    });
  });
  it("a join is a derive named join over its parts; external and var are their own kinds", () => {
    const text = (t: string): Expr => ({ kind: "literal", value: { kind: "css", text: t } });
    expect(colour({ join: ["rgb(", { ref: "colors.r" }, ")"] })).toEqual({ kind: "derive", fn: "join", args: [text("rgb("), { kind: "ref", path: "colors.r" }, text(")")] });
    expect(colour({ join: ["a", { join: ["b", { ref: "colors.r" }] }, "c"] })).toEqual({ kind: "derive", fn: "join", args: [text("a"), text("b"), { kind: "ref", path: "colors.r" }, text("c")] }); // nested joins flatten
    expect(colour({ external: "colors.parent" })).toEqual({ kind: "external", name: "colors.parent" });
    expect(colour({ var: "--brand", fallback: "#0a5" })).toEqual({ kind: "var", name: "--brand", fallback: lit("color", "#0a5") });
  });
  it("a structured value (a shadow layer, a list of them, a gradient) is a struct of layers of Expr fields", () => {
    const layer = { offsetY: 2, blur: 4, color: { ref: "colors.ink" } };
    const one = byPath(build({ effects: { shadow: { md: layer, lg: [layer, { ...layer, offsetY: 8 }], none: "none" } } }).tokens);
    const fields = { offsetY: lit("number", 2), blur: lit("number", 4), color: { kind: "ref", path: "colors.ink" } };
    expect(one["effects.shadow.md"]!.value).toEqual({ kind: "struct", valueKind: "shadow", layers: [fields] });
    expect((one["effects.shadow.lg"]!.value as unknown as { layers: unknown[] }).layers).toHaveLength(2);
    expect(one["effects.shadow.none"]!.value).toEqual(lit("string", "none"));
    const g = byPath(build({ effects: { gradient: { fade: { angle: 180, stops: [{ color: "#fff" }, { color: "#000", position: 1 }] } } } }).tokens)["effects.gradient.fade"]!.value;
    expect(g).toMatchObject({ kind: "struct", valueKind: "gradient", layers: [{ angle: lit("number", 180), stops: { kind: "struct", layers: [{ color: lit("string", "#fff") }, { color: lit("string", "#000"), position: lit("number", 1) }] } }] });
  });
  it("a number or { step } in a token with a palette is a reference to that palette's step", () => {
    const r = byPath(build({ colors: { accent: { palette: "violet", base: 400, hover: { step: "750a" }, subtle: [100, 900] } } }).tokens);
    expect(r["colors.accent"]!.value).toEqual({ kind: "ref", path: "colors.violet.400" });
    expect(r["colors.accent.hover"]!.value).toEqual({ kind: "ref", path: "colors.violet.750a" });
    expect(r["colors.accent.subtle"]!.value).toEqual({ kind: "ref", path: "colors.violet.100" });
    expect(r["colors.accent.subtle"]!.overrides[0]!.value).toEqual({ kind: "ref", path: "colors.violet.900" });
  });
});

describe("generators are recorded, never expanded", () => {
  it("scale, ladder, harmony and fluid stay on the token as written; a ladder seed is the token's value", () => {
    const r = byPath(
      build({
        layout: { spacing: { base: 4, scale: { sm: 2, md: 4 }, fluid: { to: "md", base: 5 } } },
        colors: { brand: { ladder: "#6d28d9", harmony: "complement", live: true }, sky: { base: "#0ea5e9", ladder: { curve: "linear" } } },
      }).tokens,
    );
    expect(r["layout.spacing"]!.generators).toEqual([
      { key: "scale", data: { sm: 2, md: 4 }, source: "layout.spacing.scale" },
      { key: "fluid", data: { to: "md", base: 5 }, source: "layout.spacing.fluid" },
    ]);
    expect(Object.keys(r)).toEqual(["layout.spacing", "colors.brand", "colors.sky"]); // nothing placed
    expect(r["colors.brand"]).toMatchObject({ value: lit("color", "#6d28d9"), live: true });
    expect(r["colors.brand"]!.generators!.map((g) => g.key)).toEqual(["ladder", "harmony"]);
    expect(r["colors.sky"]!.value).toEqual(lit("color", "#0ea5e9"));
    expect(r["colors.sky"]!.generators).toEqual([{ key: "ladder", data: { curve: "linear" }, source: "colors.sky.ladder" }]);
  });
  it("a generator with nothing to grow from is an error", () => {
    expect(codes(build({ layout: { spacing: { scale: { sm: 2 } } } }))).toEqual(["build.token-base-missing"]);
  });
});

// ---- 89b: mode tables, the pair, mode-first entries, token when

describe("mode tables", () => {
  it("a single mode: one override per listed value; an unlisted value takes the base", () => {
    const r = build({ colors: { fill: { base: "#475569", modes: { tone: { danger: "#dc2626", warning: "#d97706" } } } } });
    expect(r.messages).toEqual([]);
    const t = byPath(r.tokens)["colors.fill"]!;
    expect(t.value).toEqual(lit("color", "#475569"));
    expect(t.overrides).toEqual([
      { condition: { mode: { tone: "danger" } }, value: lit("color", "#dc2626"), source: "colors.fill.modes.tone.danger" },
      { condition: { mode: { tone: "warning" } }, value: lit("color", "#d97706"), source: "colors.fill.modes.tone.warning" },
    ]); // `neutral` is in the registry and not listed: no override
  });
  it("a nested table is a combination: the entry's own value, and each nested cell with both modes", () => {
    const r = build({
      colors: {
        fill: {
          base: "#2563eb",
          modes: {
            tone: { danger: "#dc2626" },
            theme: { dark: { base: "#60a5fa", modes: { tone: { danger: "#f87171" } } } },
          },
        },
      },
    });
    expect(r.messages).toEqual([]);
    const t = byPath(r.tokens)["colors.fill"]!;
    expect(cells(t)).toEqual(["tone=danger", "theme=dark", "theme=dark+tone=danger"]);
    expect(t.overrides[2]).toMatchObject({ condition: { mode: { theme: "dark", tone: "danger" } }, source: "colors.fill.modes.theme.dark.modes.tone.danger" });
  });
  it("an on/off mode's value is true", () => {
    const r = build({ layout: { gutters: { base: 16, modes: { dense: { true: 8 } } } } }, { modes: { dense: [true] } });
    expect(r.messages).toEqual([]);
    expect(byPath(r.tokens)["layout.gutters"]!.overrides[0]).toMatchObject({ condition: { mode: { dense: true } }, value: lit("length", 8, "px") });
  });
  it("a value the mode does not have is an error naming the table, with the nearest value", () => {
    const r = build({ colors: { fill: { base: "#475569", modes: { tone: { dangr: "#dc2626", warning: "#d97706" } } } } });
    expect(codes(r)).toEqual(["build.mode-value-unknown"]);
    expect(r.messages[0]).toMatchObject({ path: "colors.fill.modes.tone.dangr" });
    expect(r.messages[0]!.problem).toContain("colors.fill.modes.tone");
    expect(r.messages[0]!.fix).toContain('did you mean "danger"');
    expect(cells(byPath(r.tokens)["colors.fill"])).toEqual(["tone=warning"]); // the rest still builds
  });
  it("a mode the registry lacks is an error; the implied registry (the S10 seam) declares it", () => {
    const raw = { layout: { spacing: { base: 4, modes: { density: { compact: 3 } } } } };
    const without = build(raw);
    expect(codes(without)).toEqual(["build.mode-unknown"]);
    expect(without.messages[0]!.fix).toContain("modes: { density:");
    expect(without.messages[0]!.fix).not.toMatch(/M1\.|S10|buildContext/);
    const withImplied = build(raw, { implied: { modes: { density: ["default", "compact"] } } });
    expect(withImplied.messages).toEqual([]);
    expect(cells(byPath(withImplied.tokens)["layout.spacing"])).toEqual(["density=compact"]);
  });
  it("a table naming an on/off mode's value other than true is an error", () => {
    expect(codes(build({ layout: { gutters: { base: 16, modes: { dense: { yes: 8 } } } } }, { modes: { dense: [true] } }))).toEqual(["build.mode-value-unknown"]);
  });
  it("a mode nested under itself is an error", () => {
    const r = build({ colors: { fill: { base: "#111", modes: { tone: { danger: { base: "#a00", modes: { tone: { warning: "#b00" } } } } } } } });
    expect(codes(r)).toEqual(["build.token-cell-twice"]);
  });
  it("a theme with no modes and no conditions has no overrides (R-CORE-6)", () => {
    const r = build({ colors: { brand: { base: "#0a5", hover: "#094" }, ink: "#111" }, layout: { spacing: { base: 4, md: 8 } }, effects: { shadow: { md: { offsetY: 1, blur: 2, color: "#000" } } } }, { modes: false });
    expect(r.messages).toEqual([]);
    expect(r.tokens.length).toBe(6);
    for (const t of r.tokens) expect(t.overrides, t.path).toEqual([]);
  });
});

describe("the light/dark pair", () => {
  it("[light, dark] is the base and a theme=dark override, on a token, a child and as a base beside children", () => {
    const r = build({ colors: { surface: ["#fff", "#111"], panel: { base: ["#eee", "#222"], raised: ["#fff", "#333"] } } });
    expect(r.messages).toEqual([]);
    const t = byPath(r.tokens);
    expect(t["colors.surface"]!.value).toEqual(lit("color", "#fff"));
    expect(t["colors.surface"]!.overrides).toEqual([{ condition: { mode: { theme: "dark" } }, value: lit("color", "#111"), source: "colors.surface" }]);
    expect(cells(t["colors.panel"])).toEqual(["theme=dark"]);
    expect(t["colors.panel"]!.overrides[0]!.source).toBe("colors.panel.base");
    expect(cells(t["colors.panel.raised"])).toEqual(["theme=dark"]);
  });
  it("targets the mode that declares scheme, whatever its name and values", () => {
    const r = build({ colors: { surface: ["#fff", "#111"] } }, { modes: { appearance: { values: ["day", "night"], scheme: { day: "light", night: "dark" } } } });
    expect(r.messages).toEqual([]);
    expect(byPath(r.tokens)["colors.surface"]!.overrides[0]!.condition).toEqual({ mode: { appearance: "night" } });
  });
  it("a pair in a mode entry or a breakpoint holds the two values under it", () => {
    const r = build({ colors: { border: { base: "#d4d4d8", modes: { tone: { danger: ["#a00", "#f55"] } }, at: { md: ["#ccc", "#555"] } } } });
    expect(r.messages).toEqual([]);
    expect(cells(byPath(r.tokens)["colors.border"])).toEqual(["at:min:md", "tone=danger", "theme=dark+at:min:md", "theme=dark+tone=danger"]);
  });
  it("a pair with no theme mode is an error naming the pair", () => {
    const r = build({ colors: { surface: ["#fff", "#111"] } }, { modes: { tone: ["neutral", "danger"] } });
    expect(codes(r)).toEqual(["build.token-pair"]);
    expect(r.messages[0]).toMatchObject({ path: "colors.surface" });
    expect(r.messages[0]!.problem).toContain('["#fff", "#111"]');
    expect(r.messages[0]!.fix).toContain('modes: { theme: ["light", "dark"] }');
    expect(r.messages[0]!.fix).not.toMatch(/M1\.|S10|buildContext/);
  });
  it("a pair where the theme mode has no light and dark value is an error naming the pair", () => {
    const r = build({ colors: { surface: ["#fff", "#111"] } }, { modes: { theme: { values: ["day", "dusk"], scheme: { day: "light", dusk: "light" } } } });
    expect(codes(r)).toEqual(["build.token-pair"]);
    expect(r.messages[0]!.problem).toContain('["#fff", "#111"]');
  });
  it("a pair under the theme mode's own entry is an error", () => {
    expect(codes(build({ colors: { surface: { base: "#fff", modes: { theme: { dark: ["#111", "#000"] } } } } }))).toEqual(["build.token-pair"]);
  });
  it("an explicit value for a dark-scheme value wins over the pair (Q594)", () => {
    const r = build({ colors: { surface: { base: ["#fff", "#111"], modes: { theme: { dark: "#000" } } } } });
    expect(r.messages).toEqual([]);
    expect(byPath(r.tokens)["colors.surface"]!.overrides.map((o) => [cellText(o), show(o.value)])).toEqual([["theme=dark", "color:#000"]]);
  });
  it("the second value goes to every theme value whose scheme is dark, the first to the light ones (Q594)", () => {
    const modes = { theme: { values: ["light", "dim", "dark"], scheme: { light: "light", dim: "dark", dark: "dark" } } };
    const r = build({ colors: { surface: ["#fff", "#111"] } }, { modes });
    expect(r.messages).toEqual([]);
    expect(byPath(r.tokens)["colors.surface"]!.overrides.map((o) => [cellText(o), show(o.value)])).toEqual([["theme=dim", "color:#111"], ["theme=dark", "color:#111"]]);
  });
});

describe("the pair rule of two modes (ADR 0003 decision 3)", () => {
  const two = (extra: R = {}) => ({ colors: { fill: { base: "#2563eb", modes: { tone: { danger: "#dc2626" }, theme: { dark: { base: "#60a5fa", ...extra } } } } } });
  it("two modes with entries and no combination is an error naming the pair and both entries", () => {
    const r = build(two());
    expect(codes(r)).toEqual(["build.token-combination"]);
    expect(r.messages[0]).toMatchObject({ path: "colors.fill", sources: [{ path: "colors.fill.modes.tone.danger" }, { path: "colors.fill.modes.theme.dark.base" }] });
    expect(r.messages[0]!.problem).toContain("tone danger");
    expect(r.messages[0]!.problem).toContain("theme dark");
  });
  it("written once, under either mode, it passes", () => {
    expect(build(two({ modes: { tone: { danger: "#f87171" } } })).messages).toEqual([]);
    const other = build({ colors: { fill: { base: "#2563eb", modes: { tone: { danger: { base: "#dc2626", modes: { theme: { dark: "#f87171" } } } }, theme: { dark: "#60a5fa" } } } } });
    expect(other.messages).toEqual([]);
    expect(cells(byPath(other.tokens)["colors.fill"])).toEqual(["tone=danger", "theme=dark+tone=danger", "theme=dark"]);
  });
  it("written under both is an error naming both places", () => {
    const r = build({
      colors: { fill: { base: "#111", modes: { tone: { danger: { base: "#a00", modes: { theme: { dark: "#f87171" } } } }, theme: { dark: { base: "#60a5fa", modes: { tone: { danger: "#f55" } } } } } } },
    });
    expect(codes(r)).toEqual(["build.token-cell-twice"]);
    expect(r.messages[0]!.sources).toEqual([{ path: "colors.fill.modes.tone.danger.modes.theme.dark" }]);
  });
  it("each missing pair is its own error; modes with no shared cell are not paired", () => {
    const r = build({ colors: { fill: { base: "#111", modes: { tone: { danger: "#a00", warning: "#b00" }, theme: { dark: "#222" } } } } });
    expect(codes(r)).toEqual(["build.token-combination", "build.token-combination"]);
    expect(build({ colors: { fill: { base: "#111", modes: { tone: { danger: "#a00", warning: "#b00" } } } } }).messages).toEqual([]);
  });
});

describe("mode-first entries (Q236)", () => {
  const group = (modes: R, hover: unknown = "#222") => ({ colors: { fill: { base: "#111", hover, modes } } });
  it("a mode entry that carries children spreads into each child's own table", () => {
    const r = build(group({ tone: { danger: { base: "#a00", hover: "#b00" } } }));
    expect(r.messages).toEqual([]);
    const t = byPath(r.tokens);
    expect(t["colors.fill"]!.overrides).toMatchObject([{ condition: { mode: { tone: "danger" } }, value: lit("color", "#a00") }]);
    expect(t["colors.fill.hover"]!.overrides).toEqual([{ condition: { mode: { tone: "danger" } }, value: lit("color", "#b00"), source: "colors.fill.modes.tone.danger.hover" }]);
  });
  it("spreads through nested combinations, and a child entry in its own form", () => {
    const r = build(group({ theme: { dark: { base: "#eee", hover: { base: "#ddd", at: { md: "#ccc" } }, modes: { tone: { danger: { base: "#f55", hover: "#f77" } } } } }, tone: { danger: "#a00" } }));
    expect(r.messages).toEqual([]);
    expect(cells(byPath(r.tokens)["colors.fill.hover"]).sort()).toEqual(["theme=dark", "theme=dark+at:min:md", "theme=dark+tone=danger"]);
  });
  it("a value set for one mode value in both places is an error naming both paths", () => {
    const r = build(group({ tone: { danger: { base: "#a00", hover: "#b00" } } }, { base: "#222", modes: { tone: { danger: "#c00" } } }));
    expect(codes(r)).toEqual(["build.token-cell-twice"]);
    expect(r.messages[0]).toMatchObject({ path: "colors.fill.modes.tone.danger.hover", sources: [{ path: "colors.fill.hover.modes.tone.danger" }] });
  });
  it("a child only the mode adds is an error naming both paths: a mode never adds a token", () => {
    const r = build(group({ tone: { danger: { base: "#a00", active: "#900" } } }));
    expect(codes(r)).toEqual(["build.token-mode-adds"]);
    expect(r.messages[0]).toMatchObject({ path: "colors.fill.modes.tone.danger.active", sources: [{ path: "colors.fill.active" }] });
  });
  it("an extra such as on spreads like a child", () => {
    const r = build({ colors: { fill: { base: "#111", on: "#fff", modes: { tone: { danger: { base: "#a00", on: "#eee" } } } } } });
    expect(r.messages).toEqual([]);
    expect(cells(byPath(r.tokens)["colors.fill.on"])).toEqual(["tone=danger"]);
  });
  it("a token without that extra says the same", () => {
    const r = build({ colors: { fill: { base: "#111", modes: { tone: { danger: { base: "#a00", on: "#fff" } } } } } });
    expect(codes(r)).toEqual(["build.token-mode-adds"]);
  });
});

describe("a mode entry's generator data", () => {
  it("is recorded on the override; an entry with only generator data takes the token's base", () => {
    const r = build({ colors: { brand: { base: "#6d28d9", ladder: true, modes: { tone: { danger: { base: "#b91c1c", ladder: { anchor: 500 } }, warning: { ladder: { anchor: 400 } } } } } } });
    expect(r.messages).toEqual([]);
    const o = byPath(r.tokens)["colors.brand"]!.overrides;
    expect(o[0]!.generators).toEqual([{ key: "ladder", data: { anchor: 500 }, source: "colors.brand.modes.tone.danger.ladder" }]);
    expect(o[1]).toMatchObject({ value: lit("color", "#6d28d9"), generators: [{ key: "ladder" }] });
  });
});

describe("a token's when, at and containers", () => {
  it("at and container entries are overrides; at map keys are breakpoints", () => {
    const r = build({ layout: { gutters: { base: 16, at: { md: 24 }, when: [{ if: { at: { max: "sm" } }, value: 8 }, { if: { container: { card: "md" } }, value: 12 }] } } });
    expect(r.messages).toEqual([]);
    const o = byPath(r.tokens)["layout.gutters"]!.overrides;
    expect(o.map((x) => x.condition)).toEqual([{ at: { min: "md" } }, { at: { max: "sm" } }, { container: { card: { min: "md" } } }]);
    expect(o.map((x) => x.source)).toEqual(["layout.gutters.at.md", "layout.gutters.when[0]", "layout.gutters.when[1]"]);
    expect(o[0]!.value).toEqual(lit("length", 24, "px"));
  });
  it("a breakpoint inside a mode entry is under that mode", () => {
    const r = build({ colors: { ink: { base: "#111", modes: { theme: { dark: { base: "#eee", when: [{ if: { at: "md" }, value: "#fff" }] } } } } } });
    expect(cells(byPath(r.tokens)["colors.ink"])).toEqual(["theme=dark", "theme=dark+at:min:md"]);
  });
  it("any other condition (a state, aria, a mode) in a token's when is an error", () => {
    for (const c of [{ state: "hover" }, { aria: "pressed" }, { mode: { theme: "dark" } }, { env: "print" }]) {
      const r = build({ colors: { ink: { base: "#111", when: [{ if: c, value: "#222" }] } } });
      expect(codes(r), JSON.stringify(c)).toEqual(["condition.place"]);
      expect(r.messages[0]!.path).toBe(`colors.ink.when[0].if.${Object.keys(c)[0]}`);
      expect(byPath(r.tokens)["colors.ink"]!.overrides).toEqual([]);
    }
  });
  it("a malformed condition is an error with its path", () => {
    const r = build({ colors: { ink: { base: "#111", when: [{ if: { at: {} }, value: "#222" }] } } });
    expect(r.messages.length).toBe(1);
    expect(r.messages[0]!.path).toBe("colors.ink.when[0].if.at");
  });
});

describe("the codes this step adds are registered", () => {
  it("every code the builder emits is in the registry", () => {
    for (const c of ["build.mode-unknown", "build.token-base-missing", "build.token-cell-twice", "build.token-combination", "build.token-mode-adds", "build.token-pair", "build.mode-value-unknown", "condition.place", "name.clash"])
      expect(CODES, c).toHaveProperty([c]);
  });
});

// ---- the reference examples

const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
const FOLDERS = ["colors", "modes", "typography", "layout", "borders", "effects", "animation"];
/** The implied registry of S10, for the examples that write a table on a mode the theme does not declare. */
const impliedOf = (raw: R): ImpliedRegistry => impliedRegistry(raw as never, { grammar: RawTheme }).implied;
/**
 * One fact per file, about what the example shows: a token path and kind, its value, each override's combination and value
 * (`theme=dark+tone=danger=ref colors.x`, `at:min:md=...`), and the generators it writes (key and data). Chosen per file: a token with
 * overrides, else a derivation, a structured value, a generator, an opaque `css` literal. Files about plain values alone (the
 * `01-plain-values` ones, `colors/01`, `typography/03`) assert the value only.
 */
const FACTS: Record<string, [path: string, kind: string, value: string, cells: string, generators: string]> = {
  "colors/01-one-palette.ts": ["colors.brand", "color", "color:#6d28d9", "", "ladder:\"#6d28d9\""],
  "colors/02-several-palettes.ts": ["colors.brand", "color", "color:#6d28d9", "", "ladder:\"#6d28d9\""],
  "colors/03-light-dark.ts": ["colors.surface", "color", "color:#ffffff", "theme=dark=color:#111827", ""],
  "colors/04-roles.ts": ["colors.accent.text", "color", "ref colors.violet.700", "theme=dark=ref colors.violet.300", ""],
  "colors/05-functions.ts": ["colors.overlay", "color", "alpha(ref colors.gray.950, number:0.5)", "", ""],
  "colors/06-ladder-control.ts": ["colors.brand", "color", "color:#6d28d9", "", "ladder:{\"labels\":[100,300,500,700,900]}"],
  "colors/07-harmony.ts": ["colors.brand", "color", "color:#0d9488", "", "ladder:\"#0d9488\" harmony:\"complement\""],
  "colors/08-live.ts": ["colors.accent.glow", "color", "alpha(ref colors.brand, number:0.3)", "", ""],
  "colors/09-mode-tables.ts": ["colors.border", "color", "ref colors.gray.200", "theme=dark=ref colors.gray.700", ""],
  "colors/10-brands.ts": ["colors.brand", "color", "color:#6d28d9", "", "ladder:\"#6d28d9\""],
  "colors/11-beast-mode.ts": ["colors.neutral", "color", "color:oklch(52% 0.012 280)", "theme=dark=color:oklch(52% 0.012 280)", "ladder:{\"at\":{\"50\":{\"l\":98,\"c\":0.5},\"100\":{\"l\":95.5,\"c\":0.6},\"950\":{\"l\":14,\"c\":1}}}"],
  "modes/01-a-dark-value.ts": ["colors.surface", "color", "color:#ffffff", "theme=dark=color:#0e1117", ""],
  "modes/02-a-third-theme-value.ts": ["colors.surface", "color", "color:#ffffff", "theme=dark=color:#0e1117, theme=dim=color:#1c2230", ""],
  "modes/03-a-second-mode.ts": ["colors.fill", "color", "color:#475569", "tone=danger=color:#dc2626, tone=warning=color:#d97706", ""],
  "modes/04-combinations.ts": ["colors.fill", "color", "ref colors.accent", "tone=danger=ref colors.danger, tone=warning=ref colors.warning, theme=dark=ref colors.accentSoft, theme=dark+tone=danger=ref colors.dangerSoft, theme=dark+tone=warning=ref colors.warningSoft", ""],
  "modes/05-on-and-off-modes.ts": ["layout.gutters", "length", "length:16px", "dense=true=length:8px", ""],
  "modes/06-typos.ts": ["colors.fill", "color", "color:#475569", "tone=danger=color:#dc2626, tone=warning=color:#d97706", ""],
  "modes/07-binding-to-the-os.ts": ["colors.surface", "color", "color:#ffffff", "theme=dark=color:#0e1117", ""],
  "modes/08-a-mode-on-a-part.ts": ["layout.spacing", "length", "length:4px", "density=compact=length:3px", "scale:{\"sm\":2,\"md\":4,\"lg\":6}"],
  "modes/09-sets.ts": ["colors.surface", "color", "color:#ffffff", "theme=dark=color:#0e1117", ""],
  "modes/10-mode-utilities.ts": ["colors.surface", "color", "color:#ffffff", "theme=dark=color:#0e1117", ""],
  "modes/11-the-toggle-and-first-paint.ts": ["colors.surface", "color", "color:#ffffff", "theme=dark=color:#0e1117", ""],
  "modes/12-beast-mode.ts": ["colors.surface", "color", "color:#ffffff", "theme=dark=color:#0e1117, theme=dim=color:#1c2230", ""],
  "typography/01-one-scale.ts": ["typography.fontSize", "length", "length:16px", "", "scale:\"major-third\""],
  "typography/02-type-tokens.ts": ["typography.fontSize", "length", "length:16px", "", "scale:\"major-third\""],
  "typography/03-font-faces.ts": ["typography.fontFamily.sans", "fontFamily", "var", "", ""],
  "typography/04-units.ts": ["typography.fontSize", "length", "length:16px", "", "scale:\"major-third\""],
  "typography/05-scale-forms.ts": ["typography.fontSize", "length", "length:16px", "", "scale:{\"curve\":\"modular\",\"ratio\":1.2,\"steps\":[\"2xs\",\"xs\",\"sm\",\"md\",\"lg\",\"xl\",\"2xl\",\"3xl\",\"4xl\"],\"anchor\":\"md\",\"precision\":0}"],
  "typography/06-roles.ts": ["typography.fontSize", "length", "length:16px", "", "scale:\"major-third\""],
  "typography/07-mode-tables.ts": ["typography.fontSize", "length", "length:16px", "density=compact=length:14px", "scale:\"major-third\""],
  "typography/08-responsive.ts": ["typography.fontSize.display", "length", "ref typography.fontSize.xl", "at:min:md=ref typography.fontSize.2xl, at:min:lg=length:48px", ""],
  "typography/09-live.ts": ["typography.fontSize", "length", "length:16px", "", "scale:\"major-third\""],
  "typography/10-fluid.ts": ["typography.fontSize", "length", "length:16px", "", "scale:\"major-third\" fluid:{\"to\":\"xl\",\"base\":20,\"ratio\":\"perfect-fourth\"}"],
  "typography/11-mixins.ts": ["typography.fontSize", "length", "length:16px", "", "scale:\"major-third\""],
  "typography/12-brands.ts": ["typography.fontSize", "length", "length:16px", "", "scale:\"major-third\""],
  "typography/13-beast-mode.ts": ["typography.fontSize", "length", "length:16px", "density=compact=length:14px", "scale:{\"curve\":\"modular\",\"ratio\":\"major-third\",\"steps\":[\"2xs\",\"xs\",\"sm\",\"md\",\"lg\",\"xl\",\"2xl\",\"3xl\",\"4xl\"],\"anchor\":\"md\",\"precision\":0} fluid:{\"to\":\"lg\",\"base\":18}"],
  "layout/01-plain-values.ts": ["layout.spacing.md", "length", "length:16px", "", ""],
  "layout/02-one-spacing-scale.ts": ["layout.spacing", "length", "length:4px", "", "scale:{\"xs\":1,\"sm\":2,\"md\":4,\"lg\":6,\"xl\":8,\"2xl\":12}"],
  "layout/03-layout-tokens.ts": ["layout.spacing", "length", "length:4px", "", "scale:{\"xs\":1,\"sm\":2,\"md\":4,\"lg\":6,\"xl\":8,\"2xl\":12}"],
  "layout/04-units.ts": ["layout.spacing", "length", "length:4px", "", "scale:{\"xs\":1,\"sm\":2,\"md\":4,\"lg\":6,\"xl\":8,\"2xl\":12}"],
  "layout/05-roles.ts": ["layout.spacing", "length", "length:4px", "", "scale:{\"xs\":1,\"sm\":2,\"md\":4,\"lg\":6,\"xl\":8,\"2xl\":12}"],
  "layout/06-scale-forms.ts": ["layout.spacing", "length", "length:4px", "", "scale:{\"curve\":\"multiples\",\"factors\":{\"2xs\":0.5,\"xs\":1,\"sm\":2,\"md\":4,\"lg\":6,\"xl\":8,\"2xl\":12,\"3xl\":16}}"],
  "layout/07-mode-tables.ts": ["layout.spacing", "length", "length:4px", "density=compact=length:3px", "scale:{\"xs\":1,\"sm\":2,\"md\":4,\"lg\":6,\"xl\":8,\"2xl\":12}"],
  "layout/08-responsive.ts": ["layout.gutters", "length", "length:16px", "at:min:md=length:24px", ""],
  "layout/09-live.ts": ["layout.spacing", "length", "length:4px", "", "scale:{\"xs\":1,\"sm\":2,\"md\":4,\"lg\":6,\"xl\":8,\"2xl\":12}"],
  "layout/10-container.ts": ["layout.sizes.wide", "length", "length:1360px", "", ""],
  "layout/11-columns.ts": ["layout.gutters.lg", "length", "length:24px", "", ""],
  "layout/12-stacks-and-grids.ts": ["layout.spacing", "length", "length:4px", "", "scale:{\"xs\":1,\"sm\":2,\"md\":4,\"lg\":6,\"xl\":8,\"2xl\":12}"],
  "layout/13-brands.ts": ["layout.spacing", "length", "length:4px", "", "scale:{\"xs\":1,\"sm\":2,\"md\":4,\"lg\":6,\"xl\":8,\"2xl\":12}"],
  "layout/15-scale-pin.ts": ["layout.spacing", "length", "length:4px", "density=compact=length:2px", "scale:{\"curve\":\"multiples\",\"factors\":{\"xs\":1,\"sm\":2,\"md\":4,\"lg\":6,\"xl\":8},\"at\":{\"md\":14}}"],
  "layout/14-beast-mode.ts": ["layout.spacing", "length", "length:4px", "density=compact=length:3px", "scale:{\"curve\":\"multiples\",\"factors\":{\"2xs\":0.5,\"xs\":1,\"sm\":2,\"md\":4,\"lg\":6,\"xl\":8,\"2xl\":12,\"3xl\":16}} fluid:{\"to\":\"lg\",\"base\":5}"],
  "borders/01-plain-values.ts": ["borders.radius.xl", "length", "length:1.5rem", "", ""],
  "borders/02-border-tokens.ts": ["borders.radius.circle", "length", "length:50%", "", ""],
  "borders/03-radius-scale.ts": ["borders.width", "length", "length:1px", "", "scale:{\"thick\":2,\"heavy\":4}"],
  "borders/04-roles.ts": ["borders.width", "length", "length:1px", "", "scale:{\"thick\":2,\"heavy\":4}"],
  "borders/05-mode-tables.ts": ["borders.radius.card", "length", "ref borders.radius.lg", "density=compact=ref borders.radius.md", ""],
  "borders/06-mode-tables-on-a-group.ts": ["borders.radius", "length", "length:4px", "density=compact=length:3px", "scale:{\"sm\":1,\"md\":2,\"lg\":4,\"xl\":6}"],
  "borders/07-registered-mode.ts": ["borders.radius.control", "length", "ref borders.radius.md", "size=sm=ref borders.radius.sm, size=lg=ref borders.radius.lg", ""],
  "borders/08-responsive.ts": ["borders.radius.card", "length", "ref borders.radius.md", "at:min:md=ref borders.radius.lg, at:min:lg=ref borders.radius.xl", ""],
  "borders/09-narrow-ranges.ts": ["borders.radius.field", "length", "ref borders.radius.md", "at:max:md=ref borders.radius.sm", ""],
  "borders/10-border-mixins.ts": ["colors.gray", "color", "color:#6b7280", "", "ladder:\"#6b7280\""],
  "borders/11-mixins-reach-markup.ts": ["colors.gray", "color", "color:#6b7280", "", "ladder:\"#6b7280\""],
  "borders/12-outlines-and-focus.ts": ["colors.brand", "color", "color:#6d28d9", "", "ladder:\"#6d28d9\""],
  "borders/13-more-contrast.ts": ["colors.gray", "color", "color:#6b7280", "", "ladder:\"#6b7280\""],
  "borders/14-derived-lengths.ts": ["borders.radius.card-inner", "length", "join(css(calc(), ref borders.radius.card, css( - ), ref borders.width, css()))", "", ""],
  "borders/15-brands.ts": ["colors.gray", "color", "color:#6b7280", "", "ladder:\"#6b7280\""],
  "borders/16-beast-mode.ts": ["colors.border", "color", "ref colors.gray.300", "theme=dark=ref colors.gray.600", ""],
  "effects/01-plain-values.ts": ["effects.zIndex.modal", "integer", "number:100", "", ""],
  "effects/02-one-shadow.ts": ["effects.shadow", "shadow", "struct shadow[1]", "", ""],
  "effects/03-shadow-scale.ts": ["effects.shadow.sm", "shadow", "struct shadow[1]", "", ""],
  "effects/04-alpha-palette.ts": ["colors.shadow.soft", "color", "alpha(ref colors.ink, number:0.08)", "", ""],
  "effects/05-roles.ts": ["colors.shadow.soft", "color", "alpha(ref colors.ink, number:0.08)", "", ""],
  "effects/06-dark-pair.ts": ["colors.shadow.soft", "color", "alpha(ref colors.ink, number:0.08)", "theme=dark=alpha(ref colors.black, number:0.24)", ""],
  "effects/07-theme-table.ts": ["colors.shadow.soft", "color", "alpha(ref colors.ink, number:0.08)", "theme=dark=alpha(ref colors.black, number:0.24)", ""],
  "effects/08-contrast-mode.ts": ["effects.shadow.md", "shadow", "struct shadow[2]", "contrast=more=struct shadow[2]", ""],
  "effects/09-blur.ts": ["effects.blur", "length", "length:4px", "", "scale:{\"sm\":1,\"md\":2,\"lg\":4}"],
  "effects/10-scales.ts": ["effects.opacity", "opacity", "number:0.8", "", "scale:{\"strong\":1,\"muted\":0.75,\"faint\":0.5}"],
  "effects/11-gradients.ts": ["effects.gradient.brand", "gradient", "struct gradient[1]", "", ""],
  "effects/12-effects-mixins.ts": ["colors.shadow.soft", "color", "alpha(ref colors.ink, number:0.08)", "", ""],
  "effects/13-text-and-drop-shadows.ts": ["effects.shadow.edge", "shadow", "struct shadow[1]", "", ""],
  "effects/14-brands.ts": ["colors.shadow.soft", "color", "alpha(ref colors.ink, number:0.08)", "", ""],
  "effects/15-beast-mode.ts": ["colors.shadow.soft", "color", "alpha(ref colors.ink, number:0.08)", "theme=dark=alpha(ref colors.black, number:0.24)", ""],
  "animation/01-plain-values.ts": ["animation.duration.slow", "time", "number:320", "", ""],
  "animation/02-easings.ts": ["animation.easing.standard", "easing", "css(cubic-bezier(0.2, 0, 0, 1))", "", ""],
  "animation/03-delays-and-roles.ts": ["animation.duration.enter", "time", "ref animation.duration", "", ""],
  "animation/04-duration-scale.ts": ["animation.duration", "time", "number:200", "", "scale:{\"fast\":0.6,\"slow\":1.6,\"slower\":2.4}"],
  "animation/05-keyframes.ts": ["animation.keyframes.fade-in", "keyframes", "struct keyframes[2]", "", ""],
  "animation/06-animations.ts": ["animation.animations.fade-in", "animation", "struct animation[1]", "", ""],
  "animation/07-transitions.ts": ["animation.transitions.fade", "transition", "struct transition[1]", "", ""],
  "animation/08-reduced-motion.ts": ["animation.animations.fade-in", "animation", "struct animation[1]", "", ""],
  "animation/09-bound-mode.ts": ["animation.duration", "time", "number:200", "motion=reduced=number:50", ""],
  "animation/10-brands.ts": ["animation.animations.fade-in", "animation", "struct animation[1]", "", ""],
  "animation/11-beast-mode.ts": ["animation.duration.enter", "time", "ref animation.duration", "motion=reduced=number:50", ""],
};
const found = existsSync(EXAMPLES) ? FOLDERS.flatMap((d) => readdirSync(path.join(EXAMPLES, d)).filter((f) => f.endsWith(".ts")).sort().map((f) => `${d}/${f}`)) : [];

describe.skipIf(!existsSync(EXAMPLES))("the reference examples build the token set they describe", () => {
  it("finds every example in the seven folders and has a fact for each", () => {
    expect(found.length).toBe(93);
    expect([...found].sort()).toEqual(Object.keys(FACTS).sort());
  });
  for (const file of found) {
    it(file, async () => {
      const [tokenPath, kind, value, expectedCells, generators] = FACTS[file]!;
      const raw = (await import(/* @vite-ignore */ path.join(EXAMPLES, file))).default as R;
      const { context, messages: contextMessages } = buildContext(raw as never, impliedOf(raw));
      expect(contextMessages, JSON.stringify(contextMessages)).toEqual([]);
      const r = buildTokens(raw as never, context, { grammar: RawTheme, units: {} });
      // the one note of these themes: the breakpoints a fluid range defaulted to
      expect(r.messages.filter((m) => m.code !== "value.fluid-range"), JSON.stringify(r.messages)).toEqual([]);
      const t = byPath(r.tokens)[tokenPath];
      expect(t, `${tokenPath} is a token`).toBeDefined();
      expect(t!.kind).toBe(kind);
      expect(show(t!.value)).toBe(value);
      expect(t!.overrides.map((o) => `${cellText(o)}=${show(o.value)}`).join(", ")).toBe(expectedCells);
      expect((t!.generators ?? []).map((g) => `${g.key}:${JSON.stringify(g.data)}`).join(" ")).toBe(generators);
      expect(new Set(r.tokens.map((x) => x.path)).size).toBe(r.tokens.length);
    });
  }
  it("modes/06-typos: the example builds clean, and the typo its comment describes gives the documented error naming the entry", async () => {
    const raw = structuredClone((await import(/* @vite-ignore */ path.join(EXAMPLES, "modes/06-typos.ts"))).default) as R;
    raw["colors"]["fill"]["modes"]["tone"] = { dangr: raw["colors"]["fill"]["modes"]["tone"]["danger"], warning: "#d97706" };
    const { context } = buildContext(raw as never, impliedOf(raw));
    const r = buildTokens(raw as never, context, { grammar: RawTheme, units: {} });
    expect(codes(r)).toEqual(["build.mode-value-unknown"]);
    expect(r.messages[0]).toMatchObject({ path: "colors.fill.modes.tone.dangr" });
    expect(r.messages[0]!.problem).toContain("modes.tone");
  });
});

// ---- 89b: the review fixes (Q592 to Q594)

describe("89b: fluid on a ref, winners, css, structs, links, descriptions, grouping", () => {
  it.skipIf(!existsSync(EXAMPLES))("fluid on a { ref } is the line between its two references, and the other end is found by the raw walk (layout/08)", async () => {
    const raw = (await import(/* @vite-ignore */ path.join(EXAMPLES, "layout/08-responsive.ts"))).default as R;
    const { context } = buildContext(raw as never);
    const r = buildTokens(raw as never, context, { grammar: RawTheme, units: {} });
    const gap = r.tokens.find((t) => t.value.kind === "fluid");
    expect(gap?.value).toEqual({ kind: "fluid", small: { kind: "ref", path: "layout.spacing.md" }, large: { kind: "ref", path: "layout.spacing.2xl" }, from: 480, to: 1280 });
    expect(gap!.generators).toBeUndefined();
    expect(referencesOf(raw as never, RawTheme).some((x) => x.kind === "token" && x.target.startsWith("layout.spacing"))).toBe(true);
  });
  it("a mode cell beats a top-level at: no error beside tone.danger (Q592)", () => {
    const r = build({ colors: { fill: { base: "#111", at: { md: "#222" }, modes: { tone: { danger: "#f00" } } } } });
    expect(codes(r)).toEqual([]);
  });
  it("a mode written only at a width plus another mode needs the combination (Q592)", () => {
    const bp = { breakpoints: { sm: 600, md: 900, lg: 1200 } };
    const r = build({ ...bp, colors: { fill: { base: "#111", modes: { tone: { danger: "#f00" } }, when: [{ if: { at: "md" }, value: "#222" }] } } });
    expect(codes(r)).toEqual([]); // the top-level width is beaten by the mode: no combination needed
    const r2 = build({ ...bp, colors: { fill: { base: "#111", modes: { tone: { danger: "#f00" }, theme: { dark: { at: { md: "#333" } } } } } } });
    expect(codes(r2)).toEqual(["build.token-combination"]); // dark written only at md, plus danger: the pair needs (dark, danger)
  });
  it("two widths that overlap with neither inside the other are a tie", () => {
    const r = build({ breakpoints: { sm: 600, md: 900, lg: 1200, xl: 1500 }, colors: { fill: { base: "#111", when: [{ if: { at: { min: "sm", max: "lg" } }, value: "#222" }, { if: { at: { min: "md", max: "xl" } }, value: "#333" }] } } });
    expect(codes(r)).toEqual(["build.token-width-tie"]);
  });
  it("two entries for the same range written two ways are a tie (step 295)", () => {
    const bp = { breakpoints: { sm: 600, md: 900, lg: 1200 } };
    const r = build({ ...bp, colors: { fill: { base: "#111", when: [{ if: { at: { only: "md" } }, value: "#222" }, { if: { at: { min: "md", max: "lg" } }, value: "#333" }] } } });
    expect(codes(r)).toEqual(["build.token-width-tie"]);
    const m = r.messages.find((x) => x.code === "build.token-width-tie")!;
    expect(m.problem).toContain("the same range");
    // a range inside another is still not a tie; two different ranges are not either
    const ok = build({ ...bp, colors: { fill: { base: "#111", when: [{ if: { at: { only: "md" } }, value: "#222" }, { if: { at: { min: "sm", max: "lg" } }, value: "#333" }] } } });
    expect(codes(ok)).toEqual([]);
  });
  it("css text is an opaque css literal, and a length token may hold it", () => {
    const r = build({ layout: { sizes: { fit: "min(100%, 72rem)", fluid: "clamp(1rem, 2vw, 2rem)" } } });
    expect(byPath(r.tokens)["layout.sizes.fit"]!.value).toEqual({ kind: "literal", value: { kind: "css", text: "min(100%, 72rem)" } });
    expect(byPath(r.tokens)["layout.sizes.fit"]!.kind).toBe("length");
  });
  it("a pair copies the generators to every cell it spreads to", () => {
    const r = build({ colors: { brand: { base: ["#06c", "#6af"], ladder: "#06c" } } });
    const t = byPath(r.tokens)["colors.brand"]!;
    expect(t.generators?.map((g) => g.key)).toEqual(["ladder"]);
    expect(t.overrides.map((o) => o.generators?.map((g) => g.key))).toEqual([["ladder"]]);
  });
  it("$description and $extensions are carried on the token, a child and an extra", () => {
    const r = build({ colors: { brand: { base: "#06c", $description: "main", $extensions: { x: 1 }, hover: { base: "#05b", $description: "h" } } } });
    const t = byPath(r.tokens);
    expect(t["colors.brand"]).toMatchObject({ description: "main", extensions: { x: 1 } });
    expect(t["colors.brand.hover"]).toMatchObject({ description: "h" });
  });
  it.skipIf(!existsSync(EXAMPLES))("an animation names its keyframes by a ref to the keyframes token", async () => {
    const raw = (await import(/* @vite-ignore */ path.join(EXAMPLES, "animation/06-animations.ts"))).default as R;
    const { context } = buildContext(raw as never);
    const r = buildTokens(raw as never, context, { grammar: RawTheme, units: {} });
    const a = byPath(r.tokens)["animation.animations.fade-in"]!;
    expect(a.value).toMatchObject({ kind: "struct", valueKind: "animation" });
    expect(JSON.stringify(a.value)).toContain('"path":"animation.keyframes.fade-in"');
    expect(referencesOf(raw as never, RawTheme).some((x) => x.target === "animation.keyframes.fade-in")).toBe(true);
  });
  it.skipIf(!existsSync(EXAMPLES))("struct sub-kinds are named and the keyframe selector is data", async () => {
    const raw = (await import(/* @vite-ignore */ path.join(EXAMPLES, "animation/05-keyframes.ts"))).default as R;
    const { context } = buildContext(raw as never);
    const k = byPath(buildTokens(raw as never, context, { grammar: RawTheme, units: {} }).tokens)["animation.keyframes.fade-in"]!.value as unknown as { layers: Record<string, Expr>[] };
    expect(k.layers[0]!["selector"]).toEqual(lit("string", "from"));
    expect(k.layers[0]!["declarations"]).toMatchObject({ kind: "struct", valueKind: "keyframes.stop" });
  });
  it("a value no token takes is reported, not built (a local, a step without a palette)", () => {
    expect(codes(build({ colors: { x: { local: "a" } } }))).toEqual(["value.local-place"]);
    const r = build({ colors: { x: { step: 500 } } });
    expect(r.messages.length).toBe(1);
    expect(r.tokens.map((t) => t.path)).toEqual([]);
  });
  it("the grammar takes a mode table on a group of named steps with no base (Q1379); a group with no children still needs a base, with a fix (ADR 0003 decision 3)", () => {
    const steps = { format: 2, modes: MODES, colors: { group: { modes: { theme: { dark: { a: "#000" } } }, a: "#fff" } } };
    expect(checkShape(RawTheme, steps)).toEqual([]);
    const empty = { format: 2, modes: MODES, colors: { group: { modes: { theme: { dark: { a: "#000" } } } } } };
    expect(checkShape(RawTheme, empty).some((x) => x.code === "shape.wrong-form" && x.path.includes("modes") && /base/.test(x.fix ?? ""))).toBe(true);
  });
  it("messages carry no step ids and name the condition", () => {
    const r = build({ colors: { s: { base: "#fff", modes: { theme: { dark: "#000" } }, when: [] }, t: { base: ["#fff", "#000"], modes: { theme: { dark: ["#1", "#2"] } } } } });
    for (const m of r.messages) expect(`${m.problem} ${m.fix}`).not.toMatch(/\b[MS]\d|M1\./);
  });
});
