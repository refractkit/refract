// M1.T3.S3: the structured kinds (shadow, font family, font weight, stroke style) and the keyframes block check their value and print as a `join` through the kind
// hooks (ADR 0008 decision 3, hook 2; ADR 0002 decision 8; Q559), and a mode or a scope that re-values a `name` kind is an error naming the token.
// The reference examples that state a layer count, a length or a step count are asserted (`source.includes(says)`); every promised error is run by mutation.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { varName } from "./var-name";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { printSettingsOf, referenceName, referenceNameProblem, unitDefaults } from "../src/core/index";
import type { Expr, KindSpec, Subsystem } from "../src/core/index";
import { buildContext } from "../src/core/model/context";
import { impliedRegistry } from "../src/core/model/registry";
import { buildTokens } from "../src/core/model/tokens";
import type { Token } from "../src/core/model/types";
import { RawTheme, SUBSYSTEMS } from "../src/subsystems/index";
import { keyframesProblem, printKeyframes } from "../src/subsystems/animation/shapes";
import type { PrintedBlock } from "../src/core/index";
import { printCssNumber } from "../src/core/kinds";
import { fontStackProblem } from "../src/subsystems/typography/fonts";
import { printShadow, shadowProblem } from "../src/subsystems/effects/shapes";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type KeyframesBlock = PrintedBlock["block"];
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
const kindsOf = (key: string): Record<string, KindSpec> => SUBSYSTEMS.find((s) => s.key === key)!.kinds as Record<string, KindSpec>;
const shadowKind = kindsOf("effects")["shadow"]!;
const keyframesKind = kindsOf("animation")["keyframes"]!;

/** A join as text: CSS text as written, a reference as `{path}`, a derivation as `fn(args)`. */
function show(e: unknown): string {
  if (typeof e === "string") return e;
  const x = e as Expr;
  switch (x.kind) {
    case "literal": {
      const v = x.value as { text?: string; value?: unknown };
      return v.text ?? String(v.value);
    }
    case "ref": return `{${x.path}}`;
    case "var": return `var(${x.name})`;
    case "external": return `external(${x.name})`;
    case "derive": return x.fn === "join" ? x.args.map(show).join("") : `${x.fn}(${x.args.map(show).join(", ")}${x.params ? ` ${JSON.stringify(x.params)}` : ""})`;
    default: return `<${x.kind}>`;
  }
}

function tokensOf(raw: R): Token[] {
  const merged = { format: 2, ...raw } as never;
  const { context, messages } = buildContext(merged, impliedRegistry(merged, { grammar: RawTheme }).implied);
  expect(messages).toEqual([]);
  const r = buildTokens(merged, context, { grammar: RawTheme, units: unitDefaults(SUBSYSTEMS) });
  expect(r.messages, JSON.stringify(r.messages)).toEqual([]);
  return r.tokens;
}
/** The value a token holds (a literal's value, or the struct expression), and the kind entry and settings that print it. */
function valueAndKind(raw: R, tokenPath: string): { value: unknown; entry: KindSpec; settings: Record<string, unknown> } {
  const t = tokensOf(raw).find((x) => x.path === tokenPath);
  expect(t, `${tokenPath} is a token`).toBeDefined();
  const [domain, slot] = tokenPath.split(".") as [string, string];
  const sub = SUBSYSTEMS.find((s) => s.key === domain)!;
  const spec = (sub.schema as Record<string, Subsystem["schema"][string]>)[slot]!;
  if (spec.tag !== "token") throw new Error("not a token slot");
  const entry = sub.kinds![spec.kind]!;
  const settings = printSettingsOf(spec, (raw[domain] as R | undefined)?.[slot], { rootSize: (raw["rootSize"] as number | undefined) ?? 16 });
  return { value: t!.value.kind === "literal" ? t!.value.value : t!.value, entry, settings };
}
const printed = (raw: R, tokenPath: string): string => {
  const { value, entry, settings } = valueAndKind(raw, tokenPath);
  expect(entry.check!(value, {}), `${tokenPath} passes its kind's check`).toBeUndefined();
  return show(entry.print!(value, settings));
};
const messages = async (theme: R): Promise<string[]> => (await build({ format: 2, ...theme } as never, NONE)).messages.map((m) => `${m.level}[${m.code}] ${m.path}: ${m.problem}`);
const layer = (extra: R = {}): R => ({ offsetY: 1, blur: 2, color: { ref: "colors.ink" }, ...extra });
const INK = { ink: "#0e1117" };

