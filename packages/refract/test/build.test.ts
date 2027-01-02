import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import { defineAdapter } from "../src/adapter";
import type { File } from "../src/adapter";
import type { RefractConfig } from "../src/config";
import { ref } from "../src/index";
import { STAGE_NAMES } from "../src/core/build/build";
import { dedupe, effectiveLevels, levelMap } from "../src/core/build/levels";
import { CODES } from "../src/core/messages/codes";
import type { Message } from "../src/core/messages/index";

// The reference examples import their helpers from the package's published name: here that is this package's source.
vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** A config with no adapter: the model and the messages only (the config file may not hold an empty list; a caller says it this way). */
const NONE = { adapters: [] } as unknown as RefractConfig;
const L = { colors: { ink: "#111111", brand: { ladder: "#6d28d9" } }, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } } };
const theme = (extra: R = {}): R => ({ ...L, components: { box: { css: { color: ref("colors.ink"), paddingInline: ref("layout.spacing.md") } } }, ...extra });
const line = (m: Message): string => `${m.level}[${m.code}] ${m.path}`;
const lines = (r: BuildResult): string[] => r.messages.map(line);
/** The count of mapped colours (M1.T3.S11): the ladder in the fixture maps most of its steps, so every build of it says it once. */
const COUNT = "note[value.mapped-count] colors";
const errors = (r: BuildResult): string[] => r.messages.filter((m) => m.level === "error").map(line);
const RADIX = { name: "radix", version: "1.0.0", library: { "radix-ui": "^1.4.0" }, states: { open: [{ data: { state: "open" } }] }, attributes: { "data-state": ["open", "closed"] } };
// The instances' adapters (step 117a: `build` runs what `defineAdapter` returns; `print` gets no instance name, so the files are the same for every instance and the outputs are keyed by instance).
const ALL_KINDS = ["color", "length", "number", "string", "shadow", "transition", "gradient", "animation", "strokeStyle", "ratio", "fontFamily", "duration", "easing", "cubicBezier", "time", "angle", "keyframes", "border"];
const adapter = (print: (ctx: { theme: string; name: string }) => readonly File[], name = "test"): ReturnType<typeof defineAdapter> =>
  defineAdapter({ name, capabilities: { kinds: ALL_KINDS, cascade: "layers" }, print: (_model, _core, ctx) => print(ctx) });
const files = adapter((ctx) => [{ path: `${(ctx as { brand?: string }).brand === undefined ? "" : `brands/${(ctx as { brand?: string }).brand}/`}out.txt`, contents: "out" }].map((f) => ({ ...f, path: `${(ctx as { name: string }).name}-${f.path}` })), "files");

/** A config with one key that is not built yet (`sourceMap` on an instance), and the adapter it needs. */
const UNBUILT = { adapters: [{ use: "css", sourceMap: true }] } as unknown as RefractConfig;
const FILES = { adapters: { css: files } };

