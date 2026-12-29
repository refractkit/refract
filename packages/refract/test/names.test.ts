import { describe, expect, it } from "vitest";
import * as n from "../src/core/names/index.js";
import { checkPrintedNames, toggleNames, tokenNames, type PrintedName } from "../src/core/build/hooks.js";
import type { Token } from "../src/core/model/types.js";
import * as adapter from "../src/adapter.js";
import { NAMESPACES } from "./var-name";

const df = { prefix: "df" };

describe("names (ADR 0010 decision 6)", () => {
  it("variableName spells each segment kebab (Q753)", () => {
    for (const [path, prefix, out] of [
      ["colors.brand.600", "df", "--df-colors-brand-600"],
      ["typography.fontSize", "df", "--df-typography-font-size"],
      ["colors.brand_600", "df", "--df-colors-brand_600"],
      ["colors.brand-complement.50", "hm", "--hm-colors-brand-complement-50"],
      ["typography.fontSize", "", "--typography-font-size"],
    ] as const) expect(n.variableName(path, { prefix })).toBe(out);
    expect(n.variableName("a.b")).toBe("--a-b");
  });
  it("variableName with the build's table: the namespace replaces the domain and kind key (Q1013); without a table, today's form", () => {
    const at = (path: string, prefix: string): string => n.variableName(path, { prefix, namespaces: NAMESPACES });
    for (const [path, prefix, out] of [
      ["colors.brand.600", "df", "--df-color-brand-600"],
      ["typography.fontFamily.body", "df", "--df-font-body"],
      ["typography.fontSize", "df", "--df-text"],
      ["typography.fontSize.px", "df", "--df-text-px"],
      ["layout.spacing.md", "df", "--df-spacing-md"],
      ["effects.zIndex.modal", "df", "--df-z-modal"],
      ["borders.offset.sm", "df", "--df-outline-offset-sm"],
      ["colors.brand.600", "", "--color-brand-600"],
    ] as const) expect(at(path, prefix), path).toBe(out);
    expect(n.pxSeedName("typography.fontSize", { prefix: "df", namespaces: NAMESPACES })).toBe("--df-text-px");
    expect(n.variableName("colors.brand.600", df)).toBe("--df-colors-brand-600");
    expect(n.variableName("typography.fontSize", df)).toBe("--df-typography-font-size");
    expect(n.variableName("typography.fontSize", { ...df, namespaces: {} })).toBe("--df-typography-font-size");
    expect(at("typography.transitions.x", "df"), "a slot with no namespace keeps its path").toBe("--df-typography-transitions-x");
  });
  it("toggleName spells mode and value kebab (Q753, Q760), like the attribute", () => {
    expect(n.toggleName("theme", "dark", df)).toBe("--df-theme-dark");
    expect(n.toggleName("contrast", "on", df)).toBe("--df-contrast-on");
    expect(n.toggleName("contrast", "off", df)).toBe("--df-contrast-off");
    expect(n.toggleName("highContrast", "on", df)).toBe("--df-high-contrast-on");
    expect(n.toggleName("theme", "highContrast", df)).toBe("--df-theme-high-contrast");
    expect(n.toggleName("theme", "dark")).toBe("--theme-dark");
    expect(n.modeAttributeName("highContrast", df)).toBe("data-df-high-contrast");
  });
  it("pxSeedName", () => {
    expect(n.pxSeedName("typography.fontSize", df)).toBe("--df-typography-font-size-px");
    expect(n.pxSeedName("typography.fontSize")).toBe("--typography-font-size-px");
  });
  it("component and mixin variables print kebab (Q740, Q753)", () => {
    expect(n.componentVarName("iconButton", "gapX", df)).toBe("--df-icon-button-gap-x");
    expect(n.componentVarName("iconButton", "gapX")).toBe("--icon-button-gap-x");
    expect(n.mixinVarName("focusRing", "ring", df)).toBe("--df-components-mixins-focus-ring-ring");
    expect(n.mixinVarName("focus", "ring")).toBe("--components-mixins-focus-ring");
  });
  it("partVarName (Q739: names inside the condition print kebab; an empty one throws)", () => {
    expect(n.partVarName("iconButton", "headerCell", "paddingInline", df)).toBe("--_df-icon-button-header-cell-padding-inline");
    expect(n.partVarName("iconButton", "headerCell", "paddingInline")).toBe("--_icon-button-header-cell-padding-inline");
    expect(n.partVarName("card", "root", "padding", { ...df, condition: "within sidebar.root" })).toBe("--_df-card-root-padding-within-sidebar-root");
    expect(n.partVarName("card", "root", "padding", { ...df, condition: "within iconButton.root" })).toBe("--_df-card-root-padding-within-icon-button-root");
    expect(n.partVarName("card", "root", "padding", { condition: "md" })).toBe("--_card-root-padding-md");
    expect(() => n.partVarName("card", "root", "padding", { condition: "..." })).toThrow();
  });
  it("className, anchorName (Q743), attributeName, keyframesName (kebab, Q753)", () => {
    expect(n.className("iconButton", df)).toBe("df-icon-button");
    expect(n.className("iconButton", { ...df, part: "root" })).toBe("df-icon-button");
    expect(n.className("iconButton", { ...df, part: "headerCell" })).toBe("df-icon-button-header-cell");
    expect(n.className("iconButton", { ...df, part: "$part" })).toBe("df-icon-button-$part");
    expect(n.className("iconButton", { part: "headerCell" })).toBe("icon-button-header-cell");
    expect(n.anchorName("iconButton", df)).toBe("df-icon-button");
    expect(n.anchorName("iconButton")).toBe("icon-button");
    expect(n.attributeName("iconButton", "kind", df)).toBe("data-df-icon-button-kind");
    expect(n.attributeName("iconButton", "tone")).toBe("data-icon-button-tone");
    expect(n.attributeName("iconButton", "iconSize", df)).toBe("data-df-icon-button-icon-size");
    expect(n.modeAttributeName("theme", df)).toBe("data-df-theme");
    expect(n.modeAttributeName("theme")).toBe("data-theme");
    expect(n.keyframesName("spin", df)).toBe("df-spin");
    expect(n.keyframesName("fadeIn", df)).toBe("df-fade-in");
    expect(n.keyframesName("spin")).toBe("spin");
  });
  it("kebab splits words like change-case (Q767): an acronym is one word, a digit stays, any script is lowered", () => {
    for (const [a, b] of [["URLBar", "url-bar"], ["HTMLParser", "html-parser"], ["size2Xl", "size2-xl"], ["fontSize", "font-size"], ["iconButton", "icon-button"], ["Icon-Button", "icon-button"], ["foo_Bar", "foo_bar"], ["h1", "h1"], ["Ünïcode", "ünïcode"], ["ÀBc", "à-bc"], ["éCole", "é-cole"], ["2xl", "2xl"], ["a11yFocus", "a11y-focus"]] as const) expect(n.kebab(a), a).toBe(b);
  });
  it("segments, kebab, camel, identifier (Q738)", () => {
    expect(n.segments("colors.brand.600")).toEqual(["colors", "brand", "600"]);
    expect(n.kebab("iconButton")).toBe("icon-button");
    for (const [a, b] of [["font-size", "fontSize"], ["brand-600", "brand_600"], ["1-5", "_1_5"], ["600", "_600"], ["15", "_15"], ["a_b", "a_b"], ["Brand", "Brand"]] as const) expect(n.camel(a)).toBe(b);
    expect(n.camel("1-5")).not.toBe(n.camel("15"));
    expect(n.identifier("colors.brand-complement.600")).toBe("colors.brandComplement._600");
  });
  it("the adapter entry exports every name but variableName and pxSeedName (core.variableName is the one speller of a token's variable, Q1023)", () => {
    expect(adapter).not.toHaveProperty("variableName");
    expect(adapter).not.toHaveProperty("pxSeedName");
    for (const k of Object.keys(n).filter((x) => x !== "variableName" && x !== "pxSeedName")) expect((adapter as Record<string, unknown>)[k], k).toBe((n as Record<string, unknown>)[k]);
  });
});

