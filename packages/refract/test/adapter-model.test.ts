// Step 119 (Q752-Q760): the whole model on the adapter contract, read-only; `version`; the frozen model; a brand call's whole model and `ctx.brands`; `name.clash` failing the instance; bytes as contents.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import type { Band, Condition, Context, Owner, Rule, ThemeModel, Token } from "../src/adapter";
import { BANDS } from "../src/adapter";
import { build } from "../src/build";
import { frozenCopy, normalPath } from "../src/core/build/build";
import { VERSION } from "../src/core/version";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const theme = (extra: R = {}): R => ({ format: 2, colors: { ink: "#111111" }, ...extra });
const make = (print: (model: ThemeModel, ctx: R) => unknown, name = "probe") =>
  defineAdapter({ name, capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: (model, _core, ctx) => print(model, ctx as never) as never });

describe("Q752, Q756: print receives the real model", () => {
  it("version is the core version, equal to package.json's", () => {
    expect(VERSION).toBe((JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version);
  });
  it("an adapter reads tokens, rules, the context and the version straight off the model", async () => {
    let seen: ThemeModel | undefined;
    const r = await build(theme(), { adapters: [{ use: make((m) => ((seen = m), [{ path: "model.json", contents: JSON.stringify({ v: m.version, n: m.tokens.length, ctx: Object.keys(m.context) }) }])) }] } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(seen!.version).toBe(VERSION);
    const out = JSON.parse(r.outputs["probe"]!["model.json"] as string) as { v: string; n: number };
    expect(out.v).toBe(VERSION);
    expect(out.n).toBe(seen!.tokens.length);
    // the types are exported: this compiles
    const t: Token | undefined = seen!.tokens[0];
    const c: Context = seen!.context;
    const rules: readonly Rule[] = seen!.rules;
    const owner: Owner | undefined = rules[0]?.owner;
    const band: Band = BANDS[0];
    const cond: Condition | undefined = rules[0]?.condition;
    expect([t?.path, c.rootSize, owner?.kind, band, cond]).toBeDefined();
  });
  it("the model is frozen, in every environment, and a write throws where it was made; result.model is the frozen copy (Q765)", async () => {
    for (const env of ["development", "production"]) {
      const was = process.env["NODE_ENV"];
      process.env["NODE_ENV"] = env;
      try {
        let caught: unknown;
        const r = await build(theme(), { adapters: [{ use: make((m) => { try { (m.tokens as unknown as Token[]).push({} as never); } catch (e) { caught = e; } return []; }) }] } as never);
        expect(caught, env).toBeInstanceOf(TypeError);
        expect(Object.isFrozen(r.model), env).toBe(true);
        expect(Object.isFrozen(r.model!.tokens[0]), env).toBe(true);
      } finally {
        if (was === undefined) delete process.env["NODE_ENV"];
        else process.env["NODE_ENV"] = was;
      }
    }
  });
  it("frozenCopy keeps sharing and never freezes its input (Q761)", () => {
    const shared = { x: 1 };
    const input = { a: shared, b: [shared, { c: 2 }] };
    const out = frozenCopy(input);
    expect(out.a).toBe(out.b[0]);
    expect(Object.isFrozen(out.b[1])).toBe(true);
    expect(Object.isFrozen(input) || Object.isFrozen(shared)).toBe(false);
  });
  it("the caller's theme is not frozen and is unchanged after a build (Q761)", async () => {
    const worked = theme({ colors: { ink: "#111111", brand: { base: "#336699", ladder: { at: { "50": 0.95, "500": 0.5 } } } }, extensions: undefined });
    delete worked["extensions"];
    const before = JSON.stringify(worked);
    await build(worked, { adapters: [{ use: make(() => []) }] } as never);
    const reach = (o: unknown, seen = new Set<unknown>()): number => (o === null || typeof o !== "object" || seen.has(o) ? 0 : (seen.add(o), (Object.isFrozen(o) ? 1 : 0) + Object.values(o).reduce<number>((n, v) => n + reach(v, seen), 0)));
    expect(reach(worked)).toBe(0);
    expect(JSON.stringify(worked)).toBe(before);
  });
});

describe("Q757, Q758: the call, the report and the files", () => {
  it("the brands print first and the theme last with ctx.brands; a brand's model is the whole model, the theme's rules included (Q758, Q764)", async () => {
    const calls: { brand?: string; brands?: readonly string[]; tokens: number; rules: unknown }[] = [];
    await build(theme({ brands: { ocean: { colors: { ink: "#0369a1" } } } }), { brands: "island", adapters: [{ use: make((m, ctx) => (calls.push({ brand: ctx.brand, brands: ctx.brands, tokens: m.tokens.length, rules: m.rules }), [{ path: `${ctx.brand ?? "theme"}.txt`, contents: "x" }])) }] } as never);
    expect(calls.map((c) => c.brand)).toEqual(["ocean", undefined]);
    expect(calls[1]!.brands).toEqual(["ocean"]);
    expect(calls[0]!.brands).toBeUndefined();
    expect(calls[0]!.tokens).toBeGreaterThan(0);
    expect(calls[0]!.rules).toBe(calls[1]!.rules);
  });
  it("ctx.raw is the merged raw theme the build read (the object result.raw holds), deep-frozen, on every call, and the caller's theme is untouched (Q1121)", async () => {
    const parent = { format: 2, colors: { ink: "#111111", brand: { ladder: "#336699" } } };
    const child = { format: 2, extends: parent, colors: { ink: "#222222" }, brands: { ocean: { colors: { ink: "#0369a1" } } } };
    const before = JSON.stringify(child);
    const seen: { brand?: string; raw: unknown }[] = [];
    const r = await build(child, { brands: "island", adapters: [{ use: make((_m, ctx) => (seen.push({ brand: ctx.brand, raw: ctx.raw }), [])) }] } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(seen.map((x) => x.brand)).toEqual(["ocean", undefined]);
    for (const x of seen) {
      expect(x.raw).toEqual(r.raw);
      expect(Object.isFrozen(x.raw)).toBe(true);
      expect(Object.isFrozen((x.raw as R)["colors"])).toBe(true);
    }
    expect((seen[1]!.raw as R)["colors"]["ink"]).toBe("#222222"); // `extends` resolved
    expect((seen[1]!.raw as R)["colors"]["brand"]).toEqual({ ladder: "#336699" });
    expect(Object.isFrozen(r.raw)).toBe(false); // a copy: the result's own object is not the adapter's
    expect(JSON.stringify(child)).toBe(before);
  });
  it("ctx.raw is the theme as authored: `apply` is still there, not expanded (Q1122); one object per build, shared by every call and instance", async () => {
    const t = theme({ layout: { spacing: { base: 4, scale: { md: 4 } } }, components: { b: { apply: "px-md" } } });
    const seen: unknown[] = [];
    const r = await build(t, { adapters: [{ use: make((_m, ctx) => (seen.push(ctx.raw), [])) }, { use: make((_m, ctx) => (seen.push(ctx.raw), []), "second") }] } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(seen).toHaveLength(2);
    expect((seen[0] as R)["components"]).toEqual({ b: { apply: "px-md" } });
    expect(seen[1]).toBe(seen[0]);
    expect((r.raw as R)["components"]["b"]["apply"]).toBeUndefined(); // result.raw is the expanded form
  });
  it("ctx.layers.own is a child theme's own layer as written (no `extends`), deep-frozen, one object per build; layers.extends is the parent as written, `true` for an object; no layers on a theme with no parent (Q1126, Q1133)", async () => {
    const parent = { format: 2, colors: { ink: "#111111", brand: { ladder: "#336699" } } };
    const child = { format: 2, extends: "@acme/system/raw", colors: { ink: "#222222" }, brands: { ocean: { colors: { ink: "#0369a1" } } } };
    const before = JSON.stringify(child);
    const seen: { brand?: string; own: unknown; parent: unknown }[] = [];
    const probe = (): ReturnType<typeof make> => make((_m, ctx) => (seen.push({ brand: ctx.brand, own: ctx.layers?.own, parent: ctx.layers?.extends }), []));
    const r = await build(child, { brands: "island", adapters: [{ use: probe() }, { use: make((_m, ctx) => (seen.push({ own: ctx.layers?.own, parent: ctx.layers?.extends }), []), "second") }] } as never, { load: async () => parent } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(seen).toHaveLength(4); // the island and the theme, for each of two instances
    for (const x of seen) {
      expect(x.own).toEqual({ format: 2, colors: { ink: "#222222" }, brands: { ocean: { colors: { ink: "#0369a1" } } } });
      expect(Object.isFrozen(x.own)).toBe(true);
      expect(Object.isFrozen((x.own as R)["colors"])).toBe(true);
      expect(x.parent).toBe("@acme/system/raw");
    }
    expect(seen[3]!.own).toBe(seen[0]!.own);
    expect((r.raw as R)["colors"]["brand"]).toEqual({ ladder: "#336699" }); // ctx.raw is the merged one, layers.own only the child's
    expect(JSON.stringify(child)).toBe(before);
    // an object in `extends` is `extendsImported`; no parent, no field
    const imported: unknown[] = [];
    await build({ format: 2, extends: parent, colors: { ink: "#222222" } }, { adapters: [{ use: make((_m, ctx) => (imported.push([ctx.layers?.own, ctx.layers?.extends]), [])) }] } as never);
    expect(imported).toEqual([[{ format: 2, colors: { ink: "#222222" } }, true]]); // an object has no specifier: `extends` is `true`
    const none: unknown[] = [];
    await build(parent, { adapters: [{ use: make((_m, ctx) => (none.push("layers" in ctx), [])) }] } as never);
    expect(none).toEqual([false]);
    // as authored: the `format` the build adds to a theme written without one is not in it
    const bare: unknown[] = [];
    await build({ extends: parent, colors: { ink: "#222222" } }, { adapters: [{ use: make((_m, ctx) => (bare.push(ctx.layers?.own), [])) }] } as never);
    expect(bare).toEqual([{ colors: { ink: "#222222" } }]);
  });
  it("ctx.layers.children is the scoped `themes` children in config order, each with its own layer, `extends`, route and selector, deep-frozen, one object per build; absent with none (Q1132, Q1133)", async () => {
    const parent = { format: 2, colors: { ink: "#111111" } };
    const acme = { extends: "@acme/raw", colors: { ink: "#9f1239" } };
    const lake = { extends: parent, colors: { ink: "#115e59" } };
    const seen: unknown[] = [];
    const r = await build(parent, { adapters: [{ use: make((_m, ctx) => (seen.push(ctx.layers), [])) }], themes: [{ name: "main", theme: parent }, { name: "acme", theme: acme, route: "mode" }, { name: "lake", theme: lake, route: "island" }] } as never, { load: async () => parent } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const last = seen[seen.length - 1] as R;
    expect(Object.keys(last["children"])).toEqual(["acme", "lake"]); // config order
    expect(last["children"]["acme"]).toMatchObject({ own: { colors: { ink: "#9f1239" } }, extends: "@acme/raw", route: "mode" });
    expect(last["children"]["lake"]).toMatchObject({ own: { colors: { ink: "#115e59" } }, extends: true, route: "island" });
    expect(Object.isFrozen(last["children"]["acme"]["own"])).toBe(true);
    expect(Object.isFrozen(last["children"])).toBe(true);
    expect(new Set(seen).size).toBe(1);
    const none: unknown[] = [];
    await build(parent, { adapters: [{ use: make((_m, ctx) => (none.push(ctx.layers?.children !== undefined), [])) }] } as never);
    expect(none).toEqual([false]);
  });
  it("the same rules reach the brand call when the theme has rules", async () => {
    const withRules = theme({ components: { box: { parts: { root: { css: { padding: 4 } } } } }, brands: { ocean: { colors: { ink: "#0369a1" } } } });
    const seen: unknown[] = [];
    const r = await build(withRules, { brands: "island", adapters: [{ use: make((m) => (seen.push(m.rules), [])) }] } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(seen[1]);
    expect((seen[1] as unknown[]).length).toBe(r.model!.rules.length);
  });
  it("a name.clash reported with sources fails the instance alone, even at warning level; the other instance still prints", async () => {
    const clash = make((_m, ctx) => (ctx.report({ code: "name.clash", path: "colors.ink", level: "warning", problem: "a and b print the same", sources: [{ path: "colors.alt" }] }), [{ path: "a.txt", contents: "a" }]), "clashy");
    const fine = make(() => [{ path: "b.txt", contents: "b" }], "fine");
    const r = await build(theme(), { adapters: [{ use: clash }, { use: fine }] } as never);
    const m = r.messages.find((x) => x.code === "name.clash")!;
    expect(m.level).toBe("error");
    expect(m.sources).toEqual([{ path: "colors.alt" }]);
    expect(r.outputs["clashy"]).toBeUndefined();
    expect(r.outputs["fine"]).toEqual({ "b.txt": "b" });
  });
  it("paths are normalised and the escapes refused; contents that are neither text nor bytes get their own message (F8)", async () => {
    expect(normalPath("a//b")).toBe("a/b");
    for (const bad of ["a\\..\\..\\x", "C:/x", "./a/./b", "a/../b", "/x", "", "a/"]) expect(normalPath(bad), bad).toBeUndefined();
    const r = await build(theme(), { adapters: [{ use: make(() => [{ path: "a", contents: new Uint16Array(2) as never }]) }] } as never);
    const m = r.messages.find((x) => x.code === "adapter.failed")!;
    expect(m.fix).toBe("contents must be a string or Uint8Array");
    const ok = await build(theme(), { adapters: [{ use: make(() => [{ path: "a//b.txt", contents: "x" }]) }] } as never);
    expect(Object.keys(ok.outputs["probe"]!)).toEqual(["a/b.txt"]);
  });
  it("a build-level clash: colors.brand_600 beside colors.brand.600 (Q763)", async () => {
    const r = await build(theme({ colors: { brand_600: "#111111", brand: { base: "#222222", "600": "#333333" } } }), { adapters: [] } as never);
    expect(r.messages.filter((m) => m.code === "name.clash")).toHaveLength(1);
  });
  it("contents may be bytes, and an adapter may write any path under its folder", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const r = await build(theme(), { adapters: [{ use: make(() => [{ path: "deep/er/font.woff2", contents: bytes }, { path: "own.txt", contents: "own" }]) }] } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(r.outputs["probe"]!["deep/er/font.woff2"]).toBe(bytes);
  });
});
