// M1.T3.S1: the eight hooks as a checked contract (ADR 0008 decisions 2-5): the hook table, the registry's uniqueness, the order core calls them in, a frozen slice and
// context, and the `tokens` hook wired end to end by a toy subsystem.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { RefractConfig } from "../src/config";
import { checkRegistry, createBuild, defineSubsystem, grammar, HOOKS, rawThemeOf, token } from "../src/core/index";
import { CORE_SUBSYSTEM } from "../src/core/registry";
import { colors } from "../src/subsystems/colors/index";
import type { HookContext, Slice, Subsystem } from "../src/core/index";
import type { Token } from "../src/core/model/types";
import { SUBSYSTEMS } from "../src/subsystems/index";

const NONE = { adapters: [] } as unknown as RefractConfig;
const speed = { literal: grammar.literalOf({ string: (s: Parameters<typeof grammar.keywordString>[0]) => grammar.keywordString(s, ["slow", "fast"], "a speed keyword"), numberFix: "write slow or fast" }) };
const tk = (path: string, kind: string, value: string): Token => ({ path, kind, value: { kind: "literal", value: { kind: "string", value } }, overrides: [], rawPath: path });
/** A toy subsystem over the base kinds; `extra` adds hooks. */
const toy = (key: string, extra: Record<string, unknown> = {}): Subsystem => defineSubsystem({ key, schema: { a: token("number") }, ...extra } as never) as Subsystem;
const builder = (subs: readonly Subsystem[]) => createBuild(subs);
const gen = (name: string, extra: Record<string, unknown> = {}) => ({ [name]: { for: "ladder", curveOf: () => name, expand: () => [], ...extra } });

describe("1. the hook table is checked at defineSubsystem", () => {
  it("names the eight hooks of ADR 0008 decision 3", () => {
    expect(HOOKS).toEqual(["schema", "kinds", "tokens", "generators", "functions", "catalogue", "structures", "checks"]);
  });
  it("an unknown hook throws, naming the subsystem and the hook, with the near hint", () => {
    expect(() => toy("x", { token: () => [] })).toThrow(/x\.token: unknown hook \(did you mean "tokens"\?\)/);
    expect(() => toy("x", { hooks: {} })).toThrow(/x\.hooks: unknown hook/);
  });
  it("a hook of the wrong shape throws, naming the hook", () => {
    expect(() => toy("x", { tokens: 3 })).toThrow(/x\.tokens: a function/);
    expect(() => toy("x", { structures: "no" })).toThrow(/x\.structures: a function/);
    expect(() => toy("x", { tokens: (_a: unknown, _b: unknown, _c: unknown) => [] })).toThrow(/x\.tokens: takes the slice and the context only, not 3 arguments/);
    expect(() => toy("x", { generators: { table: { for: "ladder", expand: () => [] } } })).toThrow(/x\.generators\.table: an entry is \{ for: string, curveOf: function, expand: function \}/);
    expect(() => toy("x", { functions: { f: { returns: "number" } } })).toThrow(/x\.functions\.f: an entry is \{ returns: string, js: function \}/);
    expect(() => toy("x", { catalogue: [] })).toThrow(/x\.catalogue: an object of name → entry/);
    expect(() => toy("x", { catalogue: { gap: 1 } })).toThrow(/x\.catalogue\.gap: an entry is an object/);
    expect(() => toy("x", { checks: { c: { sort: "later", run: () => [] } } })).toThrow(/x\.checks\.c: an entry is \{ sort: "build" \| "audit", run: function \}/);
    expect(() => toy("x", { kinds: [] })).toThrow(/x\.kinds: an object of kind entries/);
    expect(() => toy("x", { kinds: { speed: { chek: () => true } } })).toThrow(/x\.kinds\.speed: unknown field "chek" \(did you mean "check"\?\)/);
    expect(() => toy("x", { kinds: { speed: { normalize: 1 } } })).toThrow(/x\.kinds\.speed\.normalize: a function/);
    expect(() => toy("x", { kinds: { speed: { fold: false } } })).toThrow(/x\.kinds\.speed\.fold: true, or absent/);
  });
  it("a schema is required", () => {
    expect(() => defineSubsystem({ key: "x" } as never)).toThrow(/x\.schema: required/);
  });
  it("every hook, well formed, is accepted; the six shipped subsystems still are", () => {
    const ok = toy("x", {
      kinds: { speed: { ...speed, fold: true, normalize: (v: unknown) => v, check: () => true, print: () => "" } },
      tokens: () => [],
      generators: gen("table"),
      functions: { double: { returns: "number", js: (n: number) => n * 2 } },
      catalogue: { gap: { shorts: ["gap"], domains: ["x.a"] }, inset: {} },
      structures: () => [],
      checks: { c: { sort: "build", run: () => [] } },
    });
    expect(Object.keys(ok).filter((k) => k !== "key").sort()).toEqual([...HOOKS].sort());
    expect(SUBSYSTEMS.map((s) => s.key)).toEqual(["colors", "typography", "layout", "borders", "effects", "animation"]);
  });
});