describe("the uniqueness pass (Q737)", () => {
  const tok = (...paths: string[]) => paths.map((path) => ({ path }) as unknown as Token);
  const run = (items: PrintedName[]) => checkPrintedNames(items, new Map());
  const item = (name: string, source: string, kind: PrintedName["kind"] = "token"): PrintedName => ({ name, source, kind });
  it("catches two paths printing the same, and names differing only by case", () => {
    const a = run(tokenNames(tok("a.b-c", "a.b.c"), "df"));
    expect(a.map((m) => m.code)).toEqual(["name.clash"]);
    expect(a[0]!.problem).toContain("a.b-c");
    expect(a[0]!.problem).toContain("a.b.c");
    const b = run(tokenNames(tok("colors.Brand", "colors.brand"), "df"));
    expect(b.map((m) => m.code)).toEqual(["name.clash"]);
    expect(b[0]!.problem).toContain("--df-colors-brand");
    expect(b[0]!.problem).toContain("--df-colors-brand");
  });
  it("a token named like a namespace is no clash (`colors.font.body` is `--df-color-font-body`); two paths under one namespace print one name and clash, naming both", () => {
    expect(run(tokenNames(tok("colors.font.body", "typography.fontFamily.body"), "df", NAMESPACES))).toEqual([]);
    expect(tokenNames(tok("colors.font.body"), "df", NAMESPACES)[0]!.name).toBe("--df-color-font-body");
    const m = run(tokenNames(tok("typography.fontFamily.weight", "typography.fontWeight"), "df", NAMESPACES));
    expect(m.map((x) => x.code)).toEqual(["name.clash"]);
    expect(m[0]!.problem).toContain("typography.fontFamily.weight");
    expect(m[0]!.problem).toContain("typography.fontWeight");
    expect(m[0]!.problem).toContain("--df-font-weight");
    // the two animation slots share `animate`, but a keyframes token prints no variable: no clash; two variable slots under one namespace do
    const kinded = [{ path: "animation.keyframes.spin", kind: "keyframes" }, { path: "animation.animations.spin", kind: "animation" }] as unknown as Token[];
    expect(run(tokenNames(kinded, "df", NAMESPACES, (k) => k === "keyframes"))).toEqual([]);
    const both = run(tokenNames(tok("animation.keyframes.spin", "animation.animations.spin"), "df", NAMESPACES));
    expect(both.map((x) => x.code)).toEqual(["name.clash"]);
    expect(both[0]!.problem).toContain("animation.keyframes.spin");
    expect(both[0]!.problem).toContain("animation.animations.spin");
  });
  it("catches iconButton beside icon-button (generated tokens too), and fooBar beside foo.bar (both print --df-a-foo-bar since Q753)", () => {
    expect(run(tokenNames(tok("a.iconButton", "a.icon-button"), "df")).map((m) => m.code)).toEqual(["name.clash"]);
    expect(run(tokenNames(tok("a.fooBar", "a.foo.bar"), "df")).map((m) => m.code)).toEqual(["name.clash"]);
    expect(run(tokenNames(tok("a.fooBar", "a.foo-bar.baz"), "df"))).toEqual([]);
    expect(run(tokenNames(tok("typography.fontSize"), "df"))).toEqual([]);
  });
  it("reads `_` as `-` in the printed name (Q754, Q763): brand_600 beside brand-600 and beside brand.600 clash", () => {
    expect(run(tokenNames(tok("colors.brand_600", "colors.brand-600"), "df")).map((x) => x.code)).toEqual(["name.clash"]);
    const m = run(tokenNames(tok("colors.brand_600", "colors.brand.600"), "df"));
    expect(m.map((x) => x.code)).toEqual(["name.clash"]);
    expect(m[0]!.fix).toContain("Sass treats `-` and `_` in a name as the same");
  });
  it("token against toggle, and against a component variable", () => {
    const modes = { colors: { order: 0, kind: "values", values: ["brand", "alt"], default: "brand" } } as never;
    const m = run([...tokenNames(tok("colors.brand"), "df"), ...toggleNames(modes, "df")]);
    expect(m.map((x) => x.code)).toEqual(["name.clash"]);
    expect(m[0]!.problem).toContain("--df-colors-brand");
    const v = run([item("--df-icon-button-gap-x", "icon-button.gapX"), ...tokenNames(tok("icon.button.gapX"), "df")]);
    expect(v.map((x) => x.code)).toEqual(["name.clash"]);
    expect(run([item("--df-a-b", "mixin", "mixin-var"), item("df-a", "x", "sequence-name")])).toEqual([]);
  });
  it("a group of three is named fully, each in its own spelling", () => {
    const m = run(tokenNames(tok("a.iconButton", "a.icon-button", "a.IconButton"), "df"));
    expect(m).toHaveLength(1);
    for (const s of ["a.iconButton", "a.icon-button", "a.IconButton", "--df-a-icon-button"]) expect(m[0]!.problem).toContain(s);
  });
});