describe("1. shadow: accept, reject, print", () => {
  it("accepts a layer, a list of layers and none, as the model holds them and as written", () => {
    expect(shadowKind.check!({ kind: "string", value: "none" })).toBeUndefined();
    expect(shadowKind.check!("none")).toBeUndefined();
    expect(shadowKind.check!(layer())).toBeUndefined();
    expect(shadowKind.check!([layer(), layer({ inset: true, spread: -2, offsetX: 1 })])).toBeUndefined();
    expect(shadowKind.check!(layer({ color: "transparent" }))).toBeUndefined();
    expect(shadowKind.check!(layer({ blur: { ref: "effects.blur.sm" }, offsetY: { var: "--y" } }))).toBeUndefined();
    expect(shadowKind.check!(layer({ spread: "1rem", blur: "calc(1px + 2px)" }))).toBeUndefined();
    expect(shadowKind.check!(layer({ color: { ref: "colors.ink", modifiers: [{ alpha: 0.1 }] } }))).toBeUndefined(); // only the reference is read: the grammar owns the modifiers
  });
  it("refuses what is no shadow, with the fix in the message", () => {
    const why = (v: unknown): string => {
      const p = shadowProblem(v);
      expect(p, JSON.stringify(v)).toBeDefined();
      return `${p!.problem} | ${p!.fix}`;
    };
    expect(why("0 1px 2px black")).toContain("is not a shadow");
    expect(why("0 1px 2px black")).toContain('"none"');
    expect(why(42)).toContain("is not a shadow");
    expect(why([])).toContain("is not a shadow");
    expect(why({ blur: 2, color: "transparent" })).toContain("has no offsetY");
    expect(why({ offsetY: 1, color: "transparent" })).toContain("has no blur");
    expect(why({ offsetY: 1, blur: 2 })).toContain("has no color");
    expect(why(layer({ blur: -1 }))).toContain("below 0");
    expect(why(layer({ offsetY: "1" }))).toContain("number in quotes");
    expect(why(layer({ spread: "wide" }))).toContain("shadow layer spread");
    expect(why(layer({ color: "#000" }))).toContain("is a literal colour");
    expect(why(layer({ color: "#000" }))).toContain('ref("colors.ink")');
    expect(why(layer({ inset: "yes" }))).toContain("not true or false");
    expect(why(layer({ glow: 1 }))).toContain('no field "glow"');
    expect(why([layer(), layer({ blur: -1 })])).toContain("shadow layer 2");
  });
  it("prints a layer in CSS order: offsetX offsetY blur spread? color; inset first; zero lengths bare; spread only when not 0 (Q559)", () => {
    const p = (v: unknown, s: Record<string, unknown> = {}): string => show(printShadow(v, s));
    expect(p(layer())).toBe("0 1px 2px {colors.ink}");
    expect(p(layer({ offsetX: 3, spread: 4 }))).toBe("3px 1px 2px 4px {colors.ink}");
    expect(p(layer({ inset: true }))).toBe("inset 0 1px 2px {colors.ink}");
    expect(p(layer({ inset: false }))).toBe("0 1px 2px {colors.ink}");
    expect(p(layer({ spread: 0 }))).toBe("0 1px 2px {colors.ink}");
    expect(p(layer({ spread: "0px" }))).toBe("0 1px 2px {colors.ink}");
    expect(p(layer({ spread: { ref: "effects.spread" } }))).toBe("0 1px 2px {effects.spread} {colors.ink}"); // a reference counts as present
    expect(p(layer({ offsetY: 0, blur: 0, spread: 3 }))).toBe("0 0 0 3px {colors.ink}");
    expect(p(layer({ spread: -8 }))).toBe("0 1px 2px -8px {colors.ink}");
    expect(p(layer({ offsetY: "0.5rem", color: "currentColor" }))).toBe("0 0.5rem 2px currentColor");
    expect(p([layer(), layer({ offsetY: 4, blur: 12 })])).toBe("0 1px 2px {colors.ink}, 0 4px 12px {colors.ink}");
    expect(p("none")).toBe("none");
    expect(p({ kind: "string", value: "none" })).toBe("none");
    expect(() => printShadow(42)).toThrow(/not a shadow/);
  });
  it("a number is px, rem when the slot's unit and rootSize say so, and a string as written", () => {
    expect(show(printShadow(layer({ offsetY: 16, blur: 32 }), { unit: "rem" }))).toBe("0 1rem 2rem {colors.ink}");
    expect(show(printShadow(layer({ offsetY: 16, blur: 32 }), { unit: "rem", rootSize: 10 }))).toBe("0 1.6rem 3.2rem {colors.ink}");
    expect(show(printShadow(layer({ offsetY: "4px", blur: 32 }), { unit: "rem" }))).toBe("0 4px 2rem {colors.ink}");
  });
  it("the print is a join: text parts and expressions a printer prints its own way, no text for a reference", () => {
    const j = printShadow(layer()) as Extract<Expr, { kind: "derive" }>;
    expect(j.kind).toBe("derive");
    expect(j.fn).toBe("join");
    expect(j.args.map((a) => a.kind)).toEqual(["literal", "ref"]);
  });
  it("the model's value (from a theme) checks and prints: a derivation stays an expression", () => {
    const raw = { colors: INK, effects: { shadow: { sm: { offsetY: 1, blur: 2, color: { ref: "colors.ink", modifiers: [{ alpha: 0.1 }] } }, inner: { offsetY: 1, blur: 2, inset: true, color: { ref: "colors.ink" } } } } };
    expect(printed(raw, "effects.shadow.sm")).toBe("0 1px 2px alpha({colors.ink}, 0.1)");
    expect(printed(raw, "effects.shadow.inner")).toBe("inset 0 1px 2px {colors.ink}");
    expect(printed({ effects: { shadow: { off: "none" } } }, "effects.shadow.off")).toBe("none");
  });
  it("the build reports a shadow's problem at the path it was written (a struct is checked, not only a literal)", async () => {
    expect(await messages({ colors: INK, effects: { shadow: { sm: layer() } } })).toEqual([]);
    expect((await messages({ colors: INK, effects: { shadow: { sm: layer({ blur: -1 }) } } })).join()).toContain("error[shape.out-of-range] effects.shadow.sm");
  });
});