describe("1. the stages, in order; no Node; the config is optional", () => {
  it("runs the stages in the documented order, the later ones as marked stubs", async () => {
    const r = await build(theme(), NONE);
    expect(r.stages.map((s) => s.name)).toEqual([...STAGE_NAMES]);
    // ADR 0008 decision 4: shape, merge, context (the implied registry with it), tokens, owners (rules), validation (references, literals), the model (values), adapters
    expect([...STAGE_NAMES]).toEqual(["config", "shape", "merge", "implied", "context", "tokens", "apply", "rules", "references", "literals", "values", "adapters"]);
    expect(Object.fromEntries(r.stages.map((s) => [s.name, s.status]))).toEqual({
      config: "ran", shape: "ran", merge: "ran", implied: "ran", context: "ran", tokens: "ran", apply: "ran", rules: "stub", references: "ran", literals: "ran", values: "ran", adapters: "ran",
    });
    expect(errors(r)).toEqual([]);
    expect(r.model).toBeDefined();
    expect(r.model!.tokens.map((t) => t.path)).toEqual(expect.arrayContaining(["colors.ink", "colors.brand", "layout.spacing"]));
  });

  it("every model stage runs, and reports together: one fault per stage in one run", async () => {
    // context: an unknown breakpoint use; tokens: a table naming a mode value the list lacks; references: an unknown token; literals: a literal that is a token path
    const t = theme({
      modes: { theme: ["light", "dark"] },
      colors: { ink: { base: "#111111", modes: { theme: { dim: "#222222" } } } },
      components: { box: { css: { color: ref("colors.nope"), background: "colors.ink" } } },
    });
    const r = await build(t, NONE);
    expect(r.stages.filter((s) => s.status === "skipped").map((s) => s.name)).toEqual(["adapters"]); // the meaning errors stop only the adapters
    const got = lines(r);
    expect(got).toContain("error[build.mode-value-unknown] colors.ink.modes.theme.dim");
    expect(got).toContain("error[ref.unknown-token] components.box.css.color.ref");
    expect(got).toContain("error[ref.literal-path] components.box.css.background");
    expect(r.model).toBeUndefined();
  });

  it("the stages before and after: a shape error runs shape and merge's gate, and nothing after", async () => {
    const r = await build(theme({ colors: { ink: 12 } }), NONE);
    expect(Object.fromEntries(r.stages.map((s) => [s.name, s.status]))).toEqual({
      config: "ran", shape: "ran", merge: "skipped", implied: "skipped", context: "skipped", tokens: "skipped", apply: "skipped", rules: "skipped", references: "skipped", literals: "skipped", values: "skipped", adapters: "skipped",
    });
  });

  it("runs with process, require and Buffer absent (a browser or a Worker has none of them), including an extends read and an adapter", async () => {
    const g = globalThis as R;
    const names = ["process", "require", "Buffer"] as const;
    const saved = names.map((n) => Object.getOwnPropertyDescriptor(g, n));
    for (const n of names) Object.defineProperty(g, n, { value: undefined, configurable: true, writable: true });
    let r: BuildResult;
    try {
      // only microtasks happen between the stub and the restore: nothing of the test runner runs while they are absent
      r = await build({ extends: theme(), colors: { ink: "#222222" } }, { adapters: ["css"] } as never, { adapters: { css: files } });
    } finally {
      names.forEach((n, i) => (saved[i] ? Object.defineProperty(g, n, saved[i]!) : delete g[n]));
    }
    expect(errors(r)).toEqual([]);
    expect(r.model!.tokens.find((t) => t.path === "colors.ink")).toBeDefined();
    expect(r.outputs).toEqual({ css: { "css-out.txt": "out" } });
  });

  it("the code under core/build names no Node global or module", () => {
    const dir = fileURLToPath(new URL("../src/core/build", import.meta.url));
    const bad: string[] = [];
    for (const f of readdirSync(dir)) {
      const sf = ts.createSourceFile(f, readFileSync(join(dir, f), "utf8"), ts.ScriptTarget.Latest, true);
      const visit = (n: ts.Node): void => {
        if (ts.isIdentifier(n) && ["process", "require", "Buffer", "__dirname", "__filename", "module"].includes(n.text) && !ts.isPropertyAccessExpression(n.parent)) bad.push(`${f}: ${n.text}`);
        if (ts.isImportDeclaration(n) && /^(node:|fs$|path$)/.test((n.moduleSpecifier as ts.StringLiteral).text)) bad.push(`${f}: ${(n.moduleSpecifier as ts.StringLiteral).text}`);
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(bad).toEqual([]);
  });

  it("the config is optional, and no adapter is the model and the messages only: no default css instance, no prefix note (the CLI owns both)", async () => {
    for (const config of [undefined, {}, { adapters: [] }] as (RefractConfig | undefined)[]) {
      const r = await build(theme(), config);
      expect(lines(r), JSON.stringify(config)).toEqual([COUNT]);
      expect(r.model).toBeDefined();
      expect(r.outputs).toEqual({});
      expect(r.stages.find((x) => x.name === "adapters")!.status).toBe("ran");
    }
  });

  it("a written config is read in memory; a named adapter comes from options.adapters", async () => {
    const written = await build(theme(), { prefix: "ds", adapters: [{ use: "css", name: "main" }] }, { adapters: { css: files } });
    expect(written.outputs).toEqual({ main: { "main-out.txt": "out" } });
    expect(lines(written)).toEqual([COUNT]);
  });

  it("an instance's `use` may be an adapter object (ADR 0001 decision 12), alone or with options; the config file keeps names", async () => {
    const seen: string[] = [];
    const obj = adapter(() => (seen.push("called"), [{ path: "x.txt", contents: "x" }]), "mine");
    const a = await build(theme(), { adapters: [obj, { use: obj, name: "second" }, "css"] } as never, { adapters: { css: files } });
    expect(errors(a)).toEqual([]);
    expect(Object.keys(a.outputs)).toEqual(["mine", "second", "css"]);
    expect(seen).toEqual(["called", "called"]);
    const b = await build(theme(), { adapters: [{ print: () => ({ "y.txt": "y" }) }] } as never);
    expect(Object.keys(b.outputs)).toEqual([]); // an object that defineAdapter did not make is no adapter
    expect(errors(b)).toEqual(["error[adapter.failed] adapters[0]"]);
    expect(b.messages.find((m) => m.code === "adapter.failed")!.problem).toContain("not made by defineAdapter");
  });

  it("an extends parent is read by the caller's loader, and a missing one is a message", async () => {
    const child = { extends: "@acme/ds/raw", colors: { ink: "#222222" } };
    const ok = await build(child, NONE, { load: (t) => (t.kind === "package" && t.name === "@acme/ds/raw" ? { default: theme() } : undefined) });
    expect(errors(ok)).toEqual([]);
    const missing = await build(child, NONE);
    expect(errors(missing)).toEqual(["error[merge.extends-unresolved] extends"]);
    expect(missing.messages.find((m) => m.code === "merge.extends-unresolved")!.problem).toContain("no loader was given");
    expect(missing.model).toBeUndefined();
  });
});

describe("2. the stop rule; an adapter instance fails alone", () => {
  it("a shape error stops before the model: no model message follows it", async () => {
    // the theme also has a model fault (an unknown reference); it is not reported until the shape is clean
    const t = theme({ colors: { ink: 12 }, components: { box: { css: { color: ref("colors.nope") } } } });
    const r = await build(t, NONE);
    expect(errors(r)).toEqual(["error[shape.wrong-form] colors.ink"]);
    expect(r.messages.some((m) => /^(ref|build)\./.test(m.code) && m.code !== "build.not-yet")).toBe(false);
    expect(r.model).toBeUndefined();
    const fixed = await build(theme({ components: { box: { css: { color: ref("colors.nope") } } } }), NONE);
    expect(errors(fixed)).toEqual(["error[ref.unknown-token] components.box.css.color.ref"]);
  });

  it("a shape error after a merge stops the same way; a child is checked as a partial", async () => {
    const child = await build({ extends: theme(), colors: { ink: 12 } }, NONE);
    expect(errors(child)).toEqual(["error[shape.wrong-form] colors.ink"]);
    expect(child.messages.find((m) => m.code === "shape.wrong-form")!.problem).toContain("found after merging");
    expect(child.stages.find((s) => s.name === "merge")!.status).toBe("ran");
    expect(child.stages.find((s) => s.name === "implied")!.status).toBe("skipped");
    const partialOk = await build({ extends: theme(), colors: { ink: "#222222" } }, NONE); // a child that lacks most of a theme is fine
    expect(errors(partialOk)).toEqual([]);
  });

  it("a merge error stops before the model", async () => {
    const r = await build({ extends: { extends: "x" } as never, colors: { ink: "#222222" } }, NONE);
    expect(errors(r)).toEqual(["error[merge.extends-unresolved] extends"]);
    expect(r.stages.map((s) => `${s.name}:${s.status}`)).toEqual([
      "config:ran", "shape:ran", "merge:ran", "implied:skipped", "context:skipped", "tokens:skipped", "apply:skipped", "rules:skipped", "references:skipped", "literals:skipped", "values:skipped", "adapters:skipped",
    ]);
    expect(r.model).toBeUndefined();
  });

  it("a meaning error stops before the adapters: none is called", async () => {
    const calls: string[] = [];
    const spy = adapter(() => (calls.push("css"), []));
    const bad = await build(theme({ components: { box: { css: { color: ref("colors.nope") } } } }), { adapters: ["css"] } as never, { adapters: { css: spy } });
    expect(calls).toEqual([]);
    expect(bad.stages.find((s) => s.name === "adapters")!.status).toBe("skipped");
    expect(bad.outputs).toEqual({});
    const good = await build(theme(), { adapters: ["css"] } as never, { adapters: { css: spy } });
    expect(calls).toEqual(["css"]);
    expect(good.stages.find((s) => s.name === "adapters")!.status).toBe("ran");
  });

  it("a warning never stops anything", async () => {
    const calls: string[] = [];
    const spy = adapter(() => (calls.push("css"), [{ path: "a.txt", contents: "x" }]));
    // utilities: a not-built-yet warning; layout.gutters.scal: a near-key warning
    const r = await build(theme({ utilities: true, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } }, gutters: { base: 12, scal: 2 } } }), { adapters: ["css"] } as never, { adapters: { css: spy } });
    expect(r.messages.some((m) => m.level === "warning")).toBe(true);
    expect(errors(r)).toEqual([]);
    expect(calls).toEqual(["css"]);
    expect(r.model).toBeDefined();
  });

  it("an adapter instance not built yet fails alone; the others print and the model stays", async () => {
    const r = await build(theme(), { adapters: ["css", "react-native", { use: "json" }, "swift"] } as never, { adapters: { css: files, json: files } });
    expect(Object.keys(r.outputs)).toEqual(["css", "json"]);
    expect(errors(r)).toEqual(["error[adapter.not-yet] adapters[1]", "error[adapter.not-yet] adapters[3]"]);
    const m = r.messages.find((x) => x.path === "adapters[1]")!;
    expect(m.problem).toContain("not supported yet");
    expect(m.problem).toContain("later 0.2 release");
    expect(m.problem + (m.fix ?? "")).not.toMatch(/M\d|ADR|\bQ\d|step \d/);
    expect(m.fix).toBe("remove the instance for now");
    expect(r.model).toBeDefined();
  });

  it("the styled-components adapter without its package says what to install", async () => {
    const r = await build(theme(), { adapters: ["css", "styled-components"] } as never, { adapters: { css: files } });
    expect(Object.keys(r.outputs)).toEqual(["css"]);
    expect(errors(r)).toEqual(["error[adapter.not-installed] adapters[1]"]);
    expect(r.messages.find((x) => x.path === "adapters[1]")!.fix).toContain("npm install -D @refractkit/styled-components");
  });

  it("the scss adapter without its package says what to install", async () => {
    const r = await build(theme(), { adapters: ["css", "scss"] } as never, { adapters: { css: files } });
    expect(Object.keys(r.outputs)).toEqual(["css"]);
    expect(errors(r)).toEqual(["error[adapter.not-installed] adapters[1]"]);
    expect(r.messages.find((x) => x.path === "adapters[1]")!.fix).toContain("npm install -D @refractkit/scss");
  });

  it("values: baked fails its instance alone; strategy: atomic reaches only an adapter that lists it", async () => {
    const baked = await build(theme(), { adapters: [{ use: "css", values: "baked" }, { use: "json" }] } as never, { adapters: { css: files, json: files } });
    expect(Object.keys(baked.outputs)).toEqual(["json"]);
    expect(errors(baked)).toEqual(["error[adapter.not-yet] adapters[0].values"]);
    const got: (string | undefined)[] = [];
    const seen = (strategies?: string[]) => { const a = adapter((ctx) => { got.push((ctx as { strategy?: string }).strategy); return []; }); return { ...a, capabilities: { ...a.capabilities, ...(strategies && { strategies }) } }; };
    const atomic = await build(theme(), { strategy: "atomic", adapters: ["css", "json"] } as never, { adapters: { css: seen(["composed", "atomic"]), json: seen() } });
    expect(errors(atomic)).toEqual([]);
    expect(got).toEqual(["atomic", undefined]);
    // an adapter that prints classes and not atomic says so, once, and stands beside one that does: the manifest has the atomic strings
    const of = (a: string, ...more: string[]) => { const x = seen(more.length > 0 ? ["composed", "atomic"] : ["composed"]); return { ...x, capabilities: { ...x.capabilities, family: "css" }, markup: () => ({ classes: { [a]: [`c-${a}`, ...more].join(" ") } }) }; };
    const t = theme({ components: { card: { css: { color: "red" } } } });
    for (const adapters of [["css", "scss"], ["scss", "css"]]) {
      const r = await build(t, { strategy: "atomic", adapters } as never, { adapters: { css: of("card.root", "_red"), scss: of("card.root") } });
      expect(errors(r)).toEqual([]);
      expect(r.messages.filter((m) => m.code === "adapter.composed").map((m) => [m.level, m.path, m.problem])).toEqual([["note", "strategy", "scss prints each part's whole CSS: its adapter has no atomic form"]]);
      const m = JSON.parse(r.files["manifest.json"] as string);
      expect([m.theme.strategy, m.components.card.parts.root.className]).toEqual(["atomic", "c-card.root _red"]);
    }
    const alone = await build(t, { strategy: "atomic", adapters: ["scss"] } as never, { adapters: { scss: of("card.root") } });
    expect(JSON.parse(alone.files["manifest.json"] as string).theme.strategy).toBe("composed");
    // a budget for classes nothing prints: a note of its own, which no level raises for the real budget
    const idle = await build(t, { strategy: "atomic", budget: { classAtoms: 1, strict: true }, adapters: ["scss"] } as never, { adapters: { scss: of("card.root") } });
    expect(idle.messages.filter((m) => m.path === "config.budget.classAtoms").map((m) => [m.level, m.code])).toEqual([["note", "build.budget-unused"]]);
  });

  it("an adapter that throws fails alone; its message names the instance", async () => {
    const boom = adapter(() => { throw new Error("no room"); });
    const r = await build(theme(), { adapters: ["css", { use: "json" }] } as never, { adapters: { css: boom, json: files } });
    expect(Object.keys(r.outputs)).toEqual(["json"]);
    expect(errors(r)).toEqual(["error[adapter.failed] adapters[0]"]);
    expect(r.messages.find((m) => m.code === "adapter.failed")!.problem).toContain("no room");
  });

  it("a configured css adapter that is not installed is an error naming the package", async () => {
    const r = await build(theme(), { adapters: ["css"] } as never);
    const m = r.messages.find((x) => x.code === "adapter.not-installed")!;
    expect(m.level).toBe("error");
    expect(m.path).toBe("adapters[0]");
    expect(m.problem).toContain("@refractkit/css");
    expect(m.fix).toContain("npm install -D @refractkit/css");
    expect(m.fix).toContain("init --adapter css");
    expect(r.outputs).toEqual({});
    expect(r.model).toBeDefined();
    const pkg = await build(theme(), { adapters: [{ use: "@acme/adapter-x" }] } as never);
    expect(pkg.messages.find((x) => x.code === "adapter.not-installed")!.problem).toContain("@acme/adapter-x");
  });

  it("a theme-level key not built yet is skipped with a warning and the rest builds", async () => {
    const r = await build(theme({ utilities: true, presets: { radix: RADIX } }), NONE);
    expect(lines(r)).toEqual(expect.arrayContaining(["warning[build.not-yet] presets.radix"]));
    expect(lines(r)).not.toContain("warning[build.not-yet] utilities"); // built since M2.5.T1.S3: the utility rules are in the model
    expect(r.model!.rules.some((x) => x.owner.kind === "utility")).toBe(true);
    for (const m of r.messages.filter((x) => x.code === "build.not-yet")) {
      expect(m.problem).toContain("not supported yet");
      expect(m.fix).toBe("remove it, or keep it: it is skipped until then");
    }
    expect(r.stages.filter((s) => s.status === "stub").map((s) => s.name)).toEqual(["rules"]);
    expect(r.model).toBeDefined();
  });

  it("a state entry with a guard or a native is applied unguarded, and warns until presets are built (strict: an error)", async () => {
    const states = { hover: { guard: { data: "rac" }, native: "outside", members: [{ data: "hovered" }] }, busy: { guard: { data: "rac" }, members: [{ data: "busy" }] } };
    const r = await build(theme({ states }), NONE);
    const w = r.messages.filter((x) => x.code === "build.not-yet");
    expect(w.map(line)).toEqual(["warning[build.not-yet] states.hover.guard", "warning[build.not-yet] states.hover.native", "warning[build.not-yet] states.busy.guard"]);
    expect(w[0]!.problem).toContain("apply to every element until presets are built");
    expect(w[0]!.problem).toContain("a later 0.2 release");
    expect(r.model).toBeDefined();
    const strict = await build(theme({ states }), NONE, { strict: true });
    expect(strict.messages.filter((x) => x.code === "build.not-yet").every((x) => x.level === "error")).toBe(true);
    expect(lines(await build(theme({ states: { open: [{ data: "x" }] } }), NONE)).some((x) => x.includes("build.not-yet"))).toBe(false);
  });

  it("the config keys not built yet: sourceMap on an instance", async () => {
    const r = await build(theme(), { adapters: [{ use: "css", sourceMap: true }] } as never, { adapters: { css: files } });
    expect(lines(r)).toEqual(
      expect.arrayContaining(["warning[build.not-yet] config.adapters[0].sourceMap"]),
    );
    expect(r.outputs).toEqual({ css: { "css-out.txt": "out" } });
  });

  it("a sheet for shadow roots and its prefix: isolated needs one of its own, inherit takes the theme's", async () => {
    const said = async (...adapters: object[]): Promise<string[]> => lines(await build(theme(), { prefix: "df", adapters: adapters.map((o) => ({ use: "css", ...o })) } as never, { adapters: { css: files } })).filter((l) => l.includes("config."));
    const page = { name: "page" };
    expect(await said(page, { shadow: "isolated" })).toEqual(["warning[config.shadow-prefix] config.adapters[1].shadow"]);
    expect(await said({ name: "card", shadow: "isolated", prefix: "df" }, page)).toEqual(["warning[config.shadow-prefix] config.adapters[0].shadow"]);
    expect(await said(page, { shadow: "inherit", prefix: "card" })).toEqual(["warning[config.shadow-prefix] config.adapters[1].prefix"]);
    for (const o of [{ shadow: "isolated", prefix: "card" }, { shadow: "inherit" }, { shadow: "inherit", prefix: "df" }, { prefix: "card" }]) expect(await said(page, o)).toEqual([]);
    // no page's sheet in the build: the helpers write the config's prefix, so a lone sheet takes it
    for (const o of [{ shadow: "isolated" }, { shadow: "inherit" }]) expect(await said(o)).toEqual([]);
    for (const o of [{ shadow: "isolated", prefix: "card" }, { prefix: "card" }]) expect(await said(o)).toEqual(["warning[config.shadow-prefix] config.adapters[0].prefix"]);
  });

  it("a config that fails its check stops everything and reports the config alone", async () => {
    const r = await build(theme(), { strategy: "nope" } as never);
    expect(r.stages.filter((s) => s.status !== "skipped").map((s) => s.name)).toEqual(["config"]);
    expect(errors(r).length).toBeGreaterThan(0);
    expect(r.messages.every((m) => m.code.startsWith("config.") || m.code.startsWith("shape."))).toBe(true);
  });

  it("a theme name the config lacks is an error", async () => {
    const r = await build(theme(), { ...NONE, themes: [{ name: "a", theme: "./a.ts" }] }, { theme: "b" });
    expect(errors(r)).toEqual(["error[config.unknown-theme] theme"]);
  });
});