describe("2. the registry: one ordered list, unique at start-up", () => {
  it("the six shipped subsystems pass, in the token order", () => {
    expect(() => checkRegistry(SUBSYSTEMS)).not.toThrow();
    expect(SUBSYSTEMS.map((s) => s.key)).toEqual(["colors", "typography", "layout", "borders", "effects", "animation"]);
  });
  it("two subsystems with one key", () => {
    expect(() => checkRegistry([toy("x"), toy("x")])).toThrow(/two subsystems share the key "x"/);
  });
  it("a kind, function, generator or CSS property registered twice names both owners", () => {
    const kind = (k: string) => toy(k, { kinds: { speed } });
    expect(() => checkRegistry([kind("a"), kind("b")])).toThrow(/kind "speed" is registered by both a and b/);
    const fn = (k: string) => toy(k, { functions: { double: { returns: "number", js: () => 1 } } });
    expect(() => checkRegistry([fn("a"), fn("b")])).toThrow(/function "double" is registered by both a and b/);
    const g = (k: string) => toy(k, { generators: gen("table") });
    expect(() => checkRegistry([g("a"), g("b")])).toThrow(/generator "table" is registered by both a and b/);
    const prop = (k: string, p: string, short: string) => toy(k, { catalogue: { [p]: { shorts: [short], domains: [`${k}.a`] } } });
    expect(() => checkRegistry([prop("a", "borderRadius", "r1"), prop("b", "border-radius", "r2")])).toThrow(/property "border-radius" is registered by both a and b/);
  });
  it("short names are shared on purpose (spec 72, Q421): two owners may use one", () => {
    const prop = (k: string, p: string) => toy(k, { catalogue: { [p]: { shorts: ["text"], domains: [`${k}.a`] } } });
    expect(() => checkRegistry([prop("a", "color"), prop("b", "fontSize")])).not.toThrow();
  });
  it("two spellings of one property in one catalogue are one owner's, not a clash between two", () => {
    expect(() => checkRegistry([toy("a", { catalogue: { borderRadius: {}, "border-radius": {} } })])).not.toThrow();
  });
  it("a subsystem and core register the same name: the error names core", () => {
    expect(() => checkRegistry([toy("a", { kinds: { length: { join: true } } })])).toThrow(/kind "length" is registered by both core and a/);
    expect(() => checkRegistry([toy("a", { functions: { multiply: { returns: "number", js: () => 1 } } })])).toThrow(/function "multiply" is registered by both core and a/);
    expect(() => checkRegistry([toy("a", { generators: { modular: { for: "scale", curveOf: () => "modular", expand: () => [] } } })])).toThrow(/generator "modular" is registered by both core and a/);
    expect(() => checkRegistry([toy("a", { catalogue: { display: {} } })])).toThrow(/property "display" is registered by both core and a/);
    expect(() => checkRegistry([toy("core")])).toThrow(/two subsystems share the key "core"/);
  });
  it("core is one more owner, from its own hook-shaped record", () => {
    expect(Object.keys(CORE_SUBSYSTEM.generators!).sort()).toEqual(["fluid", "modular", "multiples"]);
    expect(Object.keys(CORE_SUBSYSTEM.functions!).sort()).toEqual(["add", "multiply", "pow", "round"]);
    expect(Object.keys(CORE_SUBSYSTEM.kinds!).sort()).toEqual(["colour", "length", "number", "string"]);
  });
  it("createBuild checks the list it is given", () => {
    expect(() => builder([toy("a", { kinds: { speed } }), toy("b", { kinds: { speed } })])).toThrow(/kind "speed" is registered by both a and b/);
  });
});