describe("2. font family, font weight, stroke style", () => {
  const family = kindsOf("typography")["fontFamily"]!;
  const weight = kindsOf("typography")["fontWeight"]!;
  const stroke = kindsOf("borders")["strokeStyle"]!;
  it("fontFamily: a stack as CSS writes it, quoting balanced, no empty entry; prints as written", () => {
    for (const v of ["Inter, ui-sans-serif, system-ui, sans-serif", "'Fraunces', Georgia, serif", '"Playfair Display", serif', "system-ui", { kind: "string", value: "Inter, sans-serif" }, { literal: "var(--f)" }, { kind: "css", text: "var(--f), serif" }])
      expect(family.check!(v), JSON.stringify(v)).toBeUndefined();
    const why = (v: unknown): string => `${family.check!(v)?.problem} | ${family.check!(v)?.fix}`;
    expect(why("")).toContain("is empty");
    expect(why("Inter,, serif")).toContain("empty entry");
    expect(why("Inter, ")).toContain("empty entry");
    expect(why("'Fraunces, serif")).toContain("unclosed ' quote");
    expect(why(["Inter", "serif"])).toContain("is not a font stack");
    expect(why(["Inter", "serif"])).toContain("one string");
    expect(why(400)).toContain("is not a font stack");
    expect(family.print!("Inter, ui-sans-serif, system-ui, sans-serif", {})).toBe("Inter, ui-sans-serif, system-ui, sans-serif");
    expect(family.print!({ kind: "string", value: "'Fraunces', Georgia, serif" }, {})).toBe("'Fraunces', Georgia, serif");
    expect(family.print!({ literal: "var(--f)" }, {})).toBe("var(--f)");
    expect(printed({ typography: { fontFamily: { base: "Inter, system-ui, sans-serif", display: "'Fraunces', Georgia, serif" } } }, "typography.fontFamily.display")).toBe("'Fraunces', Georgia, serif");
  });
  it("fontWeight: whole numbers 1 to 1000 and the keywords; prints bare", () => {
    for (const v of [1, 400, 1000, "bold", "lighter", { kind: "number", value: 700 }]) expect(weight.check!(v), JSON.stringify(v)).toBeUndefined();
    for (const v of [0, 1001, 450.5, "heavy", [400]]) expect(weight.check!(v), JSON.stringify(v)).toBeDefined();
    expect(weight.check!(1001)!.fix).toContain("bold");
    expect(weight.print!(400, {})).toBe("400");
    expect(weight.print!("bold", {})).toBe("bold");
    expect(weight.print!({ kind: "number", value: 600 }, {})).toBe("600");
    expect(printed({ typography: { fontWeight: { base: 400, bold: 700 } } }, "typography.fontWeight.bold")).toBe("700");
  });
  it("strokeStyle: the ten keywords; auto is the outline's only; prints as written", () => {
    for (const w of ["none", "hidden", "dotted", "dashed", "solid", "double", "groove", "ridge", "inset", "outset"]) {
      expect(stroke.check!(w), w).toBeUndefined();
      expect(stroke.print!(w, {})).toBe(w);
    }
    expect(stroke.check!({ kind: "string", value: "solid" })).toBeUndefined();
    expect(stroke.check!({ literal: "var(--s)" })).toBeUndefined();
    const bad = stroke.check!("wavy")!;
    expect(bad.problem).toBe('"wavy" is not a border style');
    expect(bad.fix).toBe("write one of: none, hidden, dotted, dashed, solid, double, groove, ridge, inset, outset");
    expect(stroke.check!("auto")).toBeDefined();
    expect(stroke.check!(3)).toBeDefined();
    expect(printed({ borders: { style: "solid" } }, "borders.style")).toBe("solid");
  });
});