describe("3. one list: dedupe, effective levels, order", () => {
  const m = (code: string, path: string, problem = "p", extra: Partial<Message> = {}): Message => ({ code, level: (CODES as R)[code].level, path, problem, ...extra });

  it("dedupe: the same message from two stages appears once; a literal-path message wins over the shape pattern at its path", () => {
    expect(dedupe([m("ref.unknown-token", "a.b"), m("ref.unknown-token", "a.b"), m("ref.unknown-token", "a.c")]).map((x) => x.path)).toEqual(["a.b", "a.c"]);
    expect(dedupe([m("shape.pattern", "x.y"), m("ref.literal-path", "x.y"), m("shape.pattern", "x.z")]).map(line)).toEqual(["error[ref.literal-path] x.y", "error[shape.pattern] x.z"]);
    // the same text in two themes is two messages
    expect(dedupe([m("ref.unknown-token", "a", "p", { theme: "one" }), m("ref.unknown-token", "a", "p", { theme: "two" })])).toHaveLength(2);
  });

  it("the out-of-list mode table check, run by the registry and the token walk, is one message at its path (the registry's, with its sources)", async () => {
    const r = await build(theme({ modes: { theme: ["light", "dark"] }, colors: { ink: { base: "#111111", modes: { theme: { dim: "#222222" } } } } }), NONE);
    const hits = r.messages.filter((x) => x.code === "build.mode-value-unknown");
    expect(hits.map((x) => x.path)).toEqual(["colors.ink.modes.theme.dim"]);
    expect(hits[0]!.sources).toEqual([{ path: "modes.theme" }]);
  });

  it("a literal that is a token path is one message, not a shape message and a literal message", async () => {
    for (const [t, want] of [
      [theme({ components: { box: { css: { color: "colors.ink" } } } }), ["value.mapped-count", "ref.literal-path"]], // the literal pass: a free-text place; the build goes on to the values
      [theme({ layout: { spacing: { base: 4, scale: { sm: 2, md: 4 }, wide: "layout.spacing.md" } } }), ["ref.literal-path"]], // the shape check: a typed slot; an error stops the build before the values
    ] as const) {
      const r = await build(t, NONE);
      const hits = r.messages.filter((x) => x.code !== "config.prefix-fallback");
      expect(hits.map((x) => x.code)).toEqual(want);
    }
  });

  it("the messages map applies: a level is changed, off drops the message, an error can't be lowered", async () => {
    const t = theme({ layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } }, gutters: { base: 12, scal: 2 } }, presets: { radix: RADIX } });
    const base = await build(t, NONE);
    expect(lines(base)).toEqual(expect.arrayContaining(["warning[shape.near-key] layout.gutters.scal", "warning[build.not-yet] presets.radix"]));
    const mapped = await build(t, { ...NONE, messages: { "shape.near-key": "off", "build.not-yet": "note" } });
    expect(lines(mapped)).not.toContain("warning[shape.near-key] layout.gutters.scal");
    expect(lines(mapped).some((l) => l.includes("layout.gutters.scal"))).toBe(false);
    expect(lines(mapped)).toContain("note[build.not-yet] presets.radix");
    // raised: a warning that is an error stops the run (the effective level decides the stop rule)
    const raised = await build(t, { ...NONE, messages: { "shape.near-key": "error" } });
    expect(errors(raised)).toEqual(["error[shape.near-key] layout.gutters.scal"]);
    expect(raised.model).toBeUndefined();
    expect(raised.stages.find((s) => s.name === "merge")!.status).toBe("skipped");
    // an error can't be lowered: the config says so and stops; the level function ignores it too
    const lowered = await build(t, { ...NONE, messages: { "ref.unknown-token": "note" } });
    expect(errors(lowered)).toEqual(['error[config.message-level] messages["ref.unknown-token"]']);
    expect(effectiveLevels([m("ref.unknown-token", "a")], { "ref.unknown-token": "note" }).map((x) => x.level)).toEqual(["error"]);
    expect(effectiveLevels([m("ref.unknown-token", "a")], { "ref.unknown-token": "off" })).toHaveLength(1);
  });

  it("a theme entry's messages win over the config's", async () => {
    const t = theme({ layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } }, gutters: { base: 12, scal: 2 } } });
    const cfg = { adapters: [] as never[], messages: { "shape.near-key": "off" }, themes: [{ name: "main", theme: t, messages: { "shape.near-key": "warning" } }] } as never;
    const r = await build(t, cfg);
    expect(lines(r)).toContain("warning[shape.near-key] layout.gutters.scal");
    const top = await build(t, { adapters: [] as never[], messages: { "shape.near-key": "off" }, themes: [{ name: "main", theme: t }] } as never);
    expect(lines(top)).not.toContain("warning[shape.near-key] layout.gutters.scal");
  });

  it('additions: "error" makes an unmarked addition an error; the map says the same; a contradicting map entry is config.message-level', async () => {
    const parent = theme();
    const child = { extends: parent, colors: { fresh: "#ff0000" } };
    const quiet = await build(child, NONE);
    expect(lines(quiet)).toEqual(expect.arrayContaining(["note[merge.additions] "]));
    expect(errors(quiet)).toEqual([]);
    const near = { extends: parent, colors: { brnd: "#ff0000" } }; // a near name: the note names the parent's colors.brand
    const strictAdd = await build(child, { ...NONE, additions: "error" });
    expect(errors(strictAdd)).toEqual(["error[merge.addition] colors.fresh"]);
    expect(strictAdd.model).toBeUndefined();
    expect(lines(await build(near, NONE))).toContain("note[merge.addition] colors.brnd");
    const viaMap = await build(near, { ...NONE, messages: { "merge.addition": "error" } });
    expect(errors(viaMap)).toEqual(["error[merge.addition] colors.brnd"]);
    // per theme entry: its additions wins
    const entry = await build(child, { adapters: [] as never[], additions: "error", themes: [{ name: "main", theme: child, additions: "note" }] } as never);
    expect(errors(entry)).toEqual([]);
    const clash = await build(child, { ...NONE, additions: "error", messages: { "merge.addition": "note" } });
    expect(lines(clash)).toContain('error[config.message-level] messages["merge.addition"]');
  });

  it('budget.strict is { "build.budget": "error" }; a contradicting map entry is config.message-level', async () => {
    expect(levelMap({ map: {}, budgetStrict: true })).toEqual({ map: { "build.budget": "error" }, messages: [] });
    expect(levelMap({ map: {}, budgetStrict: false }).map).toEqual({});
    expect(levelMap({ map: {}, additions: "error" }).map).toEqual({ "merge.addition": "error" });
    const c = levelMap({ map: { "build.budget": "note" }, budgetStrict: true });
    expect(c.map["build.budget"]).toBe("error");
    expect(c.messages.map(line)).toEqual(['error[config.message-level] messages["build.budget"]']);
    // the map applies to a message the short form names
    expect(effectiveLevels([m("build.budget", "")], levelMap({ map: {}, budgetStrict: true }).map).map((x) => x.level)).toEqual(["error"]);
    expect(effectiveLevels([m("build.budget", "")], {}).map((x) => x.level)).toEqual(["warning"]);
    const r = await build(theme(), { ...NONE, budget: { strict: true }, messages: { "build.budget": "note" } });
    expect(lines(r)).toContain('error[config.message-level] messages["build.budget"]');
  });

  it("strict turns the not-yet warnings into errors, over the map", async () => {
    const t = theme({ presets: { radix: RADIX } });
    const warn = await build(t, NONE);
    expect(lines(warn)).toContain("warning[build.not-yet] presets.radix");
    const strict = await build(t, NONE, { strict: true });
    expect(errors(strict)).toEqual(["error[build.not-yet] presets.radix"]);
    expect(strict.model).toBeUndefined();
    const overMap = await build(t, { ...NONE, messages: { "build.not-yet": "off" } }, { strict: true });
    expect(errors(overMap)).toEqual(["error[build.not-yet] presets.radix"]);
    const host = await build(theme(), UNBUILT, { ...FILES, strict: true });
    expect(errors(host)).toEqual(["error[build.not-yet] config.adapters[0].sourceMap"]);
    expect((await build(theme(), UNBUILT, FILES)).messages.find((x) => x.path === "config.adapters[0].sourceMap")!.level).toBe("warning");
    // other warnings stay warnings under strict
    const near = await build(theme({ layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } }, gutters: { base: 12, scal: 2 } } }), NONE, { strict: true });
    expect(lines(near)).toContain("warning[shape.near-key] layout.gutters.scal");
  });

  it("the messages are in document order, config messages first and adapter messages last, each with its path and theme label", async () => {
    const t = theme({
      components: { zeta: { css: { color: ref("colors.nope1") } }, alpha: { css: { color: ref("colors.nope2") } } },
      presets: { radix: RADIX },
    });
    const r = await build(t, { themes: [{ name: "main", theme: t }], adapters: ["scss", { use: "css", sourceMap: true }] } as never, { adapters: {} });
    const got = lines(r);
    const at = (s: string): number => got.findIndex((l) => l.includes(s));
    const lastConfig = Math.max(...got.map((l, i) => (l.includes("[config.") ? i : -1)));
    const firstTheme = got.findIndex((l) => /\[(ref|shape|build\.(?!not-yet))/.test(l));
    expect(lastConfig).toBeLessThan(firstTheme);
    expect(got).toContain("warning[build.not-yet] config.adapters[1].sourceMap");
    expect(at("components.zeta")).toBeLessThan(at("components.alpha")); // the document's order, not the alphabet's
    expect(at("components.alpha")).toBeLessThan(at("adapters[0]") === -1 ? got.length : at("adapters[0]"));
    // the model stops the adapters here (a reference is unknown), so run a clean theme for the trailing check
    const clean = await build(theme({ presets: { radix: RADIX } }), { themes: [{ name: "main", theme: theme() }], adapters: ["scss", { use: "css", sourceMap: true }] } as never);
    expect(lines(clean).slice(-2)).toEqual(["error[adapter.not-installed] adapters[0]", "error[adapter.not-installed] adapters[1]"]);
    expect(lines(clean).indexOf("warning[build.not-yet] presets.radix")).toBeGreaterThan(lines(clean).indexOf("warning[build.not-yet] config.adapters[1].sourceMap"));
    // every theme message names its theme and its path; config and adapter messages are about the project, so no theme label
    for (const x of r.messages) {
      expect(typeof x.path).toBe("string");
      if (/^(shape|ref|build|merge|name|value|condition)\./.test(x.code) && x.code !== "build.not-yet") expect(x.theme, line(x)).toBe("main");
    }
    expect(r.messages.find((x) => x.code === "ref.unknown-token")!.theme).toBe("main");
  });

  it("the file the caller names is on every message about the theme", async () => {
    const r = await build({ ...theme(), colors: { ink: 12 } }, NONE, { file: "theme.ts" });
    expect(r.messages.filter((x) => x.code.startsWith("shape.")).every((x) => x.file === "theme.ts")).toBe(true);
  });
});

