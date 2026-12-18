import { describe, expect, it } from "vitest";
import * as n from "../src/core/names/index.js";
import { checkPrintedNames, toggleNames, tokenNames, type PrintedName } from "../src/core/build/hooks.js";
import type { Token } from "../src/core/model/types.js";
import * as adapter from "../src/adapter.js";

const df = { prefix: "df" };

describe("names (ADR 0010 decision 6)", () => {
  it("variableName keeps each segment's case", () => {
    for (const [path, prefix, out] of [
      ["colors.brand.600", "df", "--df-colors-brand-600"],
      ["typography.fontSize", "df", "--df-typography-fontSize"],
      ["colors.brand-complement.50", "hm", "--hm-colors-brand-complement-50"],
      ["typography.fontSize", "", "--typography-fontSize"],
    ] as const) expect(n.variableName(path, { prefix })).toBe(out);
    expect(n.variableName("a.b")).toBe("--a-b");
  });
  it("toggleName keeps mode and value as written (Q742); the attribute is kebab", () => {
    expect(n.toggleName("theme", "dark", df)).toBe("--df-theme-dark");
    expect(n.toggleName("contrast", "on", df)).toBe("--df-contrast-on");
    expect(n.toggleName("contrast", "off", df)).toBe("--df-contrast-off");
    expect(n.toggleName("highContrast", "on", df)).toBe("--df-highContrast-on");
    expect(n.toggleName("theme", "dark")).toBe("--theme-dark");
    expect(n.modeAttributeName("highContrast", df)).toBe("data-df-high-contrast");
  });
  it("pxSeedName", () => {
    expect(n.pxSeedName("typography.fontSize", df)).toBe("--df-typography-fontSize-px");
    expect(n.pxSeedName("typography.fontSize")).toBe("--typography-fontSize-px");
  });
  it("component and mixin variables (Q740: the mixin prints kebab)", () => {
    expect(n.componentVarName("iconButton", "gapX", df)).toBe("--df-icon-button-gapX");
    expect(n.componentVarName("iconButton", "gapX")).toBe("--icon-button-gapX");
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
  it("className, anchorName (Q743), attributeName, keyframesName (Q741)", () => {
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
    expect(n.keyframesName("fadeIn", df)).toBe("df-fadeIn");
    expect(n.keyframesName("spin")).toBe("spin");
  });
  it("segments, kebab, camel, identifier (Q738)", () => {
    expect(n.segments("colors.brand.600")).toEqual(["colors", "brand", "600"]);
    expect(n.kebab("iconButton")).toBe("icon-button");
    for (const [a, b] of [["font-size", "fontSize"], ["brand-600", "brand_600"], ["1-5", "_1_5"], ["600", "_600"], ["15", "_15"], ["a_b", "a_b"], ["Brand", "Brand"]] as const) expect(n.camel(a)).toBe(b);
    expect(n.camel("1-5")).not.toBe(n.camel("15"));
    expect(n.identifier("colors.brand-complement.600")).toBe("colors.brandComplement._600");
  });
  it("the adapter entry exports every name", () => {
    for (const k of Object.keys(n)) expect((adapter as Record<string, unknown>)[k], k).toBe((n as Record<string, unknown>)[k]);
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
    expect(b[0]!.problem).toContain("--df-colors-Brand");
    expect(b[0]!.problem).toContain("--df-colors-brand");
  });
  it("catches iconButton beside icon-button (generated tokens too), not fooBar beside foo.bar", () => {
    expect(run(tokenNames(tok("a.iconButton", "a.icon-button"), "df")).map((m) => m.code)).toEqual(["name.clash"]);
    expect(run(tokenNames(tok("a.fooBar", "a.foo.bar"), "df"))).toEqual([]);
    expect(run(tokenNames(tok("typography.fontSize"), "df"))).toEqual([]);
  });
  it("token against toggle, and against a component variable", () => {
    const modes = { colors: { order: 0, kind: "values", values: ["brand", "alt"], default: "brand" } } as never;
    const m = run([...tokenNames(tok("colors.brand"), "df"), ...toggleNames(modes, "df")]);
    expect(m.map((x) => x.code)).toEqual(["name.clash"]);
    expect(m[0]!.problem).toContain("--df-colors-brand");
    const v = run([item("--df-icon-button-gapX", "icon-button.gapX"), ...tokenNames(tok("icon.button.gapX"), "df")]);
    expect(v.map((x) => x.code)).toEqual(["name.clash"]);
    expect(run([item("--df-a-b", "mixin", "mixin-var"), item("df-a", "x", "sequence-name")])).toEqual([]);
  });
  it("a group of three is named fully, each in its own spelling", () => {
    const m = run(tokenNames(tok("a.iconButton", "a.icon-button", "a.Icon-Button"), "df"));
    expect(m).toHaveLength(1);
    for (const s of ["a.iconButton", "a.icon-button", "a.Icon-Button", "--df-a-iconButton", "--df-a-icon-button", "--df-a-Icon-Button"]) expect(m[0]!.problem).toContain(s);
  });
});