const errs = (r: { messages: { level: string; code: string; path: string; problem: string; fix?: string }[] }) => r.messages.filter((m) => m.level === "error");

describe("3. core calls the hooks in decision 4's order, each with its slice and a frozen context", () => {
  const log: string[] = [];
  const seen: Record<string, { slice: Slice; ctx: HookContext }> = {};
  const hooks = (k: string) => ({
    tokens: (slice: Slice, ctx: HookContext) => {
      log.push(`tokens ${k}`);
      seen[`tokens ${k}`] = { slice, ctx };
      return [tk(`${k}.made`, "number", "1")];
    },
    structures: (slice: Slice, ctx: HookContext) => {
      log.push(`structures ${k}`);
      seen[`structures ${k}`] = { slice, ctx };
      return [];
    },
    checks: { report: { sort: "build" as const, run: () => { log.push(`checks ${k}`); return []; } }, audit: { sort: "audit" as const, run: () => { log.push(`audit ${k}`); return []; } } },
  });
  const a = toy("alpha", hooks("alpha"));
  const b = toy("beta", hooks("beta"));
  const run = (theme: object, subs: readonly Subsystem[] = [a, b]) => { log.length = 0; return builder(subs)({ format: 2, ...theme }, NONE); };

  it("tokens (registry order), then structures, then the build reports; never an audit", async () => {
    const r = await run({ alpha: { a: 1 }, beta: { a: 2 } });
    expect(errs(r)).toEqual([]);
    expect(log).toEqual(["tokens alpha", "tokens beta", "structures alpha", "structures beta", "checks alpha", "checks beta"]);
    expect(r.model!.tokens.map((t) => t.path)).toEqual(["alpha.made", "beta.made"]);
  });
  it("a hooked subsystem and a plain one keep registry order (the hook replaces in place)", async () => {
    const plain = toy("plain");
    const hooked = toy("hooked", { tokens: () => [tk("hooked.made", "number", "1")] });
    for (const [subs, want] of [
      [[plain, hooked, toy("last")], ["plain.a", "hooked.made", "last.a"]],
      [[hooked, plain], ["hooked.made", "plain.a"]],
      [[plain, hooked], ["plain.a", "hooked.made"]],
    ] as [Subsystem[], string[]][]) {
      const r = await run(Object.fromEntries(subs.map((x, i) => [x.key, { a: i + 1 }])), subs);
      expect({ subs: subs.map((x) => x.key), got: r.model!.tokens.map((t) => t.path) }).toEqual({ subs: subs.map((x) => x.key), got: want.filter((w) => subs.some((x) => w.startsWith(`${x.key}.`))) });
    }
    // a hooked domain the theme does not write still sits in its place
    const r = await run({ plain: { a: 1 }, last: { a: 3 } }, [plain, hooked, toy("last")]);
    expect(r.model!.tokens.map((t) => t.path)).toEqual(["plain.a", "hooked.made", "last.a"]);
  });
  it("each hook is given its own slice only (tokens and structures), and a context with no other slice", async () => {
    await run({ alpha: { a: 1 }, beta: { a: 2 } });
    for (const h of ["tokens", "structures"]) {
      expect(seen[`${h} alpha`]!.slice).toEqual({ a: 1 });
      expect(seen[`${h} beta`]!.slice).toEqual({ a: 2 });
      expect(Object.keys(seen[`${h} alpha`]!.ctx).sort()).toEqual(["breakpoints", "containers", "fontFaces", "key", "modes", "report", "rootSize", "settings", "walk"]);
      expect(seen[`${h} alpha`]!.ctx.key).toBe("alpha");
    }
  });
  it("the slice and the context are frozen: a write throws", async () => {
    await run({ alpha: { a: 1 } });
    for (const h of ["tokens", "structures"]) {
      const { slice, ctx } = seen[`${h} alpha`]!;
      expect(() => { (slice as Record<string, unknown>)["a"] = 9; }).toThrow(TypeError);
      expect(() => { (ctx as unknown as Record<string, unknown>)["key"] = "x"; }).toThrow(TypeError);
      expect(() => { (ctx.breakpoints as unknown as unknown[]).push(1); }).toThrow(TypeError);
      expect(() => { (ctx.modes as Record<string, unknown>)["x"] = 1; }).toThrow(TypeError);
    }
  });
  it("a hook that writes to its slice, its context, the model or generator data fails as a message, never a rejection", async () => {
    const theme = { format: 2, alpha: { a: 1 } };
    const cases: [string, Subsystem][] = [
      ["tokens", toy("alpha", { tokens: (slice: Slice) => { (slice as Record<string, unknown>)["a"] = 2; return []; } })],
      ["structures", toy("alpha", { structures: (_s: Slice, ctx: HookContext) => { (ctx.modes as Record<string, unknown>)["x"] = 1; return []; } })],
      ["checks.model", toy("alpha", { checks: { model: { sort: "build", run: (q: { model: { tokens: unknown[] } }) => { q.model.tokens.push(1); return []; } } } })],
      ["generators.g", toy("alpha", {
        tokens: () => [{ ...tk("alpha.seed", "number", "1"), generators: [{ key: "ladder", data: { x: 1 }, source: "alpha.seed.ladder" }] }],
        generators: { g: { for: "ladder", curveOf: () => "g", expand: (d: { x: number }) => { d.x = 2; return []; } } },
      })],
    ];
    for (const [hook, sub] of cases) {
      const r = await builder([sub])(theme, NONE);
      const m = errs(r).filter((x) => x.code === "build.hook-failed");
      expect({ hook, n: m.length, text: m[0]?.problem }).toMatchObject({ hook, n: 1, text: expect.stringContaining(`alpha.${hook.replace(".model", "")}`) as string });
      expect(r.model).toBeUndefined();
      expect(r.outputs).toEqual({});
    }
  });
  it("the theme's own data is not changed by a hook, even one that writes", async () => {
    const theme = { format: 2, alpha: { a: 1 } };
    await builder([toy("alpha", { tokens: (slice: Slice) => { try { (slice as Record<string, unknown>)["a"] = 2; } catch { /* frozen */ } return []; } })])(theme, NONE);
    expect(theme).toEqual({ format: 2, alpha: { a: 1 } });
  });
  it("a token outside the subsystem's own key, a repeated path or a value that is not an expression is a hook-failed message", async () => {
    const bad = (made: Token[]) => builder([toy("wrong", { tokens: () => made })])({ format: 2, wrong: { a: 1 } }, NONE);
    expect(errs(await bad([tk("elsewhere.x", "number", "1")]))[0]).toMatchObject({ code: "build.hook-failed", path: "wrong" });
    expect(errs(await bad([tk("elsewhere.x", "number", "1")]))[0]!.problem).toMatch(/wrong\.tokens: the token "elsewhere\.x" is not under wrong/);
    expect(errs(await bad([tk("wrong.x", "number", "1"), tk("wrong.x", "number", "2")]))[0]!.problem).toMatch(/already exists/);
    expect(errs(await bad([{ ...tk("wrong.x", "number", "1"), value: { kind: "local", path: "x" } }]))[0]!.problem).toMatch(/a literal, a reference, a var\(\) or external value, a derivation or a structured value/);
  });
  it("a throwing hook is an error message naming the hook and the cause; build() resolves and the adapters do not run", async () => {
    const boom = toy("boom", { structures: () => { throw new Error("kaboom"); } });
    const r = await builder([boom])({ format: 2, boom: { a: 1 } }, { adapters: [{ use: { print: () => ({ "x.txt": "x" }) } }] } as unknown as RefractConfig);
    expect(errs(r)).toHaveLength(1);
    expect(errs(r)[0]).toMatchObject({ code: "build.hook-failed", path: "boom" });
    expect(errs(r)[0]!.problem).toBe("boom.structures: kaboom");
    expect(r.outputs).toEqual({});
    expect(r.stages.find((x) => x.name === "adapters")!.status).toBe("skipped");
  });
});