describe("4. a JSON theme and the same theme in TS build equal models", () => {
  const same = async (tsTheme: R, jsonTheme: R) => {
    const a = await build(tsTheme, NONE);
    const b = await build(jsonTheme, NONE, { json: true });
    expect(errors(a)).toEqual([]);
    expect(errors(b)).toEqual([]);
    expect(b.model).toEqual(a.model);
    expect(lines(b)).toEqual(lines(a));
    return a;
  };

  it("1. tokens and a component: the helpers' objects are JSON as they are", async () => {
    const t = theme();
    const a = await same(t, { format: 2, ...JSON.parse(JSON.stringify(t)) });
    expect(a.model!.tokens.length).toBeGreaterThan(2);
  });

  it('2. an alias string in JSON reads as a reference, as ref() does in TS', async () => {
    const tsTheme = { ...L, components: { box: { css: { color: ref("colors.ink"), paddingInline: ref("layout.spacing.md") } } } };
    const jsonTheme = { format: 2, ...L, components: { box: { css: { color: "{colors.ink}", paddingInline: "{layout.spacing.md}" } } } };
    await same(tsTheme, jsonTheme);
    // and the TS spelling of an alias is an error naming ref(), where JSON's is a reference
    const wrong = await build({ ...L, components: { box: { css: { color: "{colors.ink}" } } } }, NONE);
    expect(errors(wrong)).toEqual(["error[ref.alias-in-ts] components.box.css.color"]);
  });

  it("3. a child theme, a mode table and brands", async () => {
    const parent = {
      ...L,
      modes: { theme: ["light", "dark"] },
      colors: { ink: { base: "#111111", modes: { theme: { dark: "#f5f5f5" } } }, brand: { ladder: "#6d28d9" } },
      brands: { ocean: { colors: { brand: "#0369a1" } } },
      components: { box: { css: { color: ref("colors.ink"), background: ref("colors.brand.700") } } },
    };
    const child = { extends: parent, colors: { brand: "#166534" } };
    const a = await build(child, NONE);
    const b = await build({ format: 2, ...JSON.parse(JSON.stringify(child)) }, NONE, { json: true });
    expect(errors(a)).toEqual([]);
    expect(errors(b)).toEqual([]);
    expect(b.model).toEqual(a.model);
    expect(lines(b)).toEqual(lines(a));
    expect(a.model!.context.modes["theme"]).toBeDefined();
  });

  it("a JSON theme with no `format` is a shape error; a TS theme gets it", async () => {
    const r = await build(JSON.parse(JSON.stringify(theme())), NONE, { json: true });
    expect(errors(r)).toEqual(["error[shape.missing-key] format"]);
    expect(errors(await build(theme(), NONE))).toEqual([]);
  });
});

