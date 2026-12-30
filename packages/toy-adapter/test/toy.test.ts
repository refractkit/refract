// Step 117a (M1.T4.S2 part 1): the output interface, tier 1, through a toy token adapter. The adapter and this file import the package by its `exports` (the built `dist`), never a source path.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { defineAdapter } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { toy } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const theme = (extra: R = {}): R => ({
  format: 2,
  breakpoints: { sm: 600, md: 900 },
  modes: { theme: ["light", "dark"] },
  colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] }, alias: { ref: "colors.ink" }, plain: "#336699" },
  layout: { gutters: { base: 16, at: { md: 24 } }, sizes: { fit: "min(100%, 72rem)", boxy: 40 } },
  effects: { shadow: { card: { offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: { ref: "colors.plain" } } } },
  ...extra,
});
const run = async (t: R, instance: R = {}, options: R = {}) => {
  const r = await build(t, { adapters: [{ use: toy, ...instance }] } as never, options);
  const files = r.outputs["toy"] ?? {};
  const tokens = (path = "tokens.json"): R => JSON.parse((files[path] as string | undefined) ?? "{}");
  return { r, files, tokens, lines: r.messages.map((m) => `${m.level}[${m.code}] ${m.path}`) };
};
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/;

describe("the toy token adapter, through the built package exports", () => {
  it("prints tokens.json from core.values(): a token with a mode has one value per combination of the modes it depends on", async () => {
    const { tokens, r } = await run(theme());
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(Object.keys(r.outputs)).toEqual(["toy"]);
    const t = tokens();
    expect(t["colors.ink"].value).toBe("#111111");
    expect(t["colors.ink"].modes).toEqual([
      { combo: { theme: "light" }, value: "#111111" },
      { combo: { theme: "dark" }, value: "#eeeeee" },
    ]);
    expect(t["colors.plain"].modes).toBeUndefined();
    expect(t["colors.plain"].value).toBe("#336699");
  });

  it("a responsive value is a `when` entry with a neutral condition (a width window in px, no CSS)", async () => {
    const t = (await run(theme())).tokens();
    expect(t["layout.gutters"].value).toBe("16px");
    expect(t["layout.gutters"].when).toEqual([{ condition: { kind: "at", min: 900, unit: "px" }, value: "24px" }]);
  });

  it("a derivation is kept as data, with the paths it reads", async () => {
    const t = (await run(theme())).tokens();
    expect(t["colors.soft"].derivation.expression).toMatchObject({ fn: "alpha", args: [{ ref: "colors.ink" }, { literal: { kind: "number", value: 0.5 } }] });
    expect(t["colors.soft"].derivation.reads).toEqual(["colors.ink"]);
    expect(t["colors.soft"].value).toBe("#11111180");
    expect(t["colors.plain"].derivation).toBeUndefined();
  });

  it("a shadow is a structured value: its fields as values, its colour spelled", async () => {
    const t = (await run(theme())).tokens();
    expect(t["effects.shadow.card"].value).toEqual([{ offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: "#336699" }]);
  });

  it("a plain alias is kept or resolved by the adapter's format (Q728)", async () => {
    const resolved = (await run(theme())).tokens();
    // resolved, it changes in dark mode as the token it reads does
    expect(resolved["colors.alias"]).toEqual({ value: "#111111", modes: [{ combo: { theme: "light" }, value: "#111111" }, { combo: { theme: "dark" }, value: "#eeeeee" }] });
    const kept = (await run(theme(), { aliases: "keep" })).tokens();
    expect(kept["colors.alias"]).toEqual({ alias: "colors.ink" });
    expect(kept["colors.soft"].value).toBe("#11111180"); // a derivation is not a plain reference: it keeps its value
  });

  it("a camelCase identifier output: segments keep their case, a digit segment gets an underscore (core.identifier)", async () => {
    const t = (await run(theme({ typography: { fontSize: { base: 16, scale: { sm: 14, md: 16 } } } }), { names: "identifier" })).tokens();
    expect(Object.keys(t)).toContain("colors.ink");
    expect(Object.keys(t).filter((k) => k.startsWith("typography.fontSize."))).toEqual(["typography.fontSize.sm", "typography.fontSize.md"]);
    const base = theme();
    const n = (await run(theme({ colors: { ...base["colors"], brand: { 600: "#336699" } } }), { names: "identifier" })).tokens();
    expect(n["colors.brand._600"].value).toBe("#336699");
  });

  it("a css literal is reported once per token (a warning) and its value is left out; strict makes it an error and the instance prints nothing", async () => {
    const { tokens, lines, r } = await run(theme());
    expect(lines.filter((l) => l.includes("adapter.unknowable"))).toEqual(["warning[adapter.unknowable] layout.sizes.fit"]);
    const m = r.messages.find((x) => x.code === "adapter.unknowable")!;
    expect(m.problem).toContain("a css literal");
    expect(m.problem).toContain("the instance toy");
    expect(tokens()["layout.sizes.fit"].value).toBeNull();
    expect(tokens()["layout.sizes.boxy"].value).toBe("40px");
    const strict = await run(theme(), {}, { strict: true });
    expect(strict.lines).toContain("error[adapter.unknowable] layout.sizes.fit");
    expect(strict.r.outputs).toEqual({});
  });

  it("a kind outside `kinds` fails the instance alone, every gap reported with its path; `skip` accepts the kind", async () => {
    const gradient = { effects: { gradient: { fade: { angle: 180, stops: [{ color: { ref: "colors.ink" } }, { color: { ref: "colors.plain" }, position: 1 }] }, wash: { angle: 90, stops: [{ color: { ref: "colors.ink" } }, { color: { ref: "colors.plain" }, position: 1 }] } } } };
    const other = defineAdapter({ name: "other", capabilities: { kinds: ["color", "length", "number", "string", "gradient"], cascade: "tokens" }, print: () => [{ path: "o.txt", contents: "o" }] });
    const r = await build(theme(gradient), { adapters: [{ use: toy }, { use: other }] } as never);
    expect(Object.keys(r.outputs)).toEqual(["other"]); // the toy fails alone, the other prints
    const gaps = r.messages.filter((m) => m.code === "adapter.capability");
    expect(gaps.map((m) => m.path)).toEqual(["effects.gradient.fade", "effects.gradient.wash"]);
    expect(gaps[0]!.problem).toContain("gradient");
    expect(gaps[0]!.fix).toContain("skip");
    const skipped = await run(theme(gradient), { skip: ["gradient"] });
    expect(skipped.r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(Object.keys(skipped.tokens())).not.toContain("effects.gradient.fade");
    expect(Object.keys(skipped.tokens())).toContain("colors.ink");
  });

  it("an island brand is printed as its own call: its files under brands/<name>/, its own values", async () => {
    const { files, tokens } = await run(theme({ brands: { ocean: { route: "island", colors: { plain: "#0369a1" } } } }));
    expect(Object.keys(files).sort()).toEqual(["brands/ocean/tokens.json", "tokens.json"]);
    expect(tokens()["colors.plain"].value).toBe("#336699");
    expect(tokens("brands/ocean/tokens.json")["colors.plain"].value).toBe("#0369a1");
  });

  it("a failing instance writes nothing, the others still print, and the run reports its errors", async () => {
    const boom = defineAdapter({ name: "boom", capabilities: { kinds: ["color", "length", "number", "string", "shadow"], cascade: "tokens" }, print: () => { throw new Error("no room"); } });
    const r = await build(theme(), { adapters: [{ use: boom }, { use: toy }] } as never);
    expect(Object.keys(r.outputs)).toEqual(["toy"]);
    expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`)).toEqual(["adapter.failed adapters[0]"]);
  });

  it("an adapter reports through ctx.report, and an error report fails the instance", async () => {
    const say = (level: "warning" | "error") =>
      defineAdapter({ name: "say", capabilities: { kinds: ["color", "length", "number", "string", "shadow"], cascade: "tokens" }, print: (_m, _c, ctx) => (ctx.report({ code: "say.clash", path: "colors.ink", level, problem: "two names clash", fix: "rename one" }), [{ path: "s.txt", contents: "s" }]) });
    const warn = await build(theme(), { adapters: [{ use: say("warning") }] } as never);
    expect(Object.keys(warn.outputs)).toEqual(["say"]);
    expect(warn.messages.find((m) => m.code === "say.clash")).toMatchObject({ level: "warning", path: "colors.ink", problem: "two names clash", fix: "rename one" });
    const err = await build(theme(), { adapters: [{ use: say("error") }] } as never);
    expect(err.outputs).toEqual({});
  });

  it("core.valueAt throws on a model the build did not make", async () => {
    let caught = "";
    const probe = defineAdapter({
      name: "probe",
      capabilities: { kinds: ["color", "length", "number", "string", "shadow"], cascade: "tokens" },
      print(model, core) {
        expect(core.valueAt(model, "colors.ink", { theme: "dark" })).toMatchObject({ kind: "color" });
        try {
          core.valueAt({ ...model }, "colors.ink");
        } catch (e) {
          caught = (e as Error).message;
        }
        return [];
      },
    });
    await build(theme(), { adapters: [{ use: probe }] } as never);
    expect(caught).toContain("was not built by the build");
  });
});

describe("defineAdapter checks its spec once", () => {
  const ok = { name: "x", capabilities: { kinds: ["color"], cascade: "tokens" as const }, print: () => [] };
  it("accepts a complete spec", () => {
    expect(defineAdapter(ok).name).toBe("x");
  });
  it("refuses a spec that can't print, each with the fix", () => {
    expect(() => defineAdapter({ ...ok, name: "" })).toThrow(/name is missing/);
    expect(() => defineAdapter({ ...ok, print: undefined as never })).toThrow(/has no print/);
    expect(() => defineAdapter({ ...ok, capabilities: { kinds: [1] as never, cascade: "tokens" } })).toThrow(/capabilities\.kinds/);
    expect(() => defineAdapter({ ...ok, capabilities: { kinds: [], cascade: "css" as never } })).toThrow(/cascade is "css"/);
    expect(() => defineAdapter({ ...ok, capabilities: { kinds: [], cascade: "tokens", utilities: true } })).toThrow(/token adapter.*utilities/);
    expect(defineAdapter({ ...ok, capabilities: { kinds: [], cascade: "layers", utilities: true } }).capabilities.utilities).toBe(true);
  });
  it("an object that defineAdapter did not make is no adapter", async () => {
    const r = await build(theme(), { adapters: [{ use: { print: () => [] } }] } as never);
    expect(r.messages.find((m) => m.code === "adapter.failed")!.problem).toContain("not made by defineAdapter");
  });
});

describe("a package adapter's own options schema", () => {
  const codes = (r: { messages: { code: string }[] }): string[] => r.messages.map((m) => m.code).filter((c) => c.startsWith("config.") || c.startsWith("shape."));
  it("options it declares are checked: no unchecked note, a wrong value and an unknown key are reported", async () => {
    const good = await run(theme(), { aliases: "keep" });
    expect(codes(good.r)).toEqual([]);
    expect(good.tokens()["colors.alias"].alias).toBe("colors.ink");
    const bad = await run(theme(), { aliases: "maybe", nmaes: "path" });
    const m = bad.r.messages.filter((x) => x.code.startsWith("config.") || x.code.startsWith("shape."));
    expect(m.map((x) => `${x.code} ${x.path}`)).toEqual(expect.arrayContaining(["config.adapter-option adapters[0].nmaes"]));
    const wrong = m.find((x) => x.path === "adapters[0].aliases")!;
    expect(wrong.code).toBe("shape.wrong-form");
    expect(wrong.problem).toContain('"maybe"');
    expect(m.find((x) => x.code === "config.adapter-option")!.problem).toContain('"nmaes"');
    expect(m.find((x) => x.code === "config.adapter-option")!.fix).toContain("names");
    expect(bad.r.messages.some((x) => x.level === "error")).toBe(true);
  });
  it("an adapter with no options schema keeps the unchecked note, and names itself", async () => {
    const plain = defineAdapter({ name: "toy-plain", capabilities: { kinds: ["color"], cascade: "tokens" }, print: () => [] });
    const r = await build(theme(), { adapters: [{ use: plain, aliases: "keep" }] } as never);
    const m = r.messages.find((x) => x.code === "config.adapter-unchecked");
    expect(m?.problem).toContain('"toy-plain"');
  });
});

describe("the worked example through the toy", () => {
  it("every token whose value can be known has its default value present, colours as hex; an easing is a known value (Q750)", async () => {
    const worked = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const { r, tokens } = await run(worked, {}, {});
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const t = tokens();
    const model = r.model!;
    expect(Object.keys(t).sort()).toEqual(model.tokens.map((x) => x.path).sort());
    const unknown: string[] = [];
    expect(r.messages.filter((m) => m.code === "adapter.unknowable")).toEqual([]);
    expect(t["animation.easing"].value).toBe("cubic-bezier(0.2, 0, 0, 1)");
    for (const x of model.tokens) {
      if (unknown.includes(x.path)) continue;
      expect(t[x.path].value, x.path).not.toBeNull();
      if (x.kind === "color") expect(t[x.path].value, x.path).toMatch(HEX);
    }
    expect(Object.keys(t).filter((k) => model.tokens.find((x) => x.path === k)!.kind === "color").length).toBe(85);
  });
});

describe("declared codes (R50): the toy's `toy.alias-resolved` is a code the config's messages can set", () => {
  const withMessages = (messages: R, adapters: R[] = [{ use: toy }]) => build(theme(), { adapters, messages } as never);
  const config = (r: Awaited<ReturnType<typeof build>>) => r.messages.filter((m) => m.code.startsWith("config.message-"));
  it("the toy reports its declared code, and messages: { \"toy.alias-resolved\": \"off\" } silences it with no config message", async () => {
    const { r } = await run(theme());
    expect(r.messages.find((m) => m.code === "toy.alias-resolved")).toMatchObject({ level: "note", path: "", fix: 'write aliases: "keep" to print each as its alias' });
    const off = await withMessages({ "toy.alias-resolved": "off" });
    expect(config(off)).toEqual([]);
    expect(off.messages.some((m) => m.code === "toy.alias-resolved")).toBe(false);
    const raised = await withMessages({ "toy.alias-resolved": "warning" });
    expect(raised.messages.find((m) => m.code === "toy.alias-resolved")?.level).toBe("warning");
  });
  it("a misspelling gets the nearest declared code, naming the adapter", async () => {
    const r = await withMessages({ "toy.alias-resolvd": "off" });
    expect(config(r)).toMatchObject([{ code: "config.message-unknown", level: "warning", path: 'messages["toy.alias-resolvd"]', problem: "toy.alias-resolvd is not a message code of toy", fix: 'did you mean "toy.alias-resolved"?' }]);
  });
  it("a code declared as an error can't be lowered, at the top level or in a themes entry", async () => {
    const strict = defineAdapter({ name: "strict", codes: { "strict.lossy": { level: "error", doc: "#strict.lossy" } }, capabilities: { kinds: ["color"], cascade: "tokens" }, print: () => [] });
    const r = await withMessages({ "strict.lossy": "warning" }, [{ use: strict }]);
    expect(config(r)).toMatchObject([{ code: "config.message-level", level: "error", path: 'messages["strict.lossy"]', problem: 'strict.lossy is an error and can\'t be lowered to "warning"' }]);
    expect(config(await withMessages({ "strict.lossy": "error" }, [{ use: strict }]))).toEqual([]);
    const entry = await build(theme(), { adapters: [{ use: strict }], themes: [{ name: "main", theme: theme(), messages: { "strict.lossy": "off" } }] } as never, { theme: "main" } as never);
    expect(config(entry).map((m) => `${m.code} ${m.path}`)).toEqual(['config.message-level themes[0].messages["strict.lossy"]']);
  });
  it("without the adapter that declares it, the code's area is no message area", async () => {
    const r = await build(theme(), { adapters: [], messages: { "toy.alias-resolved": "off" } } as never);
    expect(config(r)).toMatchObject([{ code: "config.message-code", level: "error" }]);
  });
  it("a code in a package area whose package declares nothing yet stays config.message-package, naming the package", async () => {
    const r = await withMessages({ "css.brand-selector": "off" });
    expect(config(r)).toMatchObject([{ code: "config.message-package", level: "note", path: 'messages["css.brand-selector"]' }]);
    expect(config(r)[0]!.problem).toContain("@refractkit/css");
  });
});

describe("the level of a report comes from the declaration (user decision A, 2026-12-29)", () => {
  const sayer = (report: { code: string; level?: "note" | "warning" | "error" }) =>
    defineAdapter({ name: "say", codes: { "say.clash": { level: "warning" }, "say.lossy": { level: "note" } }, capabilities: { kinds: ["color", "length", "number", "string", "shadow"], cascade: "tokens" }, print: (_m, _c, ctx) => (ctx.report({ ...report, path: "colors.ink", problem: "two names clash", fix: "rename one" }), [{ path: "s.txt", contents: "s" }]) });
  const say = (report: Parameters<typeof sayer>[0], messages: R = {}) => build(theme(), { adapters: [{ use: sayer(report) }], messages } as never);
  it("a declared code reported with no level takes the declared one, a core code core's", async () => {
    expect((await say({ code: "say.clash" })).messages.find((m) => m.code === "say.clash")).toMatchObject({ level: "warning", path: "colors.ink" });
    expect((await say({ code: "say.lossy" })).messages.find((m) => m.code === "say.lossy")?.level).toBe("note");
    expect((await say({ code: "adapter.unknowable" })).messages.find((m) => m.code === "adapter.unknowable")?.level).toBe("warning");
  });
  it("a code declared as a note and reported as an error stays an error whatever the config says: the instance fails with it", async () => {
    for (const to of ["off", "note", "warning"]) {
      const r = await say({ code: "say.lossy", level: "error" }, { "say.lossy": to });
      expect(r.messages.find((m) => m.code === "say.lossy"), to).toMatchObject({ level: "error", path: "colors.ink" });
      expect(r.outputs, to).toEqual({});
    }
    expect((await say({ code: "say.lossy" }, { "say.lossy": "off" })).messages.some((m) => m.code === "say.lossy")).toBe(false);
  });
  it("an undeclared code with no level fails the instance, naming the code and the adapter; no level is guessed", async () => {
    const r = await say({ code: "say.other" });
    expect(r.outputs).toEqual({});
    expect(r.messages.find((m) => m.code === "adapter.failed")!.problem).toContain("ctx.report was given no level for say.other, which say does not declare");
  });
  it("an undeclared code with a level is a plain message, in a test run (VITEST, NODE_ENV=test) as in production (decision B)", async () => {
    const saved = { VITEST: process.env["VITEST"], NODE_ENV: process.env["NODE_ENV"] };
    try {
      for (const env of ["test", "production"]) {
        if (env === "production") delete process.env["VITEST"];
        process.env["NODE_ENV"] = env;
        const r = await say({ code: "say.other", level: "warning" });
        expect(Object.keys(r.outputs), env).toEqual(["say"]);
        expect(r.messages.find((m) => m.code === "say.other"), env).toMatchObject({ level: "warning", path: "colors.ink", problem: "two names clash" });
        expect(r.messages.some((m) => m.code === "adapter.failed"), env).toBe(false);
      }
    } finally {
      for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
});

describe("defineAdapter checks the codes it declares", () => {
  const ok = { name: "x", capabilities: { kinds: ["color"], cascade: "tokens" as const }, print: () => [] };
  const level = { level: "note" as const, doc: "#x.y" };
  it("accepts codes in the adapter's own area", () => {
    expect(defineAdapter({ ...ok, codes: { "x.lossy-colour": level } }).codes).toEqual({ "x.lossy-colour": level });
    for (const name of ["x-y", "css2"]) expect(defineAdapter({ ...ok, name, codes: { [`${name}.lossy`]: level } }).codes, name).toEqual({ [`${name}.lossy`]: level });
  });
  it("doc is optional, and a non-empty string when it is given", () => {
    expect(defineAdapter({ ...ok, codes: { "x.lossy": { level: "note" } } }).codes).toEqual({ "x.lossy": { level: "note" } });
    for (const doc of ["", 42, {}]) expect(() => defineAdapter({ ...ok, codes: { "x.lossy": { level: "note", doc } as never } }), String(doc)).toThrow(/x declares x\.lossy; give it a level, doc\?/);
  });
  it("refuses a code outside its own area, a core area's code, a malformed code and one with no level, naming it", () => {
    expect(() => defineAdapter({ ...ok, codes: { "shape.near-key": level } })).toThrow(/x declares shape\.near-key/);
    expect(() => defineAdapter({ ...ok, name: "build", codes: { "build.lossy": level } })).toThrow(/build declares build\.lossy.*not a core area/);
    expect(() => defineAdapter({ ...ok, codes: { "x.Lossy": level } })).toThrow(/x declares x\.Lossy/);
    expect(() => defineAdapter({ ...ok, name: "X", codes: { "X.lossy": level } })).toThrow(/X declares X\.lossy/);
    expect(() => defineAdapter({ ...ok, codes: { "x.lossy": { level: "info", doc: "#" } as never } })).toThrow(/x declares x\.lossy/);
  });
});