describe("3. keyframes: the block, the name reference form, the re-valuing errors", () => {
  const fade = { from: { opacity: 0 }, to: { opacity: 1 } };
  const block = (v: unknown, s: Record<string, unknown> = {}): KeyframesBlock => printKeyframes(v, s).block;
  const steps = (b: KeyframesBlock): string[] => b.steps.map((st) => `${st.selector} { ${st.declarations.map((d) => `${d.property}: ${show(d.value)}`).join("; ")} }`);
  it("accepts offsets (from, to, N%, a comma list) over camelCase declarations", () => {
    for (const v of [fade, { "0%, 100%": { transform: "scale(1)" }, "50.5%": { transform: "scale(1.06)" } }, { from: { opacity: 0, transform: { join: ["translateY(", { ref: "layout.spacing.md" }, ")"] } } }])
      expect(keyframesKind.check!(v), JSON.stringify(v)).toBeUndefined();
  });
  it("refuses a block that is not one, with the fix", () => {
    const why = (v: unknown): string => {
      const p = keyframesKind.check!(v);
      expect(p, JSON.stringify(v)).toBeDefined();
      return `${p!.problem} | ${p!.fix}`;
    };
    expect(why("fade")).toContain("is not a keyframes block");
    expect(why({})).toContain("is not a keyframes block");
    expect(why({ start: { opacity: 0 } })).toContain('"start" is not a keyframe offset');
    expect(why({ "120%": { opacity: 0 } })).toContain("write a percentage from 0% to 100%");
    expect(why({ from: {} })).toContain("has no declarations");
    expect(why({ from: { "background-color": "red" } })).toContain("not a CSS property name");
    expect(why({ from: 5 })).toContain("is not a keyframes block");
    expect(keyframesProblem({ from: { opacity: 0 }, to: { opacity: 1 } })).toBeUndefined();
  });
  it("prints a block: offsets, properties as the theme wrote them (camelCase), values as expressions, a reference as an expression", () => {
    const b = block({ from: { opacity: 0, backgroundColor: "red", marginTop: 4 }, "0%,100%": { zIndex: 2, transform: { join: ["translateY(", { ref: "layout.spacing.md" }, ")"] } } });
    expect(steps(b)).toEqual(["from { opacity: 0; backgroundColor: red; marginTop: 4 }", "0%, 100% { zIndex: 2; transform: translateY({layout.spacing.md}) }"]);
    expect(b.name).toBeUndefined();
    expect(() => printKeyframes("fade")).toThrow(/not a keyframes block/);
  });
  it("core's CSS number rule: bare when the property is unitless, else the unit its slot says (the property's spelling and the declaration's expression are the CSS adapter's: packages/refract-css/test/css-names.test.ts)", () => {
    // the unit by property is the build's (catalogue kind and slot, packages/refract/test/css-number-units.test.ts): here it is given
    const v = (p: string, n: number, propertyUnits: Record<string, string> = {}): string => printCssNumber(p, n, { propertyUnits });
    expect([v("opacity", 0), v("marginTop", 4), v("zIndex", 2), v("animationDuration", 200, { animationDuration: "ms" }), v("width", 1 / 3)]).toEqual(["0", "4px", "2", "200ms", "0.3333px"]);
  });
  it("the block's name is what a reference prints: the prefix and the token's name (name reference form)", () => {
    expect(keyframesKind.reference).toBe("name");
    expect(block(fade, { path: "animation.keyframes.fade-in", prefix: "df" }).name).toBe("df-fade-in");
    expect(block(fade, { path: "animation.keyframes.fade-in", prefix: "" }).name).toBe("fade-in");
    expect(referenceName("animation.keyframes.spin", "df")).toBe("df-spin");
    expect(referenceName("animation.keyframes.spin")).toBe("spin");
    for (const k of Object.values(kindsOf("effects"))) expect(k.reference).toBeUndefined();
  });
  it("the model's block (from a theme) checks and prints, refs inside a step read tokens", () => {
    const raw = { layout: { spacing: { md: 16 } }, animation: { keyframes: { "slide-up": { from: { opacity: 0, transform: { join: ["translateY(", { ref: "layout.spacing.md" }, ")"] } }, to: { opacity: 1, transform: "translateY(0)" } } } } };
    const { value, entry } = valueAndKind(raw, "animation.keyframes.slide-up");
    expect(entry.check!(value, {})).toBeUndefined();
    expect(steps(block(value, { path: "animation.keyframes.slide-up", prefix: "df" }))).toEqual(["from { opacity: 0; transform: translateY({layout.spacing.md}) }", "to { opacity: 1; transform: translateY(0) }"]);
  });
  it("a mode, a table or a width that re-values keyframes is an error naming the token and the fix", async () => {
    const base = { animation: { keyframes: { "fade-in": fade } } };
    expect(await messages(base)).toEqual([]);
    const withMode = { animation: { keyframes: { "fade-in": { base: fade, modes: { motion: { reduced: { from: { opacity: 1 }, to: { opacity: 1 } } } } } } } };
    const m = await messages(withMode);
    expect(m.filter((x) => x.includes("build.name-kind-revalued")).length).toBeGreaterThan(0);
    expect(m.join("\n")).toContain("animation.keyframes.fade-in is read by its name");
    expect(m.join("\n")).toContain("animation.keyframes.fade-in.modes");
    const withTheme = { animation: { keyframes: { "fade-in": { base: fade, modes: { theme: { dark: { from: { opacity: 0.5 }, to: { opacity: 1 } } } } } } } };
    expect((await messages(withTheme)).join()).toContain("build.name-kind-revalued");
    const withWidth = { animation: { keyframes: { "fade-in": { base: fade, at: { md: { from: { opacity: 0.5 }, to: { opacity: 1 } } } } } } };
    expect((await messages(withWidth)).join()).toContain("build.name-kind-revalued");
  });
  it("a scope (a brand) that gives a keyframes token another value is an error; one that leaves it, or says it again, is not", async () => {
    const base = { animation: { keyframes: { "fade-in": fade } } };
    expect((await messages({ ...base, brands: { snappy: { animation: { duration: { base: 140 } } } } })).filter((x) => x.includes("name-kind"))).toEqual([]);
    expect((await messages({ ...base, brands: { snappy: { animation: { keyframes: { "fade-in": fade } } } } })).filter((x) => x.includes("name-kind"))).toEqual([]);
    const bad = (await messages({ ...base, brands: { snappy: { animation: { keyframes: { "fade-in": { from: { opacity: 0.2 }, to: { opacity: 1 } } } } } } })).filter((x) => x.includes("name-kind"));
    expect(bad).toHaveLength(1);
    expect(bad[0]).toContain("brands.snappy.animation.keyframes.fade-in");
    expect(bad[0]).toContain("animation.keyframes.fade-in is read by its name");
  });
  it("other kinds are not name kinds: a mode may re-value a shadow, a length and a colour", async () => {
    const m = await messages({ colors: INK, modes: { theme: { values: ["light", "dark"] } }, effects: { shadow: { sm: { base: layer(), modes: { theme: { dark: layer({ blur: 4 }) } } } } } });
    expect(m.filter((x) => x.includes("name-kind"))).toEqual([]);
  });
});

