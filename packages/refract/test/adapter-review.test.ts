// Step 117c (M1.T4.S2 review fixes, part 1; Q744-Q751): core's form for a generator's steps, the narrowed entry, values with their units, the instance checks.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import type { File } from "../src/adapter";
import { build } from "../src/build";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const KINDS = [...FIRST_PARTY_KINDS];
const make = (print: (ctx: R, core: R, model: R) => readonly File[], name = "probe", cascade: "tokens" | "layers" = "layers") =>
  defineAdapter({ name, capabilities: { kinds: KINDS, cascade }, print: (model, core, ctx) => print(ctx as never, core as never, model as never) });
const theme = (extra: R = {}): R => ({ format: 2, colors: { ink: "#111111" }, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } }, ...extra });
const errs = (r: { messages: { level: string; code: string; path: string }[] }): string[] => r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);

describe("Q744: a generator's step prints its value unless it is in a live tree", () => {
  it("the worked example: every step a generator made is resolved, the 13 scale steps and the two seed-equal ladder steps included", async () => {
    const worked = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const r = await build(worked, { adapters: [] } as never);
    const steps = r.model!.tokens.filter((t) => t.source !== t.path);
    expect(steps.length).toBeGreaterThan(40);
    expect(steps.filter((t) => t.form?.css !== "resolved").map((t) => t.path)).toEqual([]);
    expect(steps.filter((t) => t.source!.endsWith(".scale")).length).toBeGreaterThanOrEqual(13);
    const pins = steps.filter((t) => t.value.kind === "ref");
    expect(pins.map((t) => t.path)).toEqual(expect.arrayContaining(["colors.blue.500", "colors.red.500"]));
    expect(pins.every((t) => t.form?.css === "resolved")).toBe(true);
    // an authored alias stays an expression
    expect(r.model!.tokens.find((t) => t.path === "colors.accent")!.form?.css).toBe("expression");
  });
  it("a live scale's steps are expressions", async () => {
    const r = await build(theme({ layout: { spacing: { base: 4, live: true, scale: { sm: 2, md: 4 } } } }), { adapters: [] } as never);
    expect(errs(r)).toEqual([]);
    const sm = r.model!.tokens.find((t) => t.path === "layout.spacing.sm")!;
    expect(sm.form?.css).toBe("expression");
  });
});

describe("Q747, Q748, Q750: the entry's narrowed fields, values with units, easings", () => {
  it("print and fields instead of form, derivation instead of expression, no unit field; lengths in the slot's unit, times in ms", async () => {
    let seen: R = {};
    const probe = make((_c, core, model) => {
      seen = Object.fromEntries((core.values(model) as R[]).map((e) => [e.path, e]));
      return [];
    });
    const t = theme({ typography: { fontSize: { unit: "rem", base: 16, scale: { sm: 0.875 } } }, animation: { duration: { base: 200 }, easing: { base: "cubic-bezier(0.2, 0, 0, 1)" } }, effects: { shadow: { card: { offsetX: 0, offsetY: 2, blur: 4, color: { ref: "colors.ink" } } } } });
    const r = await build(t, { adapters: [{ use: probe }] } as never);
    expect(errs(r)).toEqual([]);
    const e = seen["typography.fontSize.sm"];
    expect(Object.keys(e).sort()).toEqual(expect.not.arrayContaining(["form", "expression", "unit"]));
    expect(e.print).toBe("resolved");
    expect(e.value).toEqual({ kind: "length", value: 0.875, unit: "rem" });
    expect(seen["layout.spacing"].value).toEqual({ kind: "length", value: 4, unit: "px" });
    expect(seen["animation.duration"].value).toEqual({ kind: "time", value: 200, unit: "ms" });
    expect(seen["effects.shadow.card"].print).toBe("expression");
    expect(seen["effects.shadow.card"].fields.color).toBe("expression");
    expect(seen["effects.shadow.card"].derivation.kind).toBe("struct");
    expect(seen["colors.ink"].derivation).toBeUndefined();
  });
  it("an easing the easing kind parses is a known value: a token adapter gets its text, and strict has nothing to say", async () => {
    let seen: R = {};
    const probe = make((_c, core, model) => ((seen = Object.fromEntries((core.values(model) as R[]).map((e) => [e.path, e]))), []), "probe", "tokens");
    const r = await build(theme({ animation: { easing: { base: "cubic-bezier(0.2, 0, 0, 1)", out: "ease-out" } } }), { adapters: [{ use: probe }] } as never, { strict: true });
    expect(r.messages.filter((m) => m.code === "adapter.unknowable")).toEqual([]);
    expect(seen["animation.easing"].value).toEqual({ kind: "easing", value: "cubic-bezier(0.2, 0, 0, 1)" });
    expect(seen["animation.easing.out"].value).toEqual({ kind: "easing", value: "ease-out" });
  });
});

