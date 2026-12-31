// Step 117a (M1.T4.S2 part 1): the tier-1 output interface at the source: `core.values()` entries (modes over `dep` only, `when` descriptors, alias, derivation, source), `valueAt` on a
// model the build did not make, `core.spell`, `core.walk`, and the `./adapter` entry's one runtime export. The toy adapter (packages/toy-adapter) proves the same through the built exports.
import { describe, expect, it } from "vitest";
import * as entry from "../src/adapter";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import { BASE_KINDS } from "../src/core/kinds";
import { SUBSYSTEMS } from "../src/subsystems";
import type { Core, EntryValue, ValueEntry } from "../src/adapter";
import { build } from "../src/build";
import { NAMESPACES } from "./var-name";
import { createCore } from "../src/core/build/adapter-core";
import { valueAt } from "../src/core/build/values";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const theme: R = {
  format: 2,
  breakpoints: { sm: 600, md: 900 },
  modes: { theme: ["light", "dark"], tone: ["calm", "loud"] },
  colors: {
    ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
    soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] },
    alias: { ref: "colors.ink" },
    plain: "#336699",
    cur: "currentColor",
  },
  layout: { gutters: { base: 16, at: { md: 24 }, modes: { tone: { loud: 20 } } } },
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const model = async (): Promise<any> => (await build(theme, { adapters: [] } as never)).model!;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const byPath = (core: Core, m: any): Record<string, ValueEntry> => Object.fromEntries(core.values(m).map((e) => [e.path, e]));

