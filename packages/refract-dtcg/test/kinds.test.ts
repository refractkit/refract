// Step 205 (M1.T7.S12): the kinds ADR 0008 maps to DTCG types and back: time, easing, transition, gradient, stroke style, the typography and border composites, and `fromDTCGValue`.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { dtcg, fromDTCGValue } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R) => {
  const r = await build({ format: 2, ...theme }, { prefix: "df", adapters: [{ use: "dtcg", profile: true }] } as never, { adapters: { dtcg } });
  const files = (r.outputs["dtcg"] ?? {}) as Record<string, string>;
  const tokens = JSON.parse(files["dtcg/base.tokens.json"] ?? "{}") as R;
  const left = r.messages.filter((m) => m.code === "dtcg.left-out").map((m) => [m.path, /\((.*)\)$/.exec(m.problem)![1]]);
  return { r, files, tokens, left };
};
// a token with no `$type` has its group's (DTCG 2025.10 group type inheritance, which the adapter uses since step 251)
const tokensOf = (doc: R, prefix = "", inherited: unknown = doc["$type"]): Record<string, R> =>
  Object.fromEntries(Object.entries(doc).flatMap(([k, v]) => (k.startsWith("$") && k !== "$root" ? [] : "$value" in v ? [[`${prefix}${k === "$root" ? "" : k}`.replace(/\.$/, ""), v["$type"] === undefined && inherited !== undefined ? { $type: inherited, ...v } : v]] : Object.entries(tokensOf(v, `${prefix}${k}.`, v["$type"] ?? inherited)))));
const at = async (theme: R): Promise<{ all: Record<string, R>; left: string[][] }> => {
  const x = await run(theme);
  return { all: tokensOf(x.tokens), left: x.left as string[][] };
};
const base: R = { colors: { a: "#336699", b: "#99aa00" } };
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;

describe("time and easing", () => {
  it("a time is a duration in ms (the model holds ms: `0.2s` is 200), a cubic-bezier and a curve keyword are cubicBezier, steps() and linear() are left out", async () => {
    const { all, left } = await at({ ...base, animation: { duration: { base: "0.2s", fast: 100 }, delay: 0, easing: { base: "cubic-bezier(0.2, 0, 0, 1)", out: "ease-out", steps: "steps(4)", stops: "linear(0, 0.5, 1)" } } });
    expect(all["animation.duration"]).toMatchObject({ $type: "duration", $value: { value: 200, unit: "ms" } });
    expect(all["animation.duration.fast"]).toMatchObject({ $type: "duration", $value: { value: 100, unit: "ms" } });
    expect(all["animation.delay"]).toMatchObject({ $type: "duration", $value: { value: 0, unit: "ms" } });
    expect(all["animation.easing"]).toMatchObject({ $type: "cubicBezier", $value: [0.2, 0, 0, 1] });
    expect(all["animation.easing.out"]).toMatchObject({ $type: "cubicBezier", $value: [0, 0, 0.58, 1] });
    expect(left).toEqual([["animation.easing.steps", "no $type"], ["animation.easing.stops", "no $type"]]);
  });

  it("a cubic-bezier with y outside 0 to 1 (an overshoot) is a cubicBezier too; one with x outside is refused by core before the adapter", async () => {
    const { all, left } = await at({ ...base, animation: { easing: { base: "ease", back: "cubic-bezier(0.5, -1, 0.5, 2)" } } });
    expect(all["animation.easing.back"]).toMatchObject({ $type: "cubicBezier", $value: [0.5, -1, 0.5, 2] });
    expect(left).toEqual([]);
    const bad = await build({ format: 2, animation: { easing: { base: "cubic-bezier(1.5, 0, 0, 1)" } } }, { prefix: "df", adapters: [{ use: "dtcg", profile: true }] } as never, { adapters: { dtcg } });
    expect(bad.messages.some((m) => m.code === "shape.pattern")).toBe(true);
  });
});