describe("4. the tokens hook, end to end (a toy kind and a toy token)", () => {
  const motion = defineSubsystem({
    key: "motion",
    kinds: { speed },
    schema: { fast: token("speed") },
    tokens: (slice: Slice) => [tk("motion.fast", "speed", `hooked:${String(slice["fast"])}`)],
  });
  const build = builder([motion]);
  it("the hook's token replaces the default walk's, and a reference to it resolves", async () => {
    const r = await build({ format: 2, motion: { fast: "slow" }, components: { box: { css: { transitionDuration: { ref: "motion.fast" } } } } }, NONE);
    expect(errs(r)).toEqual([]);
    const t = r.model!.tokens.filter((x) => x.path === "motion.fast");
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ kind: "speed", value: { kind: "literal", value: { kind: "string", value: "hooked:slow" } } });
  });
  it("the kind the toy declares is checked by the grammar before the hook runs", async () => {
    const r = await build({ format: 2, motion: { fast: "warp" } }, NONE);
    expect(r.messages.some((m) => m.level === "error" && m.path === "motion.fast")).toBe(true);
    expect(r.model).toBeUndefined();
  });
  it("a hook with no tokens leaves the default walk alone", async () => {
    const plain = await builder([toy("plain")])({ format: 2, plain: { a: 3 } }, NONE);
    expect(plain.model!.tokens.map((t) => t.path)).toEqual(["plain.a"]);
  });
  it("context.walk gives the default walk, so a hook changes some tokens and keeps the rest; the walk's own messages are reported, a replaced walk's are not", async () => {
    const both = toy("both", { tokens: (slice: Slice, ctx: HookContext) => ctx.walk(slice).map((t) => (t.path === "both.a" ? { ...t, description: "changed" } : t)) });
    const r = await builder([both])({ format: 2, both: { a: 1 } }, NONE);
    expect(r.model!.tokens[0]).toMatchObject({ path: "both.a", description: "changed" });
    // a bad value in the replaced domain: the default walk would say so, a replacing hook is the one that decides
    const BAD = { modes: { theme: ["light", "dark"] }, rep: { a: { when: [{ if: { at: "md" }, value: 2 }] } } };
    const replaced = toy("rep", { tokens: () => [] });
    const walked = await builder([toy("rep")])({ format: 2, ...BAD }, NONE);
    const quiet = await builder([replaced])({ format: 2, ...BAD }, NONE);
    expect(walked.messages.some((m) => m.code === "build.token-base-missing")).toBe(true);
    expect(quiet.messages.filter((m) => m.code === "build.token-base-missing")).toEqual([]);
  });
  it("a hook reports a message through the context", async () => {
    const warn = toy("warn", { tokens: (_s: Slice, ctx: HookContext) => { ctx.report({ code: "build.not-yet", level: "warning", path: "warn.a", problem: "from the hook" }); return []; } });
    const r = await builder([warn])({ format: 2, warn: { a: 1 } }, NONE);
    expect(r.messages.some((m) => m.problem === "from the hook")).toBe(true);
  });
});