describe("4. core names no interchange format and no domain for these kinds", () => {
  const SRC = path.join(path.dirname(new URL(import.meta.url).pathname), "../src/core");
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(path.join(d, f)).isDirectory() ? walk(path.join(d, f)) : f.endsWith(".ts") ? [path.join(d, f)] : []));
  /** Code of a line only: a whole-line comment is not code; a string is. */
  const code = (line: string): string => (/^\s*(\/\/|\*|\/\*)/.test(line) ? "" : line.replace(/\s\/\/ .*$/, ""));
  it("no DTCG type name or mapping in core's code (the DTCG packages own it, Q242)", () => {
    const hits: string[] = [];
    for (const f of walk(SRC))
      readFileSync(f, "utf8").split("\n").forEach((line, i) => {
        // grammar/names.ts refuses a DTCG file's `$type`/`$value` keys with a message: that is a refusal, not a mapping
        if (/\$type|cubicBezier|"dimension"|\bfontWeight\b.*\bdtcg\b|dtcg(?:Type|Map)|toDtcg|fromDtcg/i.test(code(line)) && !/is a DTCG key, not raw-theme grammar/.test(line)) hits.push(`${path.relative(SRC, f)}:${i + 1}: ${line.trim()}`);
      });
    expect(hits).toEqual([]);
  });
  it("no structured kind's field or format name in core's code (all of core/), nor anywhere in the helpers core owns for them", () => {
    const hits: string[] = [];
    for (const f of walk(SRC)) {
      if (/\.generated\.ts$/.test(f)) continue; // generated from the grammars: they name every slot
      if (/grammar\/reserved-names\.ts$/.test(f)) continue; // the SCSS module's closed member list (ADR 0010 decision 4) has `keyframes` as a variable name: an output name, not a branch on a kind
      if (/build\/manifest-modules\.ts$/.test(f)) continue; // prints the shared .d.ts text, whose ADR 0005 wording has the word "spread" (the scope spread)
      const own = /kinds-structured\.ts$|build\/kind-check\.ts$/.test(f);
      readFileSync(f, "utf8").split("\n").forEach((line, i) => {
        const text = own ? line : code(line);
        if (/\b(offsetX|offsetY|keyframes|strokeStyle|fontStack\w*|shadow|spread)\b/.test(text) && !/shadow (roots|DOM)|"shadow"|shadow: |\.shadow|ShadowOption|:host/.test(text) && !/CSS_LIST|^\s*margin: " "|^\s*kind: "transition" \| /.test(text)) hits.push(`${path.relative(SRC, f)}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(hits).toEqual([]);
  });
});

// ---- the reference examples

const SAYS: Record<string, [string, string, (raw: R) => void][]> = {
  "effects/02-one-shadow.ts": [
    ["This one is offsetY 2 and blur 4; offsetX is left out", "offsetY 2 and blur 4", (raw) => expect(printed(raw, "effects.shadow")).toBe("0 2px 4px alpha({colors.ink}, 0.1)")],
  ],
  "effects/03-shadow-scale.ts": [
    ["sm has 1 layer", "1 layer", (raw) => expect(printed(raw, "effects.shadow.sm").split("), ").length).toBe(1)],
    ["md has 2 layers", "2 layers", (raw) => expect(printed(raw, "effects.shadow.md")).toBe("0 2px 4px alpha({colors.ink}, 0.1), 0 4px 12px alpha({colors.ink}, 0.1)")],
    ["lg has 3 layers", "3 layers", (raw) => expect(printed(raw, "effects.shadow.lg")).toBe("0 4px 6px alpha({colors.ink}, 0.1), 0 12px 24px alpha({colors.ink}, 0.1), 0 24px 48px -8px alpha({colors.ink}, 0.15)")],
    ["(here -8px)", "-8px", (raw) => expect(printed(raw, "effects.shadow.lg")).toContain(" -8px ")],
    ["`inset: true` draws the layer inside the box", "inside the box", (raw) => expect(printed(raw, "effects.shadow.inner")).toBe("inset 0 1px 2px alpha({colors.ink}, 0.1)")],
  ],
  "effects/13-text-and-drop-shadows.ts": [
    ["so a layer they read has no spread and no inset", "no spread and no inset", (raw) => expect(printed(raw, "effects.shadow.edge")).toBe("0 1px 2px alpha({colors.ink}, 0.3)")],
  ],
  "animation/05-keyframes.ts": [
    ["fade-in has 2 steps", "2 steps", (raw) => expect(blockOf(raw, "fade-in").steps).toHaveLength(2)],
    ["slide-up has 2 steps", "2 steps", (raw) => expect(blockOf(raw, "slide-up").steps).toHaveLength(2)],
    ["spin has 2 steps", "2 steps", (raw) => expect(blockOf(raw, "spin").steps.map((s) => s.selector)).toEqual(["from", "to"])],
    ["pulse has 3 offsets in 2 steps", "3 offsets in 2 steps", (raw) => expect(blockOf(raw, "pulse").steps.map((s) => s.selector)).toEqual(["0%, 100%", "50%"])],
    ["`fade-in` is animation.keyframes.fade-in, and its name is what a reference prints", "its name is what a reference prints", (raw) => expect(blockOf(raw, "fade-in", "df").name).toBe("df-fade-in")],
    ["slide-up starts layout.spacing.md (16px) below its place", "layout.spacing.md", (raw) => expect(show(blockOf(raw, "slide-up").steps[0]!.declarations[1]!.value)).toBe("translateY({layout.spacing.md})")],
  ],
};
function blockOf(raw: R, name: string, prefix?: string): KeyframesBlock {
  const { value, entry, settings } = valueAndKind(raw, `animation.keyframes.${name}`);
  expect(entry.check!(value, {})).toBeUndefined();
  return (entry.print!(value, { ...settings, path: `animation.keyframes.${name}`, ...(prefix !== undefined && { prefix }) }) as PrintedBlock).block;
}
const load = async (file: string): Promise<R> => structuredClone((await import(/* @vite-ignore */ path.join(EXAMPLES, file))).default) as R;

describe.skipIf(!existsSync(EXAMPLES))("the reference examples: each printed value they state, each promised error", () => {
  for (const [file, rows] of Object.entries(SAYS))
    for (const [says, , assert] of rows)
      it(`${file}: ${says}`, async () => {
        expect(readFileSync(path.join(EXAMPLES, file), "utf8").includes(says), `the example says ${JSON.stringify(says)}`).toBe(true);
        assert(await load(file));
      });
  it("every shadow, font family, weight, stroke style and keyframes block the examples write passes its kind's check", async () => {
    let checked = 0;
    for (const dir of ["effects", "borders", "typography", "animation"])
      for (const file of readdirSync(path.join(EXAMPLES, dir)).filter((f) => f.endsWith(".ts"))) {
        const raw = await load(`${dir}/${file}`);
        for (const t of tokensOf(raw)) {
          const [domain, key] = t.path.split(".") as [string, string];
          const sub = SUBSYSTEMS.find((s) => s.key === domain);
          const spec = (sub?.schema as Record<string, Subsystem["schema"][string]> | undefined)?.[key];
          if (!sub || !spec || spec.tag !== "token" || !["shadow", "fontFamily", "fontWeight", "strokeStyle", "keyframes"].includes(spec.kind)) continue;
          const entry = sub.kinds![spec.kind]!;
          for (const v of [t.value, ...t.overrides.map((o) => o.value)]) {
            if (v.kind !== "literal" && v.kind !== "struct") continue;
            const value = v.kind === "literal" ? v.value : v;
            expect(entry.check!(value, {}), `${dir}/${file} ${t.path}`).toBeUndefined();
            if (spec.kind === "keyframes") printKeyframes(value);
            else entry.print!(value, {});
            checked++;
          }
        }
      }
    expect(checked).toBeGreaterThan(40);
  });
  it("the mutations: a shadow broken in an example is refused", async () => {
    const raw = await load("effects/03-shadow-scale.ts");
    expect((await messages(raw)).filter((m) => m.startsWith("error"))).toEqual([]);
    for (const [mutate, expectText] of [
      [(r: R) => { r.effects.shadow.sm.blur = -1; }, "below 0"],
      [(r: R) => { delete r.effects.shadow.sm.color; }, "color"],
      [(r: R) => { r.effects.shadow.sm = "0 1px 2px black"; }, "string"],
      [(r: R) => { r.effects.shadow.lg[1].color = "#000"; }, "literal colour"],
    ] as [(r: R) => void, string][]) {
      const m = structuredClone(raw);
      mutate(m);
      const out = (await messages(m)).filter((x) => x.startsWith("error")).join("\n");
      expect(out, expectText).toContain(expectText);
    }
  });
  it("the mutations: a font stack and a stroke style broken in an example are refused", async () => {
    const fam = await load("typography/02-type-tokens.ts");
    fam.typography.fontFamily.base = "'Inter, sans-serif";
    expect((await messages(fam)).join()).toContain("unclosed");
    const stroke = await load("borders/02-border-tokens.ts");
    stroke.borders.style = "wavy";
    expect((await messages(stroke)).join()).toContain("is not");
  });
  it("the mutations: keyframes given a mode or a scope value in an example are refused", async () => {
    const kf = await load("animation/05-keyframes.ts");
    expect((await messages(kf)).filter((m) => m.startsWith("error"))).toEqual([]);
    const moded = structuredClone(kf);
    moded.animation.keyframes["fade-in"] = { base: kf.animation.keyframes["fade-in"], modes: { theme: { dark: { from: { opacity: 0.5 }, to: { opacity: 1 } } } } };
    expect((await messages(moded)).join()).toContain("build.name-kind-revalued");
    const brand = await load("animation/10-brands.ts");
    expect((await messages(brand)).filter((m) => m.includes("name-kind"))).toEqual([]);
    brand.brands.snappy.animation.keyframes = { "fade-in": { from: { opacity: 0.3 }, to: { opacity: 1 } } };
    const out = (await messages(brand)).filter((m) => m.includes("name-kind"));
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("brands.snappy.animation.keyframes.fade-in");
    const broken = structuredClone(kf);
    broken.animation.keyframes["fade-in"] = { start: { opacity: 0 }, to: { opacity: 1 } };
    expect((await messages(broken)).join()).toMatch(/offset|keyframe/);
  });
});


// ---- step 100b: the review's fixes (Q635-Q640)

const full = async (theme: R): Promise<{ code: string; path: string; problem: string; fix?: string }[]> =>
  (await build({ format: 2, ...theme } as never, NONE)).messages.filter((m) => m.level !== "note") as never;
const fade = { from: { opacity: 0 }, to: { opacity: 1 } };

describe("5. what the grammar cannot see: the kind checks catch it, with the code and the fix (F1, F2, F10, F11)", () => {
  it("a number a keyframes property cannot take is a build error naming the fix, not a crash at print (F1)", async () => {
    const theme = { animation: { keyframes: { spin: { from: { rotate: 45 }, to: { rotate: "360deg" } } } } };
    expect(keyframesProblem({ from: { rotate: 45 } })).toEqual({ problem: "from.rotate: rotate takes an angle with its unit, not a number", fix: 'write rotate: "45deg"' });
    const m = (await full(theme)).filter((x) => x.problem.includes("rotate"));
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ code: "shape.out-of-range", path: "animation.keyframes.spin", fix: 'write rotate: "45deg"' });
    expect((await full({ animation: { keyframes: { f: { from: { filter: 4 } } } } })).map((x) => x.fix).join()).toContain('filter: "blur(4px)"');
  });
  it("a shadow length string may not be below 0 for blur, and a percentage is no shadow length (F2)", async () => {
    const p = (l: R): string => `${shadowProblem(layer(l))?.problem} | ${shadowProblem(layer(l))?.fix}`;
    expect(p({ blur: "-2px" })).toBe('the shadow layer blur "-2px" is below 0 | write 0 or more');
    expect(p({ blur: "50%" })).toContain("is a percentage");
    expect(p({ spread: "10%" })).toContain("is a percentage");
    expect(p({ offsetX: "-2px" })).toBe("undefined | undefined"); // a negative offset is fine
    const m = (await full({ colors: INK, effects: { shadow: { sm: layer({ blur: "-2px" }) } } })).filter((x) => x.path.startsWith("effects.shadow"));
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ code: "shape.out-of-range", fix: "write 0 or more" });
  });
  it("text that ends or changes a declaration is refused in a font stack and in a keyframes value (F10)", async () => {
    for (const bad of ["Inter; color: red", "Inter}", "x)", "Inter, serif !important", "Inter, (serif", "'Inter, serif"]) {
      const f = fontStackProblem(bad);
      expect(f, bad).toBeDefined();
      expect(f!.fix, bad).not.toBe("");
    }
    expect(fontStackProblem("Inter; color: red")!.problem).toContain('has a ";"');
    const kf = keyframesProblem({ from: { color: "red; } body { color: blue" } });
    expect(kf!.problem).toContain('has a ";"');
    expect(keyframesProblem({ from: { color: "red !important" } })!.problem).toContain('"!"');
    expect(keyframesProblem({ from: { transform: "translateY(1px" } })!.problem).toContain('"(" with no ")"');
    expect(keyframesProblem({ from: { transform: { join: ["translateY(", { ref: "layout.spacing.md" }, ")"] } } })).toBeUndefined(); // a join's parts are read whole
    const m = (await full({ typography: { fontFamily: { base: "Inter; color: red" } } })).filter((x) => x.code === "shape.out-of-range");
    expect(m).toHaveLength(1);
    expect(m[0]!.path).toBe("typography.fontFamily");
  });
  it("an unquoted family that is not identifiers needs quotes, and the fix says how (F10)", () => {
    expect(fontStackProblem("Inter 2, serif")).toEqual({ problem: 'the family "Inter 2" has "2", which is not an identifier, so it needs quotes', fix: "write \"'Inter 2'\" in quotes" });
    for (const ok of ["Playfair Display, serif", "'Inter 2', serif", '"Inter 2", serif', "-apple-system, BlinkMacSystemFont, sans-serif", "var(--font), serif"]) expect(fontStackProblem(ok), ok).toBeUndefined();
  });
  it("an inset that is a reference, a colour written as a css function, and currentcolor in any case (F11)", () => {
    expect(shadowProblem(layer({ inset: { ref: "effects.x" } }))!.problem).toBe("the shadow layer inset is a reference, not true or false");
    expect(shadowProblem(layer({ color: "rgb(0 0 0)" }))!.problem).toBe('the shadow layer colour "rgb(0 0 0)" is a literal colour');
    expect(shadowProblem(layer({ color: "currentcolor" }))).toBeUndefined();
    expect(shadowProblem(layer({ color: "CurrentColor" }))).toBeUndefined();
  });
});

describe("6. the name reference form (F7, Q636)", () => {
  it("a slot holding one token uses the slot's name, and a prefix is in front", () => {
    expect(referenceName("animation.keyframes", "df")).toBe("df-keyframes");
    expect(referenceName("animation.keyframes")).toBe("keyframes");
    expect(referenceName("animation.keyframes.fade-in", "df")).toBe("df-fade-in");
  });
  it("with no prefix a CSS keyword or a non-identifier is an error with a rename fix; nothing is escaped", () => {
    for (const n of ["none", "inherit", "initial", "unset", "default", "None"]) expect(() => referenceName(`animation.keyframes.${n}`), n).toThrow(/CSS keyword.*rename the token/);
    expect(() => referenceName("animation.keyframes.1up")).toThrow(/not a CSS identifier.*start with a letter/);
    expect(referenceName("animation.keyframes.none", "df")).toBe("df-none");
    expect(referenceName("animation.keyframes.1up", "df")).toBe("df-1up");
    expect(referenceNameProblem("animation.keyframes.fade-in")).toBeUndefined();
  });
  it("an alias of a keyframes token prints the target's name: no second block", async () => {
    const raw = { animation: { keyframes: { "fade-in": fade, appear: { ref: "animation.keyframes.fade-in" } } } };
    const tokens = tokensOf(raw);
    expect(await full(raw)).toEqual([]);
    expect(referenceName("animation.keyframes.appear", "df", tokens)).toBe("df-fade-in");
    expect(referenceName("animation.keyframes.fade-in", "df", tokens)).toBe("df-fade-in");
    const alias = tokens.find((t) => t.path === "animation.keyframes.appear")!;
    expect(() => printKeyframes(alias.value)).toThrow(/an alias prints its target's block/);
  });
});

describe("7. a scope and a mode that re-value a name kind (Q635, F13)", () => {
  const base = { animation: { keyframes: { "fade-in": fade } } };
  const named = async (t: R) => (await full(t)).filter((x) => x.code === "build.name-kind-revalued");
  it("a restatement in another order is the same value; a brand adding a keyframes token is its own", async () => {
    expect(await named({ ...base, brands: { snappy: { animation: { keyframes: { "fade-in": { to: { opacity: 1 }, from: { opacity: 0 } } } } } } })).toEqual([]);
    expect(await named({ ...base, brands: { snappy: { animation: { keyframes: { wobble: { from: { rotate: "0deg" }, to: { rotate: "5deg" } } } } } } })).toEqual([]);
  });
  it("the message names the brand in its text and the fix comes from the kind", async () => {
    const m = await named({ ...base, brands: { snappy: { animation: { keyframes: { "fade-in": { from: { opacity: 0.2 }, to: { opacity: 1 } } } } } } });
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toBe("brands.snappy.animation.keyframes.fade-in is read by its name, and this scope gives it another value than the theme's");
    expect(m[0]!.fix).toContain("remove it from the scope.");
    expect(m[0]!.fix).toContain("a scope or a mode changes the values the block reads");
    expect(SUBSYSTEMS.every((x) => Object.values(x.kinds ?? {}).every((k) => k.revaluedFix === undefined || k.reference === "name"))).toBe(true);
  });
  it("a mode on a keyframes token: code, path and the fix text", async () => {
    const m = await named({ animation: { keyframes: { "fade-in": { base: fade, modes: { theme: { dark: { from: { opacity: 0.5 }, to: { opacity: 1 } } } } } } } });
    expect(m).toHaveLength(1);
    expect(m[0]!.path).toBe("animation.keyframes.fade-in.modes.theme.dark");
    expect(m[0]!.fix).toBe("write animation.keyframes.fade-in once, with no modes, theme table or width table; a name cannot follow a mode. a keyframes block is the theme's and is read by name; a scope or a mode changes the values the block reads (a layout.spacing token a step refs), not the block");
  });
});

describe("8. the golden's three shadows, from a real build, print what the golden holds (spec 72 P11)", () => {
  const raw = {
    colors: { neutral: { "ink-10": "#111111", "ink-6": "#222222" }, focus: "#0066ff" },
    effects: {
      shadow: {
        base: { offsetX: 0, offsetY: 4, blur: 8, spread: -2, color: { ref: "colors.neutral.ink-10" } },
        sm: [
          { offsetX: 0, offsetY: 1, blur: 2, spread: 0, color: { ref: "colors.neutral.ink-6" } },
          { offsetX: 0, offsetY: 1, blur: 3, spread: 0, color: { ref: "colors.neutral.ink-10" } },
        ],
        focus: { offsetX: 0, offsetY: 0, blur: 0, spread: 3, color: { ref: "colors.focus" } },
      },
    },
  };
  const css = readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "../../theme-fixtures/golden/expected/css-only/theme.css"), "utf8");
  const asVar = (t: string): string => t.replace(/\{colors\.([a-z0-9.-]+)\}/g, (_, p: string) => `var(${varName(`colors.${p}`, "df")})`);
  it.each([
    ["effects.shadow", "0 4px 8px -2px {colors.neutral.ink-10}", "--df-shadow"],
    ["effects.shadow.sm", "0 1px 2px {colors.neutral.ink-6}, 0 1px 3px {colors.neutral.ink-10}", "--df-shadow-sm"],
    ["effects.shadow.focus", "0 0 0 3px {colors.focus}", "--df-shadow-focus"],
  ])("%s prints %s, the line the golden holds", (token, text, variable) => {
    expect(printed(raw, token)).toBe(text);
    expect(css.includes(`${variable}: ${asVar(text)};`), `the golden holds ${variable}`).toBe(true);
  });
});