describe("transition", () => {
  const theme = (): R => ({
    ...base,
    animation: {
      duration: { base: 200, fast: 100 },
      easing: { base: "cubic-bezier(0.2, 0, 0, 1)" },
      transitions: {
        fade: { property: "opacity", duration: { ref: "animation.duration.fast" }, timingFunction: { ref: "animation.easing" }, delay: 50 },
        lit: { property: "boxShadow", duration: "0.3s", timingFunction: "ease-in" },
        bare: { duration: 120 },
        same: { ref: "animation.transitions.fade" },
        list: [{ property: "opacity", duration: 100 }, { property: "color", duration: 200 }],
        steppy: { property: "opacity", duration: 100, timingFunction: "steps(2)" },
      },
    },
  });

  it("exports { duration, delay, timingFunction }, a ref kept as its alias, delay 0 ms and the curve ease when absent, property in the profile", async () => {
    const { all } = await at(theme());
    expect(all["animation.transitions.fade"]).toMatchObject({ $type: "transition", $value: { duration: "{animation.duration.fast}", delay: { value: 50, unit: "ms" }, timingFunction: "{animation.easing}" } });
    expect(all["animation.transitions.fade"]!["$extensions"]["com.refractkit.profile"]).toEqual({ property: "opacity", raw: { property: "opacity", duration: { ref: "animation.duration.fast" }, delay: 50, timingFunction: { ref: "animation.easing" } }, written: { default: all["animation.transitions.fade"]!["$value"] } }); // the raw entry rides whole, the kind's own field beside it, and the value written (211a)
    expect(all["animation.transitions.lit"]).toMatchObject({ $type: "transition", $value: { duration: { value: 300, unit: "ms" }, delay: { value: 0, unit: "ms" }, timingFunction: [0.42, 0, 1, 1] } });
    expect(all["animation.transitions.lit"]!["$extensions"]["com.refractkit.profile"].property).toBe("boxShadow");
    expect(all["animation.transitions.bare"]).toMatchObject({ $value: { duration: { value: 120, unit: "ms" }, delay: { value: 0, unit: "ms" }, timingFunction: [0.25, 0.1, 0.25, 1] } });
    expect(all["animation.transitions.bare"]!["$extensions"]).toBeUndefined(); // a plain token: its path is its source and its $value is read by import, so it has no profile
    expect(all["animation.transitions.same"]).toMatchObject({ $type: "transition", $value: "{animation.transitions.fade}" });
  });

  it("a list of transitions and a steps() curve have no DTCG type: left out under that reason, with the alias to one", async () => {
    const t = theme();
    t.animation.transitions.copy = { ref: "animation.transitions.list" };
    const { all, left } = await at(t);
    expect(left).toEqual([["animation.transitions.list", "no $type"], ["animation.transitions.steppy", "no $type"], ["animation.transitions.copy", "reads animation.transitions.list"]]);
    expect(all["animation.transitions.list"]).toBeUndefined();
  });
});

describe("gradient", () => {
  it("exports [{ color, position }], aliases for refs, a stop with no position spread evenly, type angle shape position in the profile; a list of layers and none are left out", async () => {
    const { all, left } = await at({
      ...base,
      effects: {
        gradient: {
          brand: { angle: 135, stops: [{ color: { ref: "colors.a" } }, { color: { ref: "colors.b" }, position: 0.25 }, { color: { ref: "colors.a" } }, { color: { ref: "colors.b" } }] },
          ring: { type: "radial", shape: "circle", position: [30, 70], stops: [{ color: { ref: "colors.a" }, position: 0 }, { color: { ref: "colors.b" }, position: 1 }] },
          layers: [{ stops: [{ color: { ref: "colors.a" } }, { color: { ref: "colors.b" } }] }, { stops: [{ color: { ref: "colors.b" } }, { color: { ref: "colors.a" } }] }],
          none: "none",
          copy: { ref: "effects.gradient.brand" },
        },
      },
    });
    expect(all["effects.gradient.brand"]).toMatchObject({ $type: "gradient", $value: [{ color: "{colors.a}", position: 0 }, { color: "{colors.b}", position: 0.25 }, { color: "{colors.a}", position: 0.625 }, { color: "{colors.b}", position: 1 }] });
    expect(all["effects.gradient.brand"]!["$extensions"]["com.refractkit.profile"]).toEqual({ type: "linear", angle: 135, raw: { angle: 135, stops: [{ color: { ref: "colors.a" } }, { color: { ref: "colors.b" }, position: 0.25 }, { color: { ref: "colors.a" } }, { color: { ref: "colors.b" } }] }, written: { default: all["effects.gradient.brand"]!["$value"] } });
    expect(all["effects.gradient.ring"]!["$extensions"]["com.refractkit.profile"]).toEqual({ type: "radial", shape: "circle", position: [30, 70] }); // a plain token has no source and no written; what $value and these keys say gives the entry back: no raw
    expect(all["effects.gradient.copy"]).toMatchObject({ $type: "gradient", $value: "{effects.gradient.brand}" });
    expect(left).toEqual([["effects.gradient.layers", "no $type"], ["effects.gradient.none", "no $type"]]);
  });
});