describe("core.values(): one entry per token, in path order", () => {
  it("modes are over the modes the value depends on (dep), never the full product", async () => {
    const m = await model();
    const core = createCore();
    const e = byPath(core, m);
    expect(core.values(m).map((x) => x.path)).toEqual(m.tokens.map((t: { path: string }) => t.path));
    expect(e["colors.ink"]!.modes.map((x) => x.combo)).toEqual([{ theme: "light" }, { theme: "dark" }]);
    expect(e["colors.plain"]!.modes).toEqual([]);
    expect(e["layout.gutters"]!.modes.map((x) => x.combo)).toEqual([{ tone: "calm" }, { tone: "loud" }]);
    expect(e["layout.gutters"]!.modes.map((x) => x.value)).toEqual([{ kind: "length", value: 16, unit: "px" }, { kind: "length", value: 20, unit: "px" }]);
  });
  it("a width entry is a `when` with a neutral window; a mode's value that beats it is said at the width too", async () => {
    const e = byPath(createCore(), await model());
    expect(e["layout.gutters"]!.when).toEqual([
      { condition: { kind: "at", min: 900, unit: "px" }, value: { kind: "length", value: 24, unit: "px" } },
      { condition: { kind: "at", min: 900, unit: "px" }, combo: { tone: "loud" }, value: { kind: "length", value: 20, unit: "px" }, via: "layout.gutters" },
    ]);
  });
  it("`modes` and `when` read by the documented rule give the token's value under every combination, at every width", async () => {
    const theme = {
      format: 2, breakpoints: { sm: 400, md: 700, lg: 1000 }, modes: { theme: ["light", "dark"], density: ["cozy", "compact"] },
      colors: {
        ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } }, at: { md: "#222222" } },
        both: { base: "#101010", at: { sm: "#202020", lg: "#303030" }, modes: { theme: { dark: { base: "#404040", at: { md: "#505050" } } }, density: { compact: { base: "#606060", modes: { theme: { dark: "#616161" } } } } } },
        first: { base: "#707070", modes: { theme: { light: "#808080" } }, at: { md: "#909090" } },
        link: { ref: "colors.both" }, far: { base: { ref: "colors.link" }, at: { lg: { ref: "colors.ink" } } },
      },
    };
    const m = (await build(theme as never, { adapters: [] } as never)).model as never;
    const core = createCore();
    let asked = 0;
    for (const e of core.values(m))
      for (const t of ["light", "dark"]) for (const density of ["cozy", "compact"]) for (const width of [0, 399, 400, 700, 999, 1000, 2000]) {
        const all: Record<string, string> = { theme: t, density };
        const size = (c: object = {}): number => (Object.entries(c).every(([k, v]) => all[k] === v) ? Object.keys(c).length : -1);
        let value = e.modes.find((x) => size(x.combo) >= 0)?.value ?? e.value;
        let most = 0;
        for (const w of e.when) if (size(w.combo) >= most && (w.condition.min ?? 0) <= width && width < (w.condition.max ?? Infinity)) [value, most] = [w.value, size(w.combo)];
        expect(value, `${e.path} ${JSON.stringify(all)} ${width}`).toEqual(core.valueAt(m, e.path, all, { width }));
        asked++;
      }
    expect(asked).toBeGreaterThan(130);
  });
  it("an entry's alias and derivation are what holds at the defaults, as its value; `entryAt` gives another mode's", async () => {
    const colors = { a: "#111111", b: "#222222", c: "#333333", t: { base: { ref: "colors.a" }, modes: { theme: { light: { ref: "colors.b" }, dark: { ref: "colors.c" } } } } };
    const m = (await build({ format: 2, modes: { theme: ["light", "dark"] }, colors } as never, { adapters: [] } as never)).model as never;
    const core = createCore();
    const t = core.values(m).find((e) => e.path === "colors.t")!;
    expect([t.alias, core.entryAt(m, "colors.t")!.alias, core.entryAt(m, "colors.t", { theme: "dark" })!.alias, core.entryAt(m, "colors.t", { theme: "" })!.alias]).toEqual(["colors.b", "colors.b", "colors.c", "colors.a"]);
    expect(t.value).toEqual(core.valueAt(m, "colors.b"));
  });
  it("a mode the theme does not have, or a value the mode does not have, throws and is noted", async () => {
    const m = (await build({ format: 2, modes: { theme: ["light", "dark"], contrast: [true] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" }, contrast: { true: { base: "#000000", modes: { theme: { dark: "#ffffff" } } } } } } } } as never, { adapters: [] } as never)).model as never;
    const missed: Error[] = [];
    const core = createCore(new Set(), "tokens", {}, missed);
    for (const read of [core.valueAt, core.entryAt]) {
      expect(() => read(m, "colors.ink", { theme: "nope" })).toThrow('the mode "theme" has no value "nope"');
      expect(() => read(m, "colors.ink", { contrst: true })).toThrow('the theme has no mode "contrst"');
      expect(() => read(m, "colors.ink", { contrast: "true" })).toThrow('the mode "contrast" has no value "true"');
      expect(read(m, "colors.ink", { theme: "dark", contrast: false })).toBeDefined();
    }
    core.entryAt(m, "colors.ink", { contrast: true });
    expect(() => core.entryAt(m, "colors.ink", { contrast: "true" })).toThrow('has no value "true"'); // also after the on value was read
    expect(missed.map((e) => (e as { fix?: string }).fix).slice(0, 2)).toEqual(['use one of: "light", "dark"', 'use one of: "theme", "contrast"']);
  });
  it("a layer's timing function is an easing for an adapter without CSS: a curve, a keyword, written and read; the CSS one gets its text", async () => {
    const curve = "cubic-bezier(0.2, 0, 0, 1)";
    const t = (timingFunction: unknown): object => ({ property: "opacity", duration: 200, timingFunction });
    const theme = { format: 2, animation: { duration: { base: 200 }, easing: { c: curve }, transitions: { mixed: [t(curve), t("ease-in"), t("steps(4, end)")], read: t({ ref: "animation.easing.c" }), text: { ...t(curve), duration: "calc(1s + 2s)" } } } };
    const r = await build(theme as never, { adapters: [] } as never);
    expect(r.messages.filter((x) => x.level === "error")).toEqual([]);
    const of = (cascade: "layers" | "tokens", path: string): unknown => {
      const e = createCore(new Set(), cascade).values(r.model!).find((x) => x.path === `animation.transitions.${path}`)!;
      return (e.value as { value: { timingFunction: unknown }[] } | undefined)?.value.map((l) => l.timingFunction);
    };
    const easing = (value: string): object => ({ kind: "easing", value });
    expect(of("tokens", "mixed")).toEqual([easing(curve), easing("ease-in"), easing("steps(4, end)")]);
    expect(of("tokens", "read")).toEqual([easing(curve)]);
    expect(of("tokens", "text")).toBeUndefined();
    expect(of("layers", "mixed")).not.toContainEqual(easing(curve));
  });
  it("`EntryValue` is closed: every value of a token, and every field in it, is one of its kinds and has that kind's form", async () => {
    const theme = {
      format: 2, colors: { a: "#111111", g: "#ffffff" },
      layout: { spacing: { base: 4, room: "clamp(1rem, 2vw, 2rem)" }, aspectRatio: { wide: "16 / 9" } },
      effects: {
        shadow: { base: "none", two: [{ offsetX: 0, offsetY: 1, blur: 2, spread: 0, color: { ref: "colors.a" }, inset: true }, { offsetY: 2, blur: "1rem", color: "currentColor" }] },
        gradient: { base: "none", r: { type: "radial", shape: "circle", position: [0.5, 0.25], stops: [{ color: { ref: "colors.a" }, position: 0 }, { color: { ref: "colors.g" }, position: 1 }] } },
      },
      animation: {
        duration: { base: 200 }, easing: { base: "ease", c: "cubic-bezier(0.2, 0, 0, 1)" },
        transitions: { base: "none", t: [{ property: ["opacity", "color"], duration: { ref: "animation.duration" }, timingFunction: { ref: "animation.easing" }, delay: 50 }], curve: [{ property: "opacity", duration: 200, timingFunction: "cubic-bezier(0.2, 0, 0, 1)" }, { property: "color", duration: 200, timingFunction: "ease-in" }], read: { property: "opacity", duration: 200, timingFunction: { ref: "animation.easing.c" } } },
        keyframes: { spin: { from: { opacity: 0, transform: "rotate(0deg)" }, to: { opacity: 1 } } },
        animations: { base: "none", s: { keyframes: { ref: "animation.keyframes.spin" }, duration: 200, iterationCount: "infinite" } },
      },
    };
    const r = await build(theme as never, { adapters: [] } as never);
    expect(r.messages.filter((x) => x.level === "error")).toEqual([]);
    const seen = new Set<string>();
    const form = (v: EntryValue): boolean => {
      seen.add(v.kind);
      switch (v.kind) {
        case "color": return typeof v.value.l === "number";
        case "length": return typeof v.value === "number" && typeof v.unit === "string";
        case "number": return typeof v.value === "number";
        case "time": return typeof v.value === "number" && v.unit === "ms";
        case "string": case "easing": return typeof v.value === "string";
        case "boolean": return typeof v.value === "boolean";
        case "css": return typeof v.text === "string";
        case "list": return v.value.every((x) => typeof x === "string" || typeof x === "number");
        case "shadow": case "transition": case "gradient": case "animation": case "keyframes": case "gradient.stop": case "keyframes.stop":
          return v.value.every((layer) => Object.values(layer).every(form));
        default: return ((_: never) => false)(v);
      }
    };
    for (const e of createCore(new Set(), "layers").values(r.model as never)) expect(e.value === undefined || form(e.value), e.path).toBe(true);
    expect([...seen].sort()).toEqual(["animation", "boolean", "color", "css", "easing", "gradient", "gradient.stop", "keyframes", "keyframes.stop", "length", "list", "number", "shadow", "string", "time", "transition"]);
  });
  it("a width entry that is a reference carries its expression and form, as an entry does (step 265)", async () => {
    const m = (await build({ format: 2, breakpoints: { md: 900 }, layout: { spacing: { base: 4, scale: { sm: 2, xl: 8 }, inset: { base: { ref: "layout.spacing.sm" }, at: { md: { ref: "layout.spacing.xl" } } } } } } as never, { adapters: [] } as never)).model!;
    const w = byPath(createCore(), m as never)["layout.spacing.inset"]!.when[0]!;
    expect(w.derivation).toEqual({ kind: "ref", path: "layout.spacing.xl" });
    expect(w.print).toBe("expression");
    expect(w.value).toMatchObject({ kind: "length", value: 32 });
  });
  it("alias, derivation and source; a keyword colour has no value", async () => {
    const e = byPath(createCore(), await model());
    expect(e["colors.alias"]!.alias).toBe("colors.ink");
    expect(e["colors.soft"]!.alias).toBeUndefined();
    expect(e["colors.soft"]!.derivation).toMatchObject({ kind: "derive", fn: "alpha" });
    expect(e["colors.plain"]!.derivation).toBeUndefined();
    expect(e["colors.plain"]!.source).toBe("colors.plain");
    expect(e["colors.cur"]!.value).toBeUndefined();
    expect(e["colors.plain"]!.value).toMatchObject({ kind: "color", value: { alpha: 1 } });
  });
  it("a kind in skip is left out", async () => {
    const e = byPath(createCore(new Set(["color"])), await model());
    expect(Object.keys(e)).toEqual(["layout.gutters"]);
  });
});

describe("helpers come from the build that made the model", () => {
  it("entryAt gives the entry under a combination: its value, form and expression, and is the same object on a second ask (Q776)", async () => {
    const m = await model();
    const core = createCore();
    const dark = core.entryAt(m, "colors.ink", { theme: "dark" })!;
    expect(dark.value).toMatchObject({ kind: "color" });
    expect(dark.modes).toEqual([]);
    expect(dark.value).toEqual(core.valueAt(m, "colors.ink", { theme: "dark" }));
    expect(dark.value).not.toEqual(core.entryAt(m, "colors.ink", { theme: "light" })!.value);
    expect(core.entryAt(m, "colors.ink", { theme: "dark" })).toBe(dark);
    expect(core.entryAt(m, "colors.alias")!.alias).toBe("colors.ink");
    expect(core.entryAt(m, "colors.plain")!.derivation).toBeUndefined();
    expect(core.entryAt(m, "colors.nope")).toBeUndefined();
    expect(() => core.entryAt({ ...m }, "colors.ink")).toThrow(/was not built by the build/);
  });
  it("valueAt answers for a built model and throws for another", async () => {
    const m = await model();
    expect(valueAt(m, "colors.ink", { theme: "dark" })).toMatchObject({ kind: "color" });
    expect(valueAt(m, "colors.nope")).toBeUndefined();
    expect(() => valueAt({ ...m }, "colors.ink")).toThrow(/was not built by the build/);
    expect(() => createCore().values({ ...m })).toThrow(/was not built by the build/);
    expect(() => createCore().valueAt({ ...m }, "colors.ink")).toThrow(/was not built by the build/);
  });
  it("spell: hex, rgb and oklch of a computed colour, from the value or the typed value; a keyword is refused", async () => {
    const m = await model();
    const core = createCore();
    const v = core.valueAt(m, "colors.plain")!;
    expect(core.spell(v, "hex")).toBe("#336699");
    expect(core.spell(v.kind === "color" ? v.value : (undefined as never), "rgb")).toBe("rgb(51 102 153)");
    expect(core.spell(v, "oklch")).toMatch(/^oklch\(/);
    expect(() => core.spell({ kind: "color", value: "currentColor" } as never, "hex")).toThrow(/numeric value/);
  });
  it("walk visits parents first, arguments and fallbacks included, and a visitor may skip a node's children", async () => {
    const e = byPath(createCore(), await model())["colors.soft"]!.derivation!;
    const seen: string[] = [];
    createCore().walk(e, (n) => void seen.push(n.kind === "derive" ? n.fn : n.kind === "ref" ? n.path : n.kind));
    expect(seen).toEqual(["alpha", "colors.ink", "literal"]);
    const skipped: string[] = [];
    createCore().walk(e, (n) => (skipped.push(n.kind), n.kind !== "derive"));
    expect(skipped).toEqual(["derive"]);
  });
  it("the names are on core (`variableName` and `pxSeedName` only there, bound to the build's table), the same functions", () => {
    const core = createCore(new Set(), "tokens", NAMESPACES);
    expect(core.variableName("colors.brand.600", { prefix: "df" })).toBe("--df-color-brand-600");
    expect(core.variableName("colors.brand.600", { prefix: "df", namespaces: {} })).toBe("--df-colors-brand-600");
    expect(core.identifier("colors.brand.600")).toBe("colors.brand._600");
    expect(core.segments("a.b")).toEqual(["a", "b"]);
  });
});

describe("the ./adapter entry", () => {
  it("has defineAdapter as its one runtime function besides the names and the guards (and the list of first-party kinds)", () => {
    const names = ["anchorName", "attributeName", "boundPx", "rangePx", "camel", "className", "componentVarName", "containerAnchorName", "identifier", "kebab", "keyframesName", "layerNames", "mixinVarName", "modeAttributeName", "partVarName", "segments", "toggleName"];
    const rest = ["BANDS", "CORE_STATE_MEMBERS", "FIRST_PARTY_KINDS", "GROUP_PART", "isA11yEnv", "isColor", "isLength", "isNumber", "isString"];
    expect(Object.keys(entry).sort()).toEqual([...names, ...rest, "defineAdapter"].sort());
    expect(entry.defineAdapter).toBe(defineAdapter);
  });
  it("the adapter it returns is frozen and marked, so build() accepts it from another copy of core", () => {
    const a = defineAdapter({ name: "x", capabilities: { kinds: [], cascade: "tokens" }, print: () => [] });
    expect(Object.isFrozen(a)).toBe(true);
    expect((a as unknown as Record<symbol, unknown>)[Symbol.for("@refractkit/core/adapter")]).toBe(true);
  });
});

describe("FIRST_PARTY_KINDS", () => {
  it("lists every kind core's base kinds and the subsystems register, by the name the model gives a token of it (Q1118)", () => {
    const registered = [...Object.entries(BASE_KINDS).map(([k, v]) => (v as { model?: string }).model ?? k), ...SUBSYSTEMS.flatMap((s) => Object.keys((s as { kinds?: object }).kinds ?? {}))];
    expect(registered.length).toBeGreaterThan(15);
    expect(registered.filter((k) => !(FIRST_PARTY_KINDS as readonly string[]).includes(k))).toEqual([]);
  });
});
