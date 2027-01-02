// Step 204 (M1.T7.S1): the DTCG adapter, token part: the worked example against its golden, modes as modifiers, the tokens it can't print, and a build through the CLI.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { dtcg } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PROFILE_ON = { use: "dtcg", profile: true };
/** @param instance the adapter instance: the default is plain DTCG (no profile); `PROFILE_ON` adds it. */
const run = async (theme: R, options: R = {}, instance: string | R = "dtcg") => {
  const r = await build(theme, { prefix: "df", adapters: [instance] } as never, { adapters: { dtcg }, ...options });
  const files = (r.outputs["dtcg"] ?? {}) as Record<string, string>;
  const json = (name: string): R => JSON.parse(files[`dtcg/${name}`] ?? "null") as R;
  const left = r.messages.filter((m) => m.code === "dtcg.left-out");
  return { r, files, json, left, names: Object.keys(files).map((f) => f.replace(/^dtcg\//, "")) };
};
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
/** Every token of a token file as `path -> token`, a `$root` token at its group's path. */
// a token with no `$type` has its group's (DTCG 2025.10 group type inheritance, which the adapter uses since step 251)
const tokensOf = (doc: R, prefix = "", inherited: unknown = doc["$type"]): Record<string, R> =>
  Object.fromEntries(Object.entries(doc).flatMap(([k, v]) => (k.startsWith("$") && k !== "$root" ? [] : "$value" in v ? [[`${prefix}${k === "$root" ? "" : k}`.replace(/\.$/, ""), v["$type"] === undefined && inherited !== undefined ? { $type: inherited, ...v } : v]] : Object.entries(tokensOf(v, `${prefix}${k}.`, v["$type"] ?? inherited)))));

const small = (extra: R = {}): R => ({
  format: 2,
  modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } }, tone: ["accent", "danger"] },
  colors: {
    brand: { ladder: "#6d28d9" },
    ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
    flat: "#336699",
    link: { base: { ref: "colors.brand.600" }, modes: { theme: { dark: { ref: "colors.brand.300" } } } },
    signal: { base: "#16a34a", modes: { tone: { danger: { ref: "colors.brand.600" } } } },
    same: { ref: "colors.brand.600" },
  },
  ...extra,
});

const GOLDEN_FILES = ["base.tokens.json", "size.lg.tokens.json", "size.sm.tokens.json", "theme.dark.tokens.json", "theme.resolver.json", "tone.danger.tokens.json", "tone.neutral.tokens.json"];