describe("5. generators: every authored form selects one, in the seed's domain, right after the seed", () => {
  const specs = (sub: Subsystem, key: string) => Object.entries(sub.generators ?? {}).filter(([, g]) => g.for === key);
  const select = (subs: Subsystem[], key: string, data: unknown): string | undefined => specs(subs.find((x) => specs(x, key).length)!, key)[0]![1].curveOf(data);
  it("ladder: true, a seed colour, {} and a named curve; scale: a number, a named ratio, { ratio }, { factors }, { curve }; harmony: a scheme or a table", () => {
    const l = (d: unknown) => select([colors as Subsystem], "ladder", d);
    expect([true, "#6d28d9", {}, { labels: [100] }, { curve: "linear" }].map(l)).toEqual(["table", "table", "table", "table", "linear"]);
    const sc = (d: unknown) => select([CORE_SUBSYSTEM], "scale", d);
    expect([1.25, "major-third", { ratio: 1.25 }, { factors: [1, 2] }, { curve: "multiples" }, { curve: "modular", steps: 4 }].map(sc)).toEqual(["modular", "modular", "modular", "multiples", "multiples", "modular"]);
    const h = (d: unknown) => select([colors as Subsystem], "harmony", d);
    expect(["triadic", { triadic: ["a", "b"] }].map(h)).toEqual(["harmony", "harmony"]);
    // every selected name is a registered generator
    for (const [sub, key, forms] of [[colors as Subsystem, "ladder", [true, { curve: "linear" }]], [CORE_SUBSYSTEM, "scale", [1.25, { factors: [1] }]], [colors as Subsystem, "harmony", ["triadic"]]] as [Subsystem, string, unknown[]][])
      for (const f of forms) expect(Object.keys(sub.generators!)).toContain(specs(sub, key)[0]![1].curveOf(f));
  });
  const withSeed = (extra: Record<string, unknown>, data: unknown, use = "ladder") =>
    defineSubsystem({
      key: "gamma",
      schema: { a: token("number") },
      tokens: () => [{ ...tk("gamma.seed", "number", "1"), generators: [{ key: use, data, source: "gamma.seed" }] }, tk("gamma.other", "number", "1")],
      ...extra,
    } as never) as Subsystem;
  it("expands after every tokens hook, right after its seed, under the seed's domain with the seed domain's context", async () => {
    const calls: string[] = [];
    const g = withSeed({ generators: { fancy: { for: "ladder", curveOf: (d: { curve?: string }) => d.curve, expand: (_d: unknown, seed: string, ctx: HookContext) => { calls.push(`${seed} ${ctx.key}`); return [tk("gamma.step", "number", "2")]; } } } }, { curve: "fancy" });
    const r = await builder([g, toy("after", { tokens: () => { calls.push("tokens after"); return []; } })])({ format: 2 }, NONE);
    expect(errs(r)).toEqual([]);
    expect(r.model!.tokens.map((t) => t.path)).toEqual(["gamma.seed", "gamma.step", "gamma.other"]);
    expect(calls).toEqual(["tokens after", "gamma.seed gamma"]);
  });
  it("a generator may not make a token outside the seed's domain", async () => {
    const g = withSeed({ generators: { fancy: { for: "ladder", curveOf: () => "fancy", expand: () => [tk("elsewhere.x", "number", "2")] } } }, true);
    const r = await builder([g])({ format: 2 }, NONE);
    expect(errs(r)[0]).toMatchObject({ code: "build.hook-failed" });
    expect(errs(r)[0]!.problem).toMatch(/gamma\.generators\.fancy: the token "elsewhere\.x" is not under gamma/);
  });
  it("a generator key nobody registers, or a curve nobody names, is an error message", async () => {
    const none = await builder([withSeed({}, true)])({ format: 2 }, NONE);
    expect(errs(none)).toMatchObject([{ code: "build.no-generator", path: "gamma.seed" }]);
    const g = withSeed({ generators: { fancy: { for: "ladder", curveOf: () => "other", expand: () => [] } } }, true);
    const unknown = await builder([g])({ format: 2 }, NONE);
    expect(errs(unknown)[0]).toMatchObject({ code: "build.no-generator", path: "gamma.seed" });
    expect(errs(unknown)[0]!.fix).toContain("fancy");
  });
  it("the shipped build: a ladder, a scale and a harmony still build with no generator error", async () => {
    const { build } = await import("../src/build");
    const r = await build({ colors: { brand: { ladder: "#6d28d9", harmony: "triadic" } }, layout: { spacing: { base: 4, scale: 1.25 } } }, NONE);
    expect(errs(r).filter((m) => m.code === "build.no-generator")).toEqual([]);
  });
});