describe("5. the review's fixes (step 96b)", () => {
  const built = existsSync(fileURLToPath(new URL("../dist/build.cjs", import.meta.url)));

  it.skipIf(!built)("the built bundle runs in an empty context: no process, require, Buffer, fs or path (the browser claim)", async () => {
    const dist = fileURLToPath(new URL("../dist/", import.meta.url));
    const cache = new Map<string, { exports: Record<string, unknown> }>();
    const ctx = vm.createContext({});
    const load = (file: string): Record<string, unknown> => {
      const hit = cache.get(file);
      if (hit) return hit.exports;
      const mod = { exports: {} as Record<string, unknown> };
      cache.set(file, mod);
      const fn = vm.runInContext(`(function (exports, require, module) {${readFileSync(join(dist, file), "utf8")}\n})`, ctx, { filename: file }) as (...a: unknown[]) => void;
      fn(mod.exports, (spec: string) => {
        if (!/^\.\//.test(spec)) throw new Error(`the bundle requires ${spec}: a browser has no such module`);
        return load(spec.replace(/^\.\//, ""));
      }, mod);
      return mod.exports;
    };
    (ctx as R)["__build"] = load("build.cjs")["build"];
    expect(vm.runInContext("typeof process + typeof require + typeof Buffer + typeof module", ctx)).toBe("undefinedundefinedundefinedundefined");
    // the theme is made inside the context: a plain object of another realm is not a plain object here
    const out = (await vm.runInContext(
      `(async () => {
        const theme = JSON.parse(${JSON.stringify(JSON.stringify({ format: 2, colors: { ink: "#111111" }, components: { box: { css: { color: "{colors.ink}" } } }, extends: undefined }))});
        const r = await __build(theme, { adapters: [{ [Symbol.for("@refractkit/core/adapter")]: true, name: "a", capabilities: { kinds: ["color", "length", "number", "string"], cascade: "layers" }, print: () => [{ path: "a.txt", contents: "a" }] }] }, { json: true });
        return JSON.stringify({ errors: r.messages.filter((m) => m.level === "error").map((m) => m.code + m.problem), tokens: r.model.tokens.map((t) => t.path), outputs: r.outputs, stages: r.stages.map((x) => x.status).join() });
      })()`,
      ctx,
    )) as string;
    expect(JSON.parse(out)).toEqual({ errors: [], tokens: ["colors.ink"], outputs: { a: { "a.txt": "a" } }, stages: "ran,ran,ran,ran,ran,ran,ran,stub,ran,ran,ran,ran" });
  });

  it("shape.near-key warns only when the value fits the near key: a number is not a scale object", async () => {
    const warn = (t: R) => build(t, NONE).then((r) => lines(r).filter((l) => l.includes("near-key")));
    expect(await warn(theme({ effects: { opacity: { stale: 0.6 } } }))).toEqual([]);
    expect(await warn(theme({ layout: { spacing: { base: 4, scale: { sm: 2, md: 4 }, stale: 2 } } }))).toEqual(["warning[shape.near-key] layout.spacing.stale"]); // fits a ratio
    expect(await warn(theme({ layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } }, gutters: { base: 12, scal: 2 } } }))).toEqual(["warning[shape.near-key] layout.gutters.scal"]);
  });

  it("brands: each full form runs through tokens, references and literals; a fault only the brand's form has is under brands.<name>, once", async () => {
    const t = theme({ breakpoints: true, colors: { ink: "#111111", brand: { ladder: "#6d28d9" } }, brands: { ocean: { colors: { ink: { base: "#0369a1", at: { md: "#ffffff" }, when: [{ if: { at: "md" }, value: "#000000" }] } } } } });
    const r = await build(t, NONE);
    const hits = r.messages.filter((m) => m.path.startsWith("brands.ocean"));
    expect(hits.map(line)).toEqual(expect.arrayContaining(["error[build.token-cell-twice] brands.ocean.colors.ink.when[0]"]));
    expect(new Set(hits.map(line)).size).toBe(hits.length);
    expect(r.model).toBeUndefined();
    // the same fault in the parent's content is said once at the parent's path, not again under every brand
    const parentFault = await build(theme({ components: { box: { css: { color: ref("colors.nope") } } }, brands: { ocean: { colors: { ink: "#0369a1" } }, lake: { colors: { ink: "#0ea5e9" } } } }), NONE);
    expect(errors(parentFault)).toEqual(["error[ref.unknown-token] components.box.css.color.ref"]);
  });

  it("every message's theme is the layer that wrote the path: the config's theme name for the theme itself, a parent's file for a parent's fault; never (this theme)", async () => {
    const parent = theme({ components: { box: { css: { color: ref("colors.ink") } } } });
    const child = { extends: "./parent.ts", colors: { fresh: "#ff0000" } };
    const r = await build(child, { adapters: [], themes: [{ name: "main", theme: child }] } as never, { file: "/app/theme.ts", load: () => parent });
    expect(r.messages.length).toBeGreaterThan(0);
    for (const m of r.messages) expect(m.theme, line(m)).toBe("main");
    expect(r.messages.some((m) => m.theme === "(this theme)")).toBe(false);
    // a parent's own fault is the parent's
    const bad = await build({ extends: "./parent.ts", colors: { ink: "#222222" } }, NONE, { file: "/app/theme.ts", load: () => ({ ...parent, colors: { ink: "#111111", brand: 12 } }) });
    expect(bad.messages.find((m) => m.code === "shape.wrong-form")?.theme).toBeDefined();
    const none = await build(theme(), NONE);
    expect(none.messages.every((m) => m.theme === undefined || m.theme === "theme")).toBe(true);
  });

  it("strict raises build.not-yet and nothing else: config keys are build.not-yet at a config. path; there is no config.not-supported-yet", async () => {
    expect("config.not-supported-yet" in CODES).toBe(false);
    const warn = await build(theme(), UNBUILT, FILES);
    expect(lines(warn)).toEqual(["warning[build.not-yet] config.adapters[0].sourceMap", COUNT]);
    const strict = await build(theme(), UNBUILT, { ...FILES, strict: true });
    expect(errors(strict)).toEqual(["error[build.not-yet] config.adapters[0].sourceMap"]);
    const other = await build(theme({ layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } }, gutters: { base: 12, scal: 2 } } }), NONE, { strict: true });
    expect(lines(other)).toEqual([COUNT, "warning[shape.near-key] layout.gutters.scal"]);
  });

  it("the not-yet table has the shape { feature, milestone, release? }, and the text prints a release when one is cut, never the milestone", async () => {
    const { NOT_YET_ADAPTERS, whenOf } = await import("../src/core/messages/not-yet");
    for (const row of Object.values(NOT_YET_ADAPTERS)) expect(Object.keys(row).sort()).toEqual(expect.arrayContaining(["feature", "milestone"]));
    expect(whenOf({ feature: "x", milestone: "M2.2" })).toBe("a later 0.2 release");
    expect(whenOf({ feature: "x", milestone: "M2.2", release: "0.2.4" })).toBe("0.2.4");
    expect(whenOf({ feature: "x", milestone: "M4.3", outside02: true })).toBe("a later release");
    const r = await build(theme(), { adapters: ["swift"] } as never);
    expect(r.messages.find((m) => m.code === "adapter.not-yet")!.problem).toContain("a later release");
    expect(JSON.stringify(r.messages)).not.toMatch(/M\d\.\d/);
  });

  it("an adapter that returns nothing fails alone; a supplied adapter wins over the not-yet table", async () => {
    const r = await build(theme(), { adapters: ["css", "json"] } as never, { adapters: { css: adapter(() => undefined as never), json: files } });
    expect(Object.keys(r.outputs)).toEqual(["json"]);
    expect(errors(r)).toEqual(["error[adapter.failed] adapters[0]"]);
    expect(r.messages.find((m) => m.code === "adapter.failed")!.problem).toContain("returned nothing");
    const scss = await build(theme(), { adapters: ["scss"] } as never, { adapters: { scss: files } });
    expect(errors(scss)).toEqual([]);
    expect(Object.keys(scss.outputs)).toEqual(["scss"]);
  });

  it("a raw theme that is not an object is one shape message, never a throw", async () => {
    for (const raw of [undefined, null, "x", 3, [1, 2]]) {
      const r = await build(raw, NONE);
      expect(r.messages.map((m) => m.code), String(raw)).toEqual(["shape.wrong-form"]);
      expect(r.messages[0]!.path).toBe("");
      expect(r.model).toBeUndefined();
      expect(r.stages.find((x) => x.name === "merge")!.status).toBe("skipped");
    }
  });

  it("dedupe keys carry the fix and the theme: two messages that differ in either are two", () => {
    const m = (extra: Partial<Message>): Message => ({ code: "ref.unknown-token", level: "error", path: "a", problem: "p", fix: "one", ...extra });
    expect(dedupe([m({}), m({ fix: "two" })])).toHaveLength(2);
    expect(dedupe([m({ code: "build.mode-value-unknown", theme: "x" }), m({ code: "build.mode-value-unknown", theme: "y" })])).toHaveLength(2);
    expect(dedupe([m({ code: "build.mode-value-unknown", theme: "x" }), m({ code: "build.mode-value-unknown", theme: "x", problem: "other" })])).toHaveLength(1);
  });
});