describe("Q749, Q751, F11: instance names", () => {
  it("an inline adapter named like a built-in is no clash with itself", async () => {
    const r = await build(theme(), { adapters: [{ use: make(() => [{ path: "a.txt", contents: "a" }], "css") }] } as never);
    expect(errs(r)).toEqual([]);
    expect(Object.keys(r.outputs)).toEqual(["css"]);
  });
  it("two instances of one adapter get their own ctx.name and options", async () => {
    const seen: R[] = [];
    const probe = make((ctx) => (seen.push({ name: ctx.name, options: ctx.options }), [{ path: `${ctx.name}.txt`, contents: String(ctx.options["x"]) }]), "probe");
    const r = await build(theme(), { adapters: [{ use: probe, name: "one", x: 1 }, { use: probe, name: "two", x: 2 }] } as never);
    expect(errs(r)).toEqual([]);
    expect(seen.map((s) => [s.name, s.options.x]).sort()).toEqual([["one", 1], ["two", 2]]);
    expect(r.outputs).toEqual({ one: { "one.txt": "1" }, two: { "two.txt": "2" } });
  });
});

describe("F7, F10, F12: the instance checks", () => {
  it("a forged mark fails its instance and the others still print", async () => {
    const forged = { [Symbol.for("@refractkit/core/adapter")]: true, name: "forged", print: () => [] };
    const good = make(() => [{ path: "a.txt", contents: "a" }], "good");
    const r = await build(theme(), { adapters: [{ use: forged }, { use: good }] } as never);
    expect(errs(r)).toEqual(["adapter.failed adapters[0]"]);
    expect(Object.keys(r.outputs)).toEqual(["good"]);
  });
  it("ctx.report takes the three levels and a registered code or one in the adapter's namespace; a brand's path is under brands.<name>", async () => {
    const say = (code: string, level: string) => make((ctx) => (ctx.report({ code, path: "colors.ink", level, problem: "p", fix: "f" }), []), "say");
    expect(errs(await build(theme(), { adapters: [{ use: say("say.thing", "loud") }] } as never))).toEqual(["adapter.failed adapters[0]"]);
    expect(errs(await build(theme(), { adapters: [{ use: say("other.thing", "warning") }] } as never))).toEqual(["adapter.failed adapters[0]"]);
    const ok = await build(theme({ brands: { ocean: { colors: { ink: "#0369a1" } } } }), { brands: "island", adapters: [{ use: say("say.thing", "warning") }] } as never);
    expect(ok.messages.filter((m) => m.code === "say.thing").map((m) => m.path)).toEqual(["brands.ocean.colors.ink", "colors.ink"]); // the brands print first, the theme last (Q758)
  });
  it("an unknowable token a brand inherits is reported once, at the theme", async () => {
    const tok = make(() => [], "tok", "tokens");
    const r = await build(theme({ layout: { spacing: { base: 4 }, sizes: { fit: "min(100%, 72rem)" } }, brands: { ocean: { colors: { ink: "#0369a1" } } } }), { brands: "island", adapters: [{ use: tok }] } as never);
    expect(r.messages.filter((m) => m.code === "adapter.unknowable").map((m) => m.path)).toEqual(["layout.sizes.fit"]);
  });
  it("config.adapter-unchecked only when the adapter gave no options schema, and it names the adapter", async () => {
    const r = await build(theme(), { adapters: [{ use: make(() => [], "plain"), x: 1 }] } as never);
    const m = r.messages.find((x) => x.code === "config.adapter-unchecked")!;
    expect(m.problem).toContain('"plain"');
  });
  it("skip of a kind the adapter prints is a warning naming it", async () => {
    const r = await build(theme(), { adapters: [{ use: make(() => [], "p"), skip: ["color"] }] } as never);
    const m = r.messages.find((x) => x.code === "adapter.skip-supported")!;
    expect(m.level).toBe("warning");
    expect(m.problem).toContain("color");
  });
});