describe("the worked example", () => {
  it("prints the golden: the resolver, the base set and a file per mode value that changes a token, byte for byte", async () => {
    const { r, files, names } = await run(await worked());
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(names.sort()).toEqual(GOLDEN_FILES);
    for (const f of GOLDEN_FILES) expect(files[`dtcg/${f}`], f).toBe(readFileSync(golden("expected", "dtcg", f), "utf8"));
  });

  it("base.tokens.json has every visible token at its default, each with a real $value and a $type: a ladder step, a derived colour and a scale step included", async () => {
    const { r, json, left } = await run(await worked());
    const all = tokensOf(json("base.tokens.json"));
    expect(left).toEqual([]);
    expect(Object.keys(all).length).toBe(r.model!.tokens.length + 1); // every token of the model, and the typography composite of its `control` mixin
    for (const [path, t] of Object.entries(all)) {
      expect(typeof t["$type"], path).toBe("string");
      expect(t["$value"], path).toBeDefined();
    }
    expect(all["colors.neutral.700"]).toMatchObject({ $type: "color", $value: { colorSpace: "srgb", hex: expect.stringMatching(/^#[0-9a-f]{6}$/) } }); // a ladder step
    expect(all["colors.neutral.ink-10"]).toMatchObject({ $type: "color", $value: { alpha: 0.1 } }); // a derived colour
    expect(all["layout.spacing.md"]).toMatchObject({ $type: "dimension", $value: { unit: expect.stringMatching(/^(px|rem)$/) } }); // a scale step
    expect(all["colors.accent"]!["$value"]).toBe("{colors.violet.400}"); // an alias stays one, and a token with children sits at its group's $root
    expect(json("base.tokens.json")["colors"]["accent"]["$root"]["$value"]).toBe("{colors.violet.400}");
    expect(r.messages.some((m) => m.code === "dtcg.left-out-count")).toBe(false);
  });

  it("a colour's hex is core's mapped hex of the same value (the spelling every value output prints), and its components round-trip to it exactly", async () => {
    const { json } = await run(await worked());
    const seen = new Map<string, string>();
    const spy = defineAdapter({ name: "spy", capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" }, print: (model, core) => { for (const e of core.values(model)) if (e.kind === "color" && e.value !== undefined && typeof (e.value as { value: unknown }).value === "object") seen.set(e.path, core.spell(e.value, "hex").slice(0, 7)); return []; } });
    const sr = await build(await worked(), { prefix: "df", adapters: [spy] } as never);
    expect(sr.messages.filter((m) => m.level === "error").map((m) => `${m.code}: ${m.problem}`)).toEqual([]);
    let compared = 0;
    for (const [path, t] of Object.entries(tokensOf(json("base.tokens.json")))) {
      if (t["$type"] !== "color" || typeof t["$value"] !== "object") continue; // an alias has no value of its own
      expect(t["$value"].hex, path).toBe(seen.get(path));
      expect(t["$value"].components.map((c: number) => Math.round(c * 255)), path).toEqual([1, 3, 5].map((i) => parseInt(t["$value"].hex.slice(i, i + 2), 16)));
      compared++;
    }
    expect(compared).toBeGreaterThan(40);
  });

  it("near-black and near-white colours keep their components: #010101, #000100, #fefefe", async () => {
    const { json } = await run({ format: 2, colors: { a: "#010101", b: "#000100", c: "#fefefe" } });
    const all = tokensOf(json("base.tokens.json"));
    expect(all["colors.a"]!["$value"]).toEqual({ colorSpace: "srgb", components: [0.0039, 0.0039, 0.0039], hex: "#010101" }); // an opaque colour leaves its alpha out (DTCG's default 1, step 251)
    expect(all["colors.b"]!["$value"].components).toEqual([0, 0.0039, 0]);
    expect(all["colors.c"]!["$value"].components).toEqual([0.9961, 0.9961, 0.9961]);
    for (const t of Object.values(all)) expect(t["$value"].components.map((c: number) => Math.round(c * 255))).toEqual([1, 3, 5].map((i) => parseInt(t["$value"].hex.slice(i, i + 2), 16)));
  });
});

describe("modes are modifiers", () => {
  it("theme.resolver.json: the modes in registry order, each with its default, its contexts, its binding; the root says version 2 and the prefix", async () => {
    const { json, names } = await run(small(), {}, PROFILE_ON);
    const doc = json("theme.resolver.json");
    expect(doc["version"]).toBe("2025.10");
    expect(Object.keys(doc["sets"])).toEqual(["base"]);
    expect(doc["sets"]["base"]["sources"]).toEqual([{ $ref: "base.tokens.json" }]);
    expect(Object.keys(doc["modifiers"])).toEqual(["theme", "tone"]);
    expect(doc["modifiers"]["theme"]).toEqual({
      default: "light",
      contexts: { light: [], dark: [{ $ref: "theme.dark.tokens.json" }] },
      $extensions: { "com.refractkit.profile": { mode: "theme", contexts: ["light", "dark"], binding: "prefers-color-scheme" } },
    });
    expect(doc["modifiers"]["tone"]).toEqual({ default: "accent", contexts: { accent: [], danger: [{ $ref: "tone.danger.tokens.json" }] }, $extensions: { "com.refractkit.profile": { mode: "tone", contexts: ["accent", "danger"] } } });
    expect(doc["resolutionOrder"]).toEqual([{ $ref: "#/sets/base" }, { $ref: "#/modifiers/theme" }, { $ref: "#/modifiers/tone" }]);
    expect(doc["$extensions"]).toBeUndefined();
    expect(doc["sets"]["base"]["$extensions"]).toEqual({ "com.refractkit.profile": { version: 2, prefix: "df", registry: { modes: small()["modes"] }, settings: { format: 2 }, order: { "": ["format", "modes", "colors"], colors: Object.keys(small()["colors"]) }, tokens: { default: expect.any(Object), "theme=dark": { colors: { $: ["ink", "link"] } }, "tone=danger": { colors: { $: ["signal"] } } } } }); // the registry as the raw theme writes it (the profile tests are in profile.test.ts)
    expect(names.sort()).toEqual(["base.tokens.json", "theme.dark.tokens.json", "theme.resolver.json", "tone.danger.tokens.json"]);
  });

  it("theme.dark.tokens.json holds only the tokens dark changes, in that single mode; base.tokens.json holds the defaults", async () => {
    const { json } = await run(small());
    const dark = tokensOf(json("theme.dark.tokens.json"));
    expect(Object.keys(dark).sort()).toEqual(["colors.ink", "colors.link"]);
    expect(dark["colors.ink"]!["$value"].hex).toBe("#eeeeee");
    const base = tokensOf(json("base.tokens.json"));
    expect(base["colors.ink"]!["$value"].hex).toBe("#111111");
    expect(Object.keys(base).length).toBeGreaterThan(Object.keys(dark).length);
  });

  it("an alias prints as an alias in every file it appears in", async () => {
    const { json } = await run(small());
    expect(tokensOf(json("base.tokens.json"))["colors.link"]!["$value"]).toBe("{colors.brand.600}");
    expect(tokensOf(json("theme.dark.tokens.json"))["colors.link"]!["$value"]).toBe("{colors.brand.300}");
    expect(tokensOf(json("base.tokens.json"))["colors.same"]!["$value"]).toBe("{colors.brand.600}");
    expect(tokensOf(json("tone.danger.tokens.json"))["colors.signal"]!["$value"]).toBe("{colors.brand.600}");
    expect(Object.keys(tokensOf(json("tone.danger.tokens.json")))).toEqual(["colors.signal"]); // `same` and `link` do not change with the tone
  });

  it("an on/off mode has the contexts false and true, off by default", async () => {
    const { json, names } = await run({ format: 2, modes: { contrast: [true] }, colors: { ink: { base: "#111111", modes: { contrast: { true: "#000000" } } } } });
    expect(json("theme.resolver.json")["modifiers"]["contrast"]).toMatchObject({ default: "false", contexts: { false: [], true: [{ $ref: "contrast.true.tokens.json" }] } });
    expect(names).toContain("contrast.true.tokens.json");
  });

  it("names, descriptions and source ids travel on a token under the one profile key; a Figma id also under its own", async () => {
    const t = small({ colors: { flat: { base: "#336699", $description: "Flat blue", $extensions: { "com.refractkit.profile": { name: "Flat / Blue", ids: { figma: "VariableID:12:34" } } } } } });
    const { json } = await run(t, {}, PROFILE_ON);
    const flat = tokensOf(json("base.tokens.json"))["colors.flat"]!;
    expect(flat["$description"]).toBe("Flat blue");
    expect(flat["$extensions"]["com.refractkit.profile"]).toEqual({ name: "Flat / Blue", ids: { figma: "VariableID:12:34" } }); // a plain token: no source (its path), no written (Q1374)
    expect(flat["$extensions"]["com.refractkit.figma"]).toEqual({ id: "VariableID:12:34" });
  });
});

describe("tokens the build can't compute", () => {
  const external = (): R => ({
    format: 2,
    modes: { theme: ["light", "dark"] },
    external: { prefix: "host" },
    colors: {
      ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
      brand: { external: "colors.brand" },
      alias: { ref: "colors.brand" },
      wash: { ref: "colors.brand", modifiers: [{ alpha: 0.12 }] },
      surface: { var: "--mat-sys-surface", fallback: "#ffffff" },
      cell: { base: "#222222", modes: { theme: { dark: { var: "--dark-bg" } } } },
      onCell: { ref: "colors.cell" },
      plain: "#abcdef",
    },
  });

  it("an { external } token, the alias and the derivation that read it, a { var } token and a token with a { var } in one mode are in no token file, each with one dtcg.left-out note", async () => {
    const { r, json, left, names } = await run(external());
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    for (const f of names.filter((n) => n !== "theme.resolver.json")) expect(Object.keys(tokensOf(json(f))).filter((p) => ["colors.brand", "colors.alias", "colors.wash", "colors.surface", "colors.cell", "colors.onCell"].includes(p)), f).toEqual([]);
    expect(left.map((m) => [m.path, m.level, /\((.*)\)$/.exec(m.problem)![1]])).toEqual([
      ["colors.brand", "note", "external"],
      ["colors.alias", "note", "reads colors.brand"],
      ["colors.wash", "note", "reads colors.brand"],
      ["colors.surface", "note", "var"],
      ["colors.cell", "note", "var"],
      ["colors.onCell", "note", "reads colors.cell"],
    ]);
    expect(r.messages.find((m) => m.code === "dtcg.left-out-count")?.problem).toMatch(/^dtcg: 6 of 8 tokens left out/);
  });

  it("nothing else is dropped: the other tokens print, and the mode file holds the one that still changes", async () => {
    const { json } = await run(external());
    expect(Object.keys(tokensOf(json("base.tokens.json"))).sort()).toEqual(["colors.ink", "colors.plain"]);
    expect(Object.keys(tokensOf(json("theme.dark.tokens.json")))).toEqual(["colors.ink"]);
  });

  it("the kinds DTCG 2025.10 types print with their types: font family, weight, opacity", async () => {
    const { json, left } = await run(small({ typography: { fontFamily: "Inter, sans-serif", fontWeight: 400 }, layout: { spacing: { base: 4, scale: { md: 4 } } }, effects: { opacity: 0.5, shadow: { base: { offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: { ref: "colors.ink" } } } } }));
    expect(left).toEqual([]);
    const all = tokensOf(json("base.tokens.json"));
    expect(all["typography.fontFamily"]).toMatchObject({ $type: "fontFamily", $value: ["Inter", "sans-serif"] });
    expect(all["typography.fontWeight"]).toMatchObject({ $type: "fontWeight", $value: 400 });
    expect(all["effects.opacity"]).toMatchObject({ $type: "number", $value: 0.5 });
  });

  it("a value DTCG 2025.10 has no type for is left out under its own reason, and an alias to it with it; the kinds S12 maps print", async () => {
    const t = await run({
      format: 2,
      colors: { a: "#336699", b: "#99aa00" },
      animation: {
        duration: 200,
        easing: { base: "cubic-bezier(0.2, 0, 0, 1)", steps: "steps(4)" },
        transitions: { fade: { property: "opacity", duration: { ref: "animation.duration" }, timingFunction: { ref: "animation.easing" } }, same: { ref: "animation.transitions.fade" }, list: [{ property: "opacity", duration: 100 }, { property: "color", duration: 200 }], copy: { ref: "animation.transitions.list" } },
      },
      effects: { gradient: { brand: { angle: 135, stops: [{ color: { ref: "colors.a" }, position: 0 }, { color: { ref: "colors.b" }, position: 1 }] }, copy: { ref: "effects.gradient.brand" }, none: "none" } },
    });
    expect(t.r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`)).toEqual([]);
    expect(t.left.map((m) => [m.path, /\((.*)\)$/.exec(m.problem)![1]])).toEqual([
      ["animation.easing.steps", "no $type"],
      ["animation.transitions.list", "no $type"],
      ["animation.transitions.copy", "reads animation.transitions.list"],
      ["effects.gradient.none", "no $type"],
    ]);
    const all = tokensOf(t.json("base.tokens.json"));
    expect(Object.keys(all).sort()).toEqual(["animation.duration", "animation.easing", "animation.transitions.fade", "animation.transitions.same", "colors.a", "colors.b", "effects.gradient.brand", "effects.gradient.copy"]);
    expect(all["animation.transitions.fade"]).toMatchObject({ $type: "transition", $value: { duration: "{animation.duration}", delay: { value: 0, unit: "ms" }, timingFunction: "{animation.easing}" } });
    expect(all["animation.transitions.same"]).toMatchObject({ $type: "transition", $value: "{animation.transitions.fade}" });
    expect(all["effects.gradient.brand"]).toMatchObject({ $type: "gradient", $value: [{ color: "{colors.a}", position: 0 }, { color: "{colors.b}", position: 1 }] });
    expect(all["effects.gradient.copy"]).toMatchObject({ $type: "gradient", $value: "{effects.gradient.brand}" });
  });
});

describe("a cell DTCG can't hold leaves the token out whole", () => {
  it("a percentage in one mode: the token is out of every file, with the reason invalid dimension and its own fix", async () => {
    const { r, json, left, names } = await run({ format: 2, modes: { size: ["sm", "lg"] }, layout: { sizes: { box: { base: 16, modes: { size: { lg: "50%" } } }, wide: 32 } } });
    expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`)).toEqual([]);
    expect(left.map((m) => [m.path, m.problem.replace(/^.*\((.*)\)$/, "$1")])).toEqual([["layout.sizes.box", "invalid dimension"]]);
    expect(left[0]!.fix).toMatch(/not valid for the DTCG type dimension/);
    expect(Object.keys(tokensOf(json("base.tokens.json")))).toEqual(["layout.sizes.wide"]);
    expect(names.some((n) => n.startsWith("size."))).toBe(false);
  });

  it("a currentColor token is left out with its note and no adapter.unknowable warning (step 314)", async () => {
    const { r, left } = await run(small({ colors: { edge: "currentColor" } }));
    expect(r.messages.filter((m) => m.code === "adapter.unknowable")).toEqual([]);
    expect(left.map((m) => m.path)).toEqual(["colors.edge"]);
  });

  it("a shadow with a keyword colour, and a weight outside DTCG's list, are out", async () => {
    const { left } = await run({ format: 2, typography: { fontWeight: { base: 400, bold: "bolder" } }, effects: { shadow: { base: { offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: "currentColor" } } } });
    expect(left.map((m) => [m.path, m.problem.replace(/^.*\((.*)\)$/, "$1")]).sort()).toEqual([["effects.shadow", "invalid shadow"], ["typography.fontWeight.bold", "invalid fontWeight"]].sort());
  });
});

describe("combinations and instances", () => {
  it("a token two modes change prints as before, and one dtcg.combination note names the pair the resolver reads wrongly", async () => {
    const t = small({ colors: { pair: { base: "#111111", modes: { theme: { dark: { base: "#222222", modes: { tone: { danger: "#333333" } } } }, tone: { danger: "#444444" } } }, ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } } });
    const { r, json } = await run(t);
    const notes = r.messages.filter((m) => m.code === "dtcg.combination");
    expect(notes.map((m) => m.path)).toEqual(["colors.pair"]);
    expect(notes[0]!.problem).toContain("theme=dark,tone=danger");
    expect(tokensOf(json("theme.dark.tokens.json"))["colors.pair"]!["$value"].hex).toBe("#222222");
    expect(tokensOf(json("tone.danger.tokens.json"))["colors.pair"]!["$value"].hex).toBe("#444444");
  });

  it("two dtcg instances print into their own folders: the first under dtcg/, the second under its own name", async () => {
    const r = await build(small(), { prefix: "df", adapters: ["dtcg", { use: "dtcg", name: "dtcg-b" }] } as never, { adapters: { dtcg } });
    expect(Object.keys(r.outputs["dtcg"] ?? {}).every((f) => f.startsWith("dtcg/"))).toBe(true);
    expect(Object.keys(r.outputs["dtcg-b"] ?? {})).toContain("base.tokens.json");
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  });
});

describe("a build through the CLI", () => {
  const PKG = join(__dirname, "..");
  const CORE = join(PKG, "node_modules", "@refractkit", "core");
  const made: string[] = [];
  afterAll(() => {
    for (const d of made) rmSync(d, { recursive: true, force: true });
  });
  const project = (): string => {
    const dir = mkdtempSync(join(tmpdir(), "refract-dtcg-"));
    made.push(dir);
    mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
    symlinkSync(CORE, join(dir, "node_modules", "@refractkit", "core"), "dir");
    symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "dtcg"), "dir");
    writeFileSync(join(dir, "package.json"), '{"name":"@acme/app"}');
    writeFileSync(join(dir, "theme.json"), JSON.stringify(small()));
    writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ adapters: [{ use: "dtcg" }] }));
    return dir;
  };
  const read = (dir: string): Record<string, string> => Object.fromEntries(readdirSync(join(dir, "refract", "dtcg")).sort().map((f) => [f, readFileSync(join(dir, "refract", "dtcg", f), "utf8")]));

  it("{ use: 'dtcg' } writes the resolver and the token files under <out>/dtcg/, lists ./dtcg/* in the manifest, exits 0, and two builds are byte-equal", () => {
    const bin = join(CORE, "dist", "cli", "bin.cjs");
    const a = project();
    const b = project();
    for (const dir of [a, b]) {
      const r = spawnSync(process.execPath, [bin, "build"], { cwd: dir, encoding: "utf8" });
      expect(r.status, r.stdout + r.stderr).toBe(0);
    }
    const files = read(a);
    expect(Object.keys(files)).toEqual(["base.tokens.json", "theme.dark.tokens.json", "theme.resolver.json", "tone.danger.tokens.json"]);
    expect(read(b)).toEqual(files);
    expect(JSON.parse(files["theme.resolver.json"]!).version).toBe("2025.10");
    const manifest = JSON.parse(readFileSync(join(a, "refract", "manifest.json"), "utf8")) as { outputs: Record<string, { adapter: string; subpaths: string[] }> };
    expect(manifest.outputs["dtcg"]).toMatchObject({ adapter: "dtcg", subpaths: ["./dtcg/*"] });
  });

  it("a build over a 0.2.9 output folder removes the files under the old names (the ledger lists them)", () => {
    const bin = join(CORE, "dist", "cli", "bin.cjs");
    const dir = project();
    const build = (): void => {
      const r = spawnSync(process.execPath, [bin, "build"], { cwd: dir, encoding: "utf8" });
      expect(r.status, r.stdout + r.stderr).toBe(0);
    };
    build();
    // what 0.2.9 left: its names, on disk and in the ledger
    const out = join(dir, "refract");
    const old: Record<string, string> = { "theme.resolver.json": "resolver.json", "base.tokens.json": "tokens.json", "theme.dark.tokens.json": "theme.dark.json", "tone.danger.tokens.json": "tone.danger.json" };
    let ledger = readFileSync(join(out, ".refract-files"), "utf8");
    for (const [now, before] of Object.entries(old)) {
      expect(ledger).toContain(`dtcg/${now}\n`);
      renameSync(join(out, "dtcg", now), join(out, "dtcg", before));
      ledger = ledger.replace(`dtcg/${now}\n`, `dtcg/${before}\n`);
    }
    writeFileSync(join(out, ".refract-files"), ledger);
    build();
    expect(readdirSync(join(out, "dtcg")).sort()).toEqual(Object.keys(old).sort());
  });
});