// ---- the reference examples (read-only corpus in the notes repo), built for real
describe("the examples (build-config, child-themes, brands, states)", () => {
  const candidates = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url)), fileURLToPath(new URL("../../../../scratch/subsystem-examples", import.meta.url))];
  const corpus = candidates.find((c) => c !== undefined && existsSync(join(c, "build-config")));
  const load = async (rel: string): Promise<R> => (await import(/* @vite-ignore */ pathToFileURL(join(corpus!, rel)).href)) as R;
  const source = (rel: string): string => readFileSync(join(corpus!, rel), "utf8");
  const required = Boolean(process.env["REFRACT_EXAMPLES_DIR"]);
  if (!corpus && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const suite = corpus ? describe : describe.skip;
  const ADAPTERS = { css: files, json: files, dtcg: files };
  /** Exports that are not themes: configs, a package.json, a list of seeds for `retheme`, a map of files. */
  const NOT_THEMES = /^(config|packageJson|names|files|partials|seeds)$/;
  /** Partials a theme `include`s (a fragment of components, not a theme of its own): they need their theme to build. */
  const FRAGMENTS = new Set(["build-config/10-figma-first.ts:buttons", "build-config/10-figma-first.ts:forms"]);
  const THEME_KEYS = ["colors", "typography", "layout", "borders", "effects", "animation", "components", "globals", "modes", "brands", "breakpoints", "containers", "extends", "presets", "states"];
  const themesOf = (mod: R, rel: string): [string, R][] =>
    Object.entries<R>(mod).filter(([name, v]) => !NOT_THEMES.test(name) && v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).some((k) => THEME_KEYS.includes(k)) && !FRAGMENTS.has(`${rel}:${name}`));

  /** What each file promises, as `[export, [level, code, path][]]`; every text in `says` is in the file's own comments. */
  const PROMISES: Record<string, { says: string[]; cases: [string, string[]][] }> = {
    "child-themes/03-removing-things.ts": { says: ["`null`"], cases: [["child", [COUNT]], ["stale", ["warning[merge.null-missing] colors.legacy", COUNT]]] },
    "child-themes/05-merge-traps.ts": {
      says: ["`theme.dark`", "The warning names `hover`", "the warning names md"],
      cases: [["trap", ["note[build.implied] ", "warning[merge.hidden-base] colors.surface", "warning[merge.hidden-base] colors.danger", "warning[merge.hidden-base] layout.gutters"]], ["fixed", ["note[build.implied] "]]],
    },
    "brands/04-dark-values-in-a-brand.ts": { says: ["brands.mist: colors.surface writes a base the parent hides at theme.dark"], cases: [["default", ["note[build.implied] ", COUNT, "warning[merge.hidden-base] brands.mist.colors.surface"]]] },
    "brands/05-which-route.ts": { says: ["It adds a token and a component here"], cases: [["default", [COUNT]], ["blue", [COUNT, "note[value.mapped-count] brands.ocean.colors", "note[value.mapped-count] brands.lake.colors"]], ["client", ["note[merge.additions] ", COUNT]]] },
    "brands/07-what-a-brand-may-hold.ts": {
      says: ["brands.tight: layout.gutters writes a base the parent hides at md: write the entry in the brand too, or move the steps the token reads"],
      cases: [["default", [COUNT, "warning[merge.hidden-base] brands.tight.layout.gutters"]], ["wide", [COUNT, "warning[merge.hidden-base] brands.tight.layout.gutters"]]],
    },
    "build-config/05-utilities-and-content.ts": { says: ["`content` is a config key"], cases: [["default", [COUNT]]] }, // utilities build since M2.5.T1.S3, keep since M2.5.T4.S1
    "states/05-data-aria-and-class-forms.ts": { says: ["stale"], cases: [["default", [COUNT]]] }, // `stale: 0.6` is a token, not a misspelt `scale`
    "states/11-beast-mode.ts": { says: ["stale"], cases: [["default", [COUNT]]] }, // the group- prefixes build since M2.5.T1.S4
    "states/09-utilities-and-globals.ts": { says: ["utilities"], cases: [["default", [COUNT]]] },
    "states/10-brands-and-child-themes.ts": { says: ["highlighted"], cases: [["default", [COUNT]], ["child", ["note[merge.additions] ", COUNT, "note[merge.removed-condition] components.option.states.highlighted"]]] },
    "child-themes/07-scoped-and-unscoped.ts": { says: ["`presets`"], cases: [["default", ["warning[build.not-yet] presets.radix", COUNT]], ["rebuilt", [COUNT]]] }, // S16: card's tone=brand has its own hover since step 158 (ADR 0004 d2)
  };

  suite("every example theme builds with no error where its comments promise none", () => {
    const dirs = ["build-config", "child-themes", "brands", "states"];
    const all: [string, string][] = (corpus ? dirs : []).flatMap((d) => readdirSync(join(corpus!, d)).filter((f) => /^\d\d-.*\.ts$/.test(f)).map((f): [string, string] => [d, f]));

    it("finds the four folders' files", () => {
      expect(all.length).toBeGreaterThanOrEqual(45);
    });

    it("builds every exported theme: no error, a model", async () => {
      let built = 0;
      const failed: string[] = [];
      for (const [d, f] of all) {
        const rel = `${d}/${f}`;
        const m_ = await load(rel);
        for (const [name, t] of themesOf(m_, rel)) {
          // a file that exports a `config` builds its default theme with it
          const own = name === "default" && m_["config"] !== undefined;
          const r = await build(structuredClone(t), own ? structuredClone(m_["config"]) : NONE, own ? { ...(m_["packageJson"] && { packageJson: m_["packageJson"] }), adapters: ADAPTERS } : {});
          built++;
          const errs = errors(r);
          const hard = own ? errs.filter((l) => !l.startsWith("error[adapter.")) : errs; // a config names instances that are not built yet
          if (hard.length > 0 || r.model === undefined) failed.push(`${rel}:${name} ${errs.join(" | ")}`);
        }
      }
      expect(failed).toEqual([]);
      expect(built).toBeGreaterThanOrEqual(90);
    });

    it("builds the two figma-first fragments' theme: the partial is not a theme alone, the foundations are", async () => {
      const m = await load("build-config/10-figma-first.ts");
      expect(errors(await build(structuredClone(m["foundations"]), NONE))).toEqual([]);
      // a fragment alone names tokens its theme holds: the build says so, collect-all
      expect(errors(await build(structuredClone(m["buttons"]), NONE)).every((l) => l.startsWith("error[ref.unknown-token]"))).toBe(true);
    });

    it("the count of mapped colours on a real brand theme (brands/05, blue): the theme's number and places, and each brand's own difference with its prefix (M1.T3.S11)", async () => {
      const r = await build(structuredClone((await load("brands/05-which-route.ts"))["blue"]), NONE);
      const notes = r.messages.filter((m) => m.code === "value.mapped-count");
      expect(notes.map((m) => m.path)).toEqual(["colors", "brands.ocean.colors", "brands.lake.colors"]);
      expect(notes[0]!.problem).toBe("7 of 15 colours had their chroma lowered to fit sRGB (colors.brand.50, colors.brand.100, colors.brand.200 and 4 more); expected for a ladder's lightest and darkest steps (`refract check --list=mapped` to show)");
      expect(notes[0]!.sources!.map((x) => x.path)).toEqual(["colors.brand.50", "colors.brand.100", "colors.brand.200", "colors.brand.300", "colors.brand.400", "colors.brand.500", "colors.brand.950"]);
      // a brand reports the tokens it maps that the theme does not: two steps here
      expect(notes[1]!.problem).toBe("2 of 15 colours had their chroma lowered to fit sRGB (brands.ocean.colors.brand.800, brands.ocean.colors.brand.900); expected for a ladder's lightest and darkest steps (`refract check --list=mapped` to show)");
      expect(notes[1]!.sources!.map((x) => x.path)).toEqual(["brands.ocean.colors.brand.800", "brands.ocean.colors.brand.900"]);
      expect(notes[2]!.problem).toContain("brands.lake.colors.brand.800");
    });

    it("each promised message appears, with its code and path, and nothing else is said", async () => {
      for (const [rel, { says, cases }] of Object.entries(PROMISES)) {
        const text = source(rel);
        for (const s of says) expect(text.includes(s), `${rel} says ${s}`).toBe(true);
        const mod = await load(rel);
        for (const [name, expected] of cases) {
          const r = await build(structuredClone(mod[name]), NONE);
          expect(lines(r), `${rel}:${name}`).toEqual(expected);
        }
      }
    });

    it("the build-config examples build with their own config: the instances not built yet fail alone, every other message is as the config says", async () => {
      let withConfig = 0;
      for (const [d, f] of all.filter(([d]) => d === "build-config")) {
        const rel = `${d}/${f}`;
        const m = await load(rel);
        if (m["config"] === undefined || m["default"] === undefined) continue;
        withConfig++;
        const r = await build(structuredClone(m["default"]), structuredClone(m["config"]), { ...(m["packageJson"] && { packageJson: m["packageJson"] }), adapters: ADAPTERS });
        const bad = r.messages.filter((x) => x.level === "error" && !x.code.startsWith("adapter."));
        expect(bad.map(line), rel).toEqual([]);
        expect(r.model, rel).toBeDefined();
        for (const x of r.messages.filter((y) => y.level === "error")) expect(["adapter.not-yet", "adapter.not-installed"], `${rel} ${line(x)}`).toContain(x.code);
      }
      expect(withConfig).toBeGreaterThanOrEqual(10);
    });

    it("14: the beast config: not-yet instances fail alone, the others print, the messages map silences near-key, additions and budget.strict map onto their codes", async () => {
      const m = await load("build-config/14-beast-mode.ts");
      const r = await build(structuredClone(m["default"]), structuredClone(m["config"]), { packageJson: m["packageJson"], adapters: ADAPTERS });
      const got = lines(r);
      expect(got).toEqual(expect.arrayContaining(["error[adapter.not-installed] adapters[3]", "error[adapter.not-installed] adapters[4]", "error[adapter.not-yet] adapters[1].values"]));
      expect(got).not.toContain("warning[build.not-yet] config.content"); // content is scanned now (step 184)
      expect(got).not.toContain("warning[build.not-yet] config.themes[0].include"); // include is read by the CLI now (step 187)
      expect(got.some((l) => l.includes("config.adapters[2]"))).toBe(false); // the sheet for shadow roots prints (step 216)
      expect(got).toContain("warning[build.not-yet] config.adapters[0].sourceMap");
      expect(got.some((l) => l.includes("shape.near-key"))).toBe(false);
      // the instances that build this theme and are installed print: css, shadow, json, dtcg (css-dark is baked)
      expect(Object.keys(r.outputs).sort()).toEqual(["css", "dtcg", "json", "shadow"]); // json-native builds from the native entry, not this theme
      expect(r.model).toBeDefined();
      // additions: "error" is the map's `merge.addition: error`: a child that adds without $new is an error here
      const child = { extends: structuredClone(m["default"]), colors: { fresh: "#ff0000" } };
      const e = await build(child, structuredClone(m["config"]), { adapters: ADAPTERS });
      expect(errors(e).filter((l) => l.includes("merge.addition"))).toEqual(["error[merge.addition] colors.fresh"]);
    });
  });
});