describe("stroke style", () => {
  it("the keywords DTCG names are a strokeStyle string; none, hidden and auto are left out", async () => {
    const { all, left } = await at({ ...base, borders: { style: { base: "solid", dashed: "dashed", groove: "groove", none: "none", hidden: "hidden" } } });
    expect(all["borders.style"]).toMatchObject({ $type: "strokeStyle", $value: "solid" });
    expect(all["borders.style.dashed"]).toMatchObject({ $type: "strokeStyle", $value: "dashed" });
    expect(all["borders.style.groove"]).toMatchObject({ $type: "strokeStyle", $value: "groove" });
    expect(left).toEqual([["borders.style.none", "no $type"], ["borders.style.hidden", "no $type"]]);
  });
});

describe("shadow", () => {
  it("a layer with no offsetX or spread gets 0 px, no inset gets false (ADR 0008, Q387), and a colour that reads a token is its alias", async () => {
    const { all, left } = await at({ ...base, effects: { shadow: { base: { offsetY: 2, blur: 4, color: { ref: "colors.a" } }, lit: { offsetY: 1, blur: 2, color: { ref: "colors.a", modifiers: [{ alpha: 0.5 }] } } } } });
    expect(left).toEqual([]);
    expect(all["effects.shadow"]).toMatchObject({ $type: "shadow", $value: [{ offsetX: { value: 0, unit: "px" }, offsetY: { value: 2, unit: "px" }, blur: { value: 4, unit: "px" }, spread: { value: 0, unit: "px" }, color: "{colors.a}", inset: false }] });
    expect(Object.keys(all["effects.shadow"]!["$value"][0])).toEqual(["offsetX", "offsetY", "blur", "spread", "color", "inset"]);
    expect(all["effects.shadow.lit"]!["$value"][0].color).toMatchObject({ colorSpace: "srgb", alpha: 0.5 }); // a derived colour has no token to alias
  });

  it("a shadow whose colour reads a token that changes with a mode is in no mode file of its own: the alias carries it", async () => {
    const x = await run({ modes: { theme: ["light", "dark"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } }, effects: { shadow: { base: { offsetY: 2, blur: 4, color: { ref: "colors.ink" } } } } });
    const dark = tokensOf(JSON.parse(x.files["dtcg/theme.dark.tokens.json"]!));
    expect(Object.keys(dark)).toEqual(["colors.ink"]);
  });
});