describe("6. brands run tokens and the build reports, not structures", () => {
  it("a brand's full form runs the tokens hook and the build checks; structures run once, for the theme", async () => {
    const log: string[] = [];
    const sub = toy("alpha", {
      tokens: (slice: Slice) => { log.push(`tokens ${JSON.stringify(slice)}`); return [tk("alpha.made", "number", "1")]; },
      structures: () => { log.push("structures"); return []; },
      checks: { report: { sort: "build", run: (q: { model: { tokens: { path: string }[] } }) => { log.push(`checks ${q.model.tokens.length}`); return []; } } },
    });
    const r = await builder([sub])({ format: 2, alpha: { a: 1 }, brands: { blue: { alpha: { a: 2 } } } }, NONE);
    expect(errs(r)).toEqual([]);
    expect(log.filter((l) => l.startsWith("structures"))).toHaveLength(1);
    expect(log.filter((l) => l.startsWith("tokens"))).toHaveLength(2);
    expect(log.filter((l) => l.startsWith("checks"))).toHaveLength(2);
  });
});

describe("7. no module-level registry state", () => {
  it("registerStructured is gone; the hints are data on the composed grammar", () => {
    expect((grammar as Record<string, unknown>)["registerStructured"]).toBeUndefined();
    const values = readFileSync(new URL("../src/core/grammar/values.ts", import.meta.url), "utf8");
    expect(values).not.toMatch(/registerStructured/);
    expect(values).not.toMatch(/^const structured\b/m);
    const sub = readFileSync(new URL("../src/core/subsystem.ts", import.meta.url), "utf8");
    expect(sub).not.toMatch(/registerStructured/);
  });
  it("a composition carries its own hints: a toy grammar does not leak into the shipped one", () => {
    const hintsOf = (n: { hints?: unknown }) => (n.hints as { where: string }[]).map((h) => h.where);
    const shipped = rawThemeOf("ts", SUBSYSTEMS);
    const before = hintsOf(shipped);
    const shadowy = defineSubsystem({ key: "toyfx", kinds: { shadow: { structured: () => [], reserved: [{ names: ["blur"], why: "x", field: true } as never] } }, schema: { glow: token("shadow") } });
    const other = rawThemeOf("ts", [shadowy]);
    expect(hintsOf(shipped)).toEqual(before);
    expect(before).toContain("effects.shadow");
    expect(hintsOf(other)).not.toContain("effects.shadow");
    expect(hintsOf(shipped.partial!() as { hints?: unknown })).toEqual(before);
  });
  it("the same list composes one grammar per source", () => {
    expect(rawThemeOf("ts", SUBSYSTEMS)).toBe(rawThemeOf("ts", SUBSYSTEMS));
    expect(rawThemeOf("json", SUBSYSTEMS)).not.toBe(rawThemeOf("ts", SUBSYSTEMS));
  });
  it("the subsystems' module has no top-level registry call (side-effect free)", () => {
    expect(readFileSync(new URL("../src/subsystems/index.ts", import.meta.url), "utf8")).not.toMatch(/^checkRegistry\(/m);
  });
});