describe("onModel (step 202): the CLI's hook for the finished model", () => {
  it("is called once with the frozen model before an adapter prints, and the model is the one the result holds", async () => {
    const order: string[] = [];
    let given: unknown;
    const probe = adapter(() => (order.push("print"), [{ path: "x.txt", contents: "x" }]), "probe");
    const r = await build(theme(), { adapters: [probe] } as never, { onModel: (m: unknown) => (order.push("onModel"), (given = m)) } as never);
    expect(errors(r)).toEqual([]);
    expect(order).toEqual(["onModel", "print"]);
    expect(given).toBe(r.model);
    expect(Object.isFrozen(given)).toBe(true);
  });

  it("is not called when the model has an error (the adapters stage does not run)", async () => {
    const calls: unknown[] = [];
    const probe = adapter(() => [{ path: "x.txt", contents: "x" }], "probe");
    const r = await build(theme({ components: { box: { css: { color: ref("colors.nope") } } } }), { adapters: [probe] } as never, { onModel: (m: unknown) => calls.push(m) } as never);
    expect(errors(r).length).toBeGreaterThan(0);
    expect(calls).toEqual([]);
  });
});

describe("anchorFrom is the merge's key, not the author's (R63, M1.T9.S70)", () => {
  const FIX = "remove it: Refract sets this key itself when a child theme changes a parent's seed; to build on a published theme, write extends";
  it("1. the author's own file may not write ladder.anchorFrom: shape.unknown-key, and the keys list does not offer it", async () => {
    const r = await build({ colors: { teal: { base: "#0d9488", ladder: { anchorFrom: "#000" } } } }, NONE);
    const m = r.messages.find((x) => x.code === "shape.unknown-key");
    expect(m?.path).toBe("colors.teal.ladder.anchorFrom");
    expect(m?.problem).toBe("unknown key in a ladder (keys: curve, labels, at, anchor, lightness)");
    expect(m?.fix).toBe(FIX);
    expect(errors(r)).toEqual(["error[shape.unknown-key] colors.teal.ladder.anchorFrom"]);
    // a child's own file is the author's too
    const child = await build({ extends: theme(), colors: { brand: { ladder: { anchorFrom: "#000" } } } }, NONE);
    expect(errors(child)).toEqual(["error[shape.unknown-key] colors.brand.ladder.anchorFrom"]);
  });

  it("1b. the same in a brand, in a mode entry's ladder, and in a JSON theme", async () => {
    const brand = await build(theme({ brands: { b: { colors: { brand: { ladder: { anchorFrom: "#000" } } } } } }), NONE);
    expect(errors(brand)).toEqual(["error[shape.unknown-key] brands.b.colors.brand.ladder.anchorFrom"]);
    const entry = await build({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#0d9488", ladder: true, modes: { theme: { dark: { base: "#042f2e", ladder: { anchorFrom: "#000" } } } } } } }, NONE);
    expect(errors(entry)).toEqual(["error[shape.unknown-key] colors.c.modes.theme.dark.ladder.anchorFrom"]);
    const json = await build({ format: 2, colors: { teal: { base: "#0d9488", ladder: { anchorFrom: "#000" } } } }, NONE, { json: true });
    expect(errors(json)).toEqual(["error[shape.unknown-key] colors.teal.ladder.anchorFrom"]);
  });

  it("1c. a parent that is the author's own file is refused too, at its path in that file; a package or an inline parent is not", async () => {
    const withKey = { format: 2, colors: { ink: "#111111", brand: { base: "#166534", ladder: { anchor: 700, anchorFrom: "#6d28d9" } } } };
    const file = await build({ extends: "./parent.ts", colors: { ink: "#222222" } }, NONE, { file: "/app/theme.ts", load: () => withKey });
    expect(errors(file)).toEqual(["error[shape.unknown-key] colors.brand.ladder.anchorFrom"]);
    expect(file.messages.find((m) => m.code === "shape.unknown-key")?.theme).toBe("/app/parent.ts");
    const inline = await build({ extends: withKey, colors: { ink: "#222222" } }, NONE, { file: "/app/theme.ts" });
    expect(errors(inline)).toEqual([]);
  });

  // 2 and 3 are guards: they pass before the change as well (the merge and a published raw theme keep working).
  it("2. (guard) a child that re-seeds a parent's ladder still gets anchorFrom in the merged theme", async () => {
    const r = await build({ extends: theme(), colors: { brand: "#166534" } }, NONE);
    expect(errors(r)).toEqual([]);
    expect((r.raw as R)["colors"].brand.ladder.anchorFrom).toBe("#6d28d9");
  });

  it("3. (guard) a theme that extends a published raw theme holding anchorFrom builds", async () => {
    const published = { format: 2, colors: { ink: "#111111", brand: { base: "#166534", ladder: { anchor: 700, anchorFrom: "#6d28d9" } } } }; // the raw.js of a child package
    const child = { extends: "@acme/ds/raw", colors: { ink: "#222222" } };
    const r = await build(child, NONE, { load: (t) => (t.kind === "package" && t.name === "@acme/ds/raw" ? { default: published } : undefined) });
    expect(errors(r)).toEqual([]);
    expect(r.model).toBeDefined();
  });

  it("4. the published schema and types do not offer anchorFrom", () => {
    const dir = fileURLToPath(new URL("..", import.meta.url));
    expect(readFileSync(join(dir, "schema/theme.schema.json"), "utf8")).not.toContain("anchorFrom");
    expect(readFileSync(join(dir, "src/core/types/raw-theme.generated.ts"), "utf8")).not.toContain("anchorFrom");
  });
});