describe("kinds with no DTCG type never fail the instance (Q1118)", () => {
  it("integer and textTransform tokens, and any kind a package registers, are left out with no $type; the rest of the theme prints", async () => {
    const x = await run({ ...base, effects: { zIndex: { raised: 10 } }, typography: { textTransform: { caps: "uppercase" } } });
    expect(x.r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(x.left).toEqual([["effects.zIndex.raised", "no $type"], ["typography.textTransform.caps", "no $type"]]);
    expect(Object.keys(tokensOf(x.tokens)).sort()).toEqual(["colors.a", "colors.b"]);
    expect(dtcg.capabilities.kinds.includes("aKindNobodyKnows")).toBe(true);
  });
});

describe("the composites", () => {
  const theme = (): R => ({
    ...base,
    typography: {
      fontFamily: "Inter, sans-serif",
      fontSize: { base: 16 },
      mixins: {
        body: { css: { fontFamily: { ref: "typography.fontFamily" }, fontSize: { ref: "typography.fontSize" }, fontWeight: 400, lineHeight: 1.5, letterSpacing: 0 } },
        four: { css: { fontFamily: { ref: "typography.fontFamily" }, fontSize: { ref: "typography.fontSize" }, fontWeight: 400, lineHeight: 1.5 } },
        three: { css: { fontFamily: { ref: "typography.fontFamily" }, fontSize: { ref: "typography.fontSize" }, fontWeight: 400 } },
        noLine: { css: { fontFamily: { ref: "typography.fontFamily" }, fontSize: { ref: "typography.fontSize" }, fontWeight: 400, letterSpacing: 0 } },
        two: { css: { fontFamily: { ref: "typography.fontFamily" }, fontSize: { ref: "typography.fontSize" } } },
        em: { css: { fontFamily: { ref: "typography.fontFamily" }, fontSize: { ref: "typography.fontSize" }, fontWeight: 400, lineHeight: 1.5, letterSpacing: "0.05em" } },
      },
    },
    borders: {
      style: { base: "solid", dashed: "dashed" },
      width: { base: 1 },
      mixins: {
        box: { css: { borderColor: { ref: "colors.a" }, borderWidth: { ref: "borders.width" }, borderStyle: { ref: "borders.style" } } },
        inline: { css: { borderColor: "#112233", borderWidth: "2px", borderStyle: "dashed" } },
        rgb: { css: { borderColor: "rgb(17 34 51 / 0.5)", borderWidth: 0, borderStyle: "solid" } },
        side: { css: { borderTopColor: { ref: "colors.a" }, borderTopWidth: { ref: "borders.width" }, borderTopStyle: { ref: "borders.style" } } },
        outline: { css: { outlineColor: { ref: "colors.a" }, outlineWidth: { ref: "borders.width" }, outlineStyle: { ref: "borders.style" } } },
        extra: { css: { borderColor: { ref: "colors.a" }, borderWidth: { ref: "borders.width" }, borderStyle: { ref: "borders.style" }, borderRadius: 4 } },
        named: { css: { borderColor: "red", borderWidth: 2, borderStyle: "solid" } },
      },
    },
  });

  it("a border mixin of exactly the three exports a border composite: members are aliases to the tokens read or literals, marked origin composite", async () => {
    const { all } = await at(theme());
    expect(all["borders.mixins.box"]).toMatchObject({ $type: "border", $value: { color: "{colors.a}", width: "{borders.width}", style: "{borders.style.$root}" } });
    expect(all["borders.mixins.box"]!["$extensions"]["com.refractkit.profile"]).toEqual({ origin: "composite", written: { default: { color: "{colors.a}", width: "{borders.width}", style: "{borders.style.$root}" } } }); // the value written is the one exported, at the one cell a mixin has
    expect(all["borders.mixins.inline"]).toMatchObject({ $type: "border", $value: { color: { colorSpace: "srgb", hex: "#112233" }, width: { value: 2, unit: "px" }, style: "dashed" } });
    expect(all["borders.mixins.rgb"]).toMatchObject({ $type: "border", $value: { color: { hex: "#112233", alpha: 0.5 }, width: { value: 0, unit: "px" } } });
  });

  it("a mixin with one side, an outline or an extra property is not a composite and exports nothing", async () => {
    const { all } = await at(theme());
    for (const m of ["side", "outline", "extra"]) expect(all[`borders.mixins.${m}`], m).toBeUndefined();
  });

  it("a colour core could spell but the adapter cannot read (a name) leaves the composite out, naming the member, and the count counts it", async () => {
    const x = await run(theme());
    expect(x.left).toContainEqual(["borders.mixins.named", "invalid border.color"]);
    expect(x.r.messages.find((m) => m.code === "dtcg.left-out-count")?.problem).toMatch(/^dtcg: 2 of \d+ tokens left out/);
  });

  it("a typography mixin of the five fields exports typography; one of four that lacks only letterSpacing exports it with 0 px filled and the profile saying so", async () => {
    const { all } = await at(theme());
    expect(all["typography.mixins.body"]).toMatchObject({ $type: "typography", $value: { fontFamily: "{typography.fontFamily}", fontSize: "{typography.fontSize}", fontWeight: 400, lineHeight: 1.5, letterSpacing: { value: 0, unit: "px" } } });
    expect(all["typography.mixins.body"]!["$extensions"]["com.refractkit.profile"]).toEqual({ origin: "composite", written: { default: all["typography.mixins.body"]!["$value"] } });
    expect(all["typography.mixins.four"]).toMatchObject({ $type: "typography", $value: { letterSpacing: { value: 0, unit: "px" } } });
    expect(all["typography.mixins.four"]!["$extensions"]["com.refractkit.profile"]).toEqual({ origin: "composite", written: { default: all["typography.mixins.four"]!["$value"] }, filled: ["letterSpacing"] });
  });

  it("a mixin of three or four members that lacks another one exports nothing and gets one dtcg.near-composite note naming what is missing; two members say nothing", async () => {
    const x = await run(theme());
    const notes = x.r.messages.filter((m) => m.code === "dtcg.near-composite").map((m) => [m.path, m.problem.replace(/^.*lacks (.*), so.*$/, "$1")]);
    expect(notes).toEqual([["typography.mixins.three", "lineHeight, letterSpacing"], ["typography.mixins.noLine", "lineHeight"]]);
    const all = tokensOf(x.tokens);
    for (const m of ["three", "noLine", "two"]) expect(all[`typography.mixins.${m}`], m).toBeUndefined();
  });

  it("an em letterSpacing leaves the typography out, naming the member", async () => {
    const x = await run(theme());
    expect(x.left).toContainEqual(["typography.mixins.em", "invalid typography.letterSpacing"]);
    expect(tokensOf(x.tokens)["typography.mixins.em"]).toBeUndefined();
  });

  it("a member that reads a token left out leaves the composite out, with the reason", async () => {
    const t = theme();
    t.borders.style = { base: "none", dashed: "dashed" };
    const { all, left } = await at(t);
    expect(all["borders.mixins.box"]).toBeUndefined();
    expect(left).toContainEqual(["borders.style", "no $type"]);
    expect(left).toContainEqual(["borders.mixins.box", "reads borders.style"]);
  });

  it("the worked example's control mixin (four typography fields) exports a typography composite with letterSpacing filled", async () => {
    const x = await run(await worked());
    const all = tokensOf(x.tokens);
    expect(all["typography.mixins.control"]).toMatchObject({ $type: "typography", $value: { fontFamily: "{typography.fontFamily.$root}", fontSize: "{typography.fontSize.control}", letterSpacing: { value: 0, unit: "px" } } });
    expect(all["typography.mixins.control"]!["$extensions"]["com.refractkit.profile"]).toEqual({ origin: "composite", written: { default: all["typography.mixins.control"]!["$value"] }, filled: ["letterSpacing"] });
    expect(x.r.messages.filter((m) => m.code === "dtcg.near-composite")).toEqual([]);
  });

  it("two builds are byte-equal", async () => {
    const a = await run(theme());
    const b = await run(theme());
    expect(b.files).toEqual(a.files);
  });
});

describe("fromDTCGValue", () => {
  const f = (t: string, v: unknown, x?: R) => fromDTCGValue({ $type: t, $value: v, ...(x && { $extensions: x }) });
  const ok = (t: string, v: unknown, x?: R): unknown => (f(t, v, x) as { value: unknown }).value;

  it("returns the raw-theme value of each mapped type", () => {
    expect(ok("color", { colorSpace: "srgb", components: [0.2, 0.4, 0.6], alpha: 1, hex: "#336699" })).toBe("#336699");
    expect(ok("color", { colorSpace: "srgb", components: [0.2, 0.4, 0.6], alpha: 0.5, hex: "#336699" })).toBe("rgb(51 102 153 / 0.5)");
    expect(ok("color", { colorSpace: "srgb", components: [0.2, 0.4, 0.6] })).toBe("#336699");
    expect(ok("dimension", { value: 1.5, unit: "rem" })).toBe("1.5rem");
    expect(ok("number", 0.5)).toBe(0.5);
    expect(ok("fontWeight", "bold")).toBe("bold");
    expect(ok("fontFamily", ["Inter", "Open Sans", "sans-serif"])).toBe("Inter, 'Open Sans', sans-serif");
    expect(ok("fontFamily", "Inter, sans-serif")).toBe("Inter, sans-serif"); // one string is lenient
    expect(ok("duration", { value: 200, unit: "ms" })).toBe(200);
    expect(ok("duration", { value: 0.2, unit: "s" })).toBe("0.2s");
    expect(ok("cubicBezier", [0.2, 0, 0, 1])).toBe("cubic-bezier(0.2, 0, 0, 1)");
    expect(ok("cubicBezier", [0.25, 0.1, 0.25, 1])).toBe("ease");
    expect(ok("strokeStyle", "dotted")).toBe("dotted");
  });

  it("an alias, in braces or as a $ref, is { ref }", () => {
    expect(ok("duration", "{animation.duration}")).toEqual({ ref: "animation.duration" });
    expect(ok("duration", "{animation.duration.$root}")).toEqual({ ref: "animation.duration" });
    expect(ok("color", { $ref: "#/colors/brand~1x/500" })).toEqual({ ref: "colors.brand/x.500" });
  });

  it("a colour in another space is oklch(), hsl() or converted to oklch(), never read as sRGB", () => {
    expect(ok("color", { colorSpace: "oklch", components: [0.5, 0.1, 250], alpha: 1 })).toBe("oklch(0.5 0.1 250)");
    expect(ok("color", { colorSpace: "display-p3", components: [0.2, 0.4, 0.6], alpha: 0.5, hex: "#336699" })).toBe("oklch(0.49759 0.11183 244.701 / 0.5)"); // core has no color(), so converted (colour-spaces.ts)
    expect(ok("color", { colorSpace: "hsl", components: [210, 50, 40] })).toBe("hsl(210 50% 40%)");
    expect(f("color", { colorSpace: "klein-blue", components: [1, 2, 3] })).toEqual({ value: undefined, reason: "invalid color" });
  });

  it("a strokeStyle object is checked, then imports as dashed with the object kept; a bad one is invalid", () => {
    const o = { dashArray: [{ value: 0.5, unit: "rem" }, { value: 4, unit: "px" }], lineCap: "round" };
    expect(f("strokeStyle", o)).toEqual({ value: "dashed", extensions: { "com.refractkit.profile": { strokeStyle: o } } });
    expect(f("strokeStyle", {})).toEqual({ value: undefined, reason: "invalid strokeStyle" });
    expect(f("strokeStyle", { dashArray: [1], lineCap: "round" })).toEqual({ value: undefined, reason: "invalid strokeStyle" });
    expect(f("strokeStyle", { dashArray: o.dashArray, lineCap: "pointy" })).toEqual({ value: undefined, reason: "invalid strokeStyle" });
  });

  it("a type it cannot map, and a value invalid for its type, give undefined with a reason that names the member", () => {
    expect(f("string", "x")).toEqual({ value: undefined, reason: "no Refract kind for $type string" });
    expect(f("dimension", { value: 1, unit: "em" })).toEqual({ value: undefined, reason: "invalid dimension" });
    expect(f("cubicBezier", [2, 0, 0, 1])).toEqual({ value: undefined, reason: "invalid cubicBezier" });
    expect(f("border", { color: "{a}", width: { value: 1, unit: "em" }, style: "solid" })).toEqual({ value: undefined, reason: "invalid border.width" });
    expect(f("typography", { fontFamily: ["A"], fontSize: { value: 1, unit: "em" } })).toEqual({ value: undefined, reason: "invalid typography.fontSize" });
    expect(f("shadow", { offsetX: 0, offsetY: { value: 1, unit: "px" }, blur: { value: 1, unit: "px" }, spread: { value: 0, unit: "px" }, color: "{a}" })).toEqual({ value: undefined, reason: "invalid shadow.offsetX" });
    expect(f("transition", { duration: { value: 1, unit: "px" } })).toEqual({ value: undefined, reason: "invalid transition.duration" });
    expect(f("gradient", [{ color: { colorSpace: "srgb", components: [0, 0, 0], hex: "#000000" }, position: "half" }])).toEqual({ value: undefined, reason: "invalid gradient.stops[0].position" });
    expect(f("typography", "x")).toEqual({ value: undefined, reason: "invalid typography" });
  });

  it("a gradient position outside 0 to 1 is clamped with a note; a stop with none stays without one", () => {
    const c = { colorSpace: "srgb", components: [0, 0, 0], alpha: 1, hex: "#000000" };
    expect(f("gradient", [{ color: c, position: -0.2 }, { color: "{colors.a}" }, { color: c, position: 1.2 }])).toEqual({
      value: { stops: [{ color: "#000000", position: 0 }, { color: { ref: "colors.a" } }, { color: "#000000", position: 1 }] },
      notes: ["gradient.stops[0].position -0.2 is outside 0 to 1: clamped", "gradient.stops[2].position 1.2 is outside 0 to 1: clamped"],
    });
  });

  it("composites come back as the mixin's { css }, a border's object style as dashed with the object kept, the filled members dropped, a partial one accepted", () => {
    const o = { dashArray: [{ value: 2, unit: "px" }], lineCap: "butt" };
    expect(f("border", { color: "{colors.a}", width: { value: 2, unit: "px" }, style: o })).toEqual({ value: { css: { borderColor: { ref: "colors.a" }, borderWidth: 2, borderStyle: "dashed" } }, extensions: { "com.refractkit.profile": { borderStyle: o } } });
    expect(f("typography", { fontFamily: "{typography.fontFamily}", fontSize: { value: 1, unit: "rem" }, fontWeight: 400, lineHeight: 1.5, letterSpacing: { value: 0, unit: "px" } }, { "com.refractkit.profile": { filled: ["letterSpacing"] } })).toEqual({
      value: { css: { fontFamily: { ref: "typography.fontFamily" }, fontSize: "1rem", fontWeight: 400, lineHeight: 1.5 } },
    });
    expect(f("typography", { fontFamily: ["Inter"] })).toEqual({ value: { css: { fontFamily: "Inter" } } });
  });

  it("transition, gradient and shadow come back as the grammar's own forms, the profile restored, the grammar's defaults left out", () => {
    expect(ok("transition", { duration: "{animation.duration.fast}", delay: { value: 0, unit: "ms" }, timingFunction: [0.42, 0, 1, 1] }, { "com.refractkit.profile": { property: "opacity" } })).toEqual({ property: "opacity", duration: { ref: "animation.duration.fast" }, timingFunction: "ease-in" });
    expect(ok("gradient", [{ color: "{colors.a}", position: 0 }, { color: "{colors.b}", position: 1 }], { "com.refractkit.profile": { type: "radial", shape: "circle", position: [30, 70] } })).toEqual({ type: "radial", shape: "circle", position: [30, 70], stops: [{ color: { ref: "colors.a" }, position: 0 }, { color: { ref: "colors.b" }, position: 1 }] });
    expect(ok("shadow", [{ offsetX: { value: 0, unit: "px" }, offsetY: { value: 0.125, unit: "rem" }, blur: { value: 4, unit: "px" }, spread: { value: 0, unit: "px" }, color: "{colors.a}", inset: true }])).toEqual({ offsetY: "0.125rem", blur: 4, color: { ref: "colors.a" }, inset: true });
  });
});

describe("the round trip: raw theme, export, fromDTCGValue, the same raw values", () => {
  // each value is written once; the theme holds it and the expectation is the same object, so nothing is normalised on either side
  const shadow = { offsetY: 2, blur: 4, color: { ref: "colors.a" } };
  const shadows = [{ offsetY: 1, blur: 2, spread: 1, color: { ref: "colors.a" } }, { offsetX: 1, offsetY: "0.125rem", blur: 4, color: { ref: "colors.b" }, inset: true }];
  const fade = { property: "opacity", duration: { ref: "animation.duration.fast" }, delay: 40, timingFunction: { ref: "animation.easing" } };
  const lit = { property: "boxShadow", duration: 300, timingFunction: "ease-in" };
  const brand = { angle: 135, stops: [{ color: { ref: "colors.a" }, position: 0 }, { color: { ref: "colors.b" }, position: 0.25 }, { color: { ref: "colors.a" }, position: 1 }] };
  const ring = { type: "radial", shape: "circle", position: [30, 70], stops: [{ color: { ref: "colors.a" }, position: 0 }, { color: { ref: "colors.b" }, position: 1 }] };
  const tintDark = { angle: 180, stops: [{ color: { ref: "colors.b" }, position: 0 }, { color: { ref: "colors.a" }, position: 1 }] };
  const tintLight = { angle: 90, stops: [{ color: { ref: "colors.a" }, position: 0 }, { color: { ref: "colors.b" }, position: 1 }] };
  const box = { css: { borderColor: { ref: "colors.a" }, borderWidth: { ref: "borders.width" }, borderStyle: { ref: "borders.style" } } };
  const inline = { css: { borderColor: "#112233", borderWidth: "2px", borderStyle: "dashed" } };
  const five = { css: { fontFamily: { ref: "typography.fontFamily" }, fontSize: { ref: "typography.fontSize" }, fontWeight: 400, lineHeight: 1.5, letterSpacing: "0.5px" } };
  const four = { css: { fontFamily: { ref: "typography.fontFamily" }, fontSize: "1.25rem", fontWeight: 700, lineHeight: 1.2 } };
  const fixture: R = {
    format: 2,
    modes: { theme: ["light", "dark"] },
    colors: { a: "#336699", b: "#99aa00" },
    typography: { fontFamily: "Inter, 'Open Sans', sans-serif", fontSize: "1rem", fontWeight: 400, lineHeight: 1.5, letterSpacing: "0.5px", mixins: { five, four } },
    effects: { shadow: { base: shadow, multi: shadows }, gradient: { brand, ring, tint: { base: tintLight, modes: { theme: { dark: tintDark } } } } },
    borders: { width: "1px", style: { base: "solid", dashed: "dashed" }, mixins: { box, inline } },
    animation: { duration: { base: 200, fast: 100 }, easing: { base: "cubic-bezier(0.2, 0, 0, 1)", out: "ease-out" }, transitions: { fade, lit } },
  };
  const expected: [string, unknown][] = [
    ["colors.a", "#336699"], ["colors.b", "#99aa00"],
    ["typography.fontFamily", "Inter, 'Open Sans', sans-serif"], ["typography.fontSize", "1rem"], ["typography.fontWeight", 400], ["typography.lineHeight", 1.5], ["typography.letterSpacing", "0.5px"],
    ["typography.mixins.five", five], ["typography.mixins.four", four],
    ["effects.shadow", shadow], ["effects.shadow.multi", shadows],
    ["effects.gradient.brand", brand], ["effects.gradient.ring", ring], ["effects.gradient.tint", tintLight],
    ["borders.width", "1px"], ["borders.style", "solid"], ["borders.style.dashed", "dashed"], ["borders.mixins.box", box], ["borders.mixins.inline", inline],
    ["animation.duration", 200], ["animation.duration.fast", 100], ["animation.easing", "cubic-bezier(0.2, 0, 0, 1)"], ["animation.easing.out", "ease-out"],
    ["animation.transitions.fade", fade], ["animation.transitions.lit", lit],
  ];
  const back = (t: R): unknown => (fromDTCGValue({ $type: t["$type"], $value: t["$value"], $extensions: t["$extensions"] }) as { value: unknown }).value;

  /** `"12px"` and `"150ms"` as the numbers import reads them as, anywhere in a value. */
  const asNumbers = (v: unknown): unknown =>
    typeof v === "string" && /^-?[\d.]+(px|ms)$/.test(v) ? Number(v.replace(/(px|ms)$/, "")) : Array.isArray(v) ? v.map(asNumbers) : v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, asNumbers(x)])) : v;
  it("every token of the fixture, written back from its export, equals what the theme wrote, aliases included", async () => {
    const x = await run(fixture);
    expect(x.r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.problem}`)).toEqual([]);
    expect(x.left).toEqual([]);
    const all = tokensOf(x.tokens);
    for (const [path, want] of expected) {
      expect(all[path], path).toBeDefined();
      // the export reads back as the value written, up to the spelling of a px length or a ms time (import gives both as numbers; a
      // value written as `"12px"` keeps its spelling in the profile's `raw`, checked by the import's round trip)
      expect(back(all[path]!), path).toEqual(asNumbers(want));
    }
  });

  it("the value a mode changes is written back from its mode file: the dark gradient equals the dark raw value", async () => {
    const x = await run(fixture);
    const dark = tokensOf(JSON.parse(x.files["dtcg/theme.dark.tokens.json"]!));
    expect(Object.keys(dark)).toEqual(["effects.gradient.tint"]);
    expect(back(dark["effects.gradient.tint"]!)).toEqual(tintDark);
  });

  it("the composites' members and the filled letterSpacing: five round-trips whole, four gets 0 px written and the profile keeps it from coming back", async () => {
    const x = await run(fixture);
    const all = tokensOf(x.tokens);
    expect(all["typography.mixins.four"]!["$value"].letterSpacing).toEqual({ value: 0, unit: "px" });
    expect(back(all["typography.mixins.four"]!)).toEqual(four);
    expect(all["typography.mixins.five"]!["$extensions"]["com.refractkit.profile"].filled).toBeUndefined();
  });
});

describe("DTCG's named font weights (found by the Figma importer's gate run, step 214)", () => {
  it("convert to their numbers, except normal and bold, which the raw theme takes as keywords; a composite member too", () => {
    expect(fromDTCGValue({ $type: "fontWeight", $value: "semi-bold" }).value).toBe(600);
    expect(fromDTCGValue({ $type: "fontWeight", $value: "extra-light" }).value).toBe(200);
    expect(fromDTCGValue({ $type: "fontWeight", $value: "ultra-black" }).value).toBe(950);
    expect(fromDTCGValue({ $type: "fontWeight", $value: "bold" }).value).toBe("bold");
    expect(fromDTCGValue({ $type: "fontWeight", $value: "normal" }).value).toBe("normal");
    expect(fromDTCGValue({ $type: "fontWeight", $value: 450 }).value).toBe(450);
    const t = fromDTCGValue({ $type: "typography", $value: { fontFamily: "Inter", fontSize: { value: 16, unit: "px" }, fontWeight: "medium", lineHeight: 1.5, letterSpacing: { value: 0, unit: "px" } } }).value as { css?: Record<string, unknown> } & Record<string, unknown>;
    expect(JSON.stringify(t)).toContain("500");
    expect(JSON.stringify(t)).not.toContain("medium");
  });
});
