// M1.T7.S3: a file with the profile imports to the raw theme it was exported from (ADR 0009 decision 3): export every
// fixture with `@refractkit/dtcg`, import it back with `fromDTCG`, and the raw themes and the models are equal.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;

/** Exports `theme` to DTCG and returns the files by name (`theme.resolver.json`, `base.tokens.json`, …). */
const exported = async (theme: R, extra: R = {}): Promise<Record<string, string>> => {
  const r = await build(theme, { prefix: "df", adapters: [{ use: "dtcg", profile: true }], ...extra } as never, { adapters: { dtcg } });
  const errors = r.messages.filter((m) => m.level === "error");
  expect(errors.map((m) => `${m.code} ${m.path}: ${m.problem}`)).toEqual([]);
  const files = (r.outputs["dtcg"] ?? {}) as Record<string, string>;
  return Object.fromEntries(Object.entries(files).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
};
/** The model of a raw theme, as JSON (functions and symbols dropped), for an equality check. */
const modelOf = async (theme: R): Promise<unknown> => {
  const r = await build(theme, { prefix: "df", adapters: [] } as never);
  return JSON.parse(JSON.stringify(r.model ?? null));
};
/** The raw theme as plain JSON: a TS theme's `ref()` helpers and the like become the data they hold. */
const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

const FIXTURES: [string, () => Promise<R>][] = [
  ["the worked example", () => load("theme", "theme.ts")],
  ["the extras", () => load("extras", "theme", "extras.ts")],
  ["the structures", () => load("structures", "theme", "structures.ts")],
  ["the harmony", () => load("harmony", "theme", "harmony.ts")],
];

describe("export, then import: the same raw theme and model", () => {
  for (const [name, theme] of FIXTURES)
    it(name, async () => {
      const t = await theme();
      const files = await exported(t);
      const { raw, messages } = await fromDTCG({ files });
      expect(messages.filter((m) => m.level === "error")).toEqual([]);
      expect(raw).toEqual(plain(t));
      expect(JSON.stringify(raw)).toBe(JSON.stringify(plain(t))); // key order too: it means something (ADR 0002 decision 9)
      expect(await modelOf(raw)).toEqual(await modelOf(plain(t) as R));
    });
});

describe("sizes that grow with the width", () => {
  const theme = { format: 2, breakpoints: { sm: 320, xl: 1120 }, modes: { density: ["normal", "compact"] }, layout: { spacing: { base: 4, scale: { sm: 2, xl: 12 }, fluid: { base: 5 }, modes: { density: { compact: { fluid: null } } }, gap: { ref: "layout.spacing.sm", fluid: { to: 900, value: { ref: "layout.spacing.xl" } } } } } };
  it("come back as written with the profile: the scale's large end, a mode that removes it, a token between two steps", async () => {
    const { raw, messages } = await fromDTCG({ files: await exported(theme) });
    expect(messages.filter((m) => m.level === "error")).toEqual([]);
    expect(JSON.stringify(raw)).toBe(JSON.stringify(theme));
    expect(await modelOf(raw)).toEqual(await modelOf(theme));
  });
  it("are their small end in a plain file, said once per scale and once per token", async () => {
    const r = await build(theme, { prefix: "df", adapters: [{ use: "dtcg" }] } as never, { adapters: { dtcg } });
    const files = Object.entries(r.outputs["dtcg"] as Record<string, string>);
    const tokens = JSON.parse(files.find(([k]) => k.endsWith("/base.tokens.json"))![1]) as R;
    expect(tokens["layout"]["spacing"]["xl"]["$value"]).toEqual({ value: 48, unit: "px" });
    expect(tokens["layout"]["spacing"]["gap"]["$value"]).toEqual({ value: 8, unit: "px" });
    expect(r.messages.filter((m) => m.code === "dtcg.field-dropped").map((m) => m.problem)).toEqual([
      "2 sizes (layout.spacing.sm, layout.spacing.xl) grow with the width, which a DTCG 2025.10 dimension cannot say: the plain file holds the small end",
      "layout.spacing.gap grows with the width, which a DTCG 2025.10 dimension cannot say: the plain file holds the small end",
    ]);
  });
});

describe("relatives come back as themselves", () => {
  it("a child theme naming its parent imports to the child: `extends` and only what it set", async () => {
    const parent = plain(await load("theme", "theme.ts")) as R;
    const child = { extends: "@acme/system/raw", colors: { accent: { palette: "blue" } } };
    // the build resolves the named parent through its loader
    const r = await build(child, { prefix: "df", adapters: [{ use: "dtcg", profile: true }] } as never, { adapters: { dtcg }, load: async (t: { name: string }) => (t.name === "@acme/system/raw" ? parent : undefined) } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const out = Object.fromEntries(Object.entries(r.outputs["dtcg"] as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
    const { raw, messages } = await fromDTCG({ files: out });
    expect(messages).toEqual([]);
    expect(JSON.stringify(raw)).toBe(JSON.stringify(child));
  });

  it("a child that extended an object imports to its own layer with a warning: no `extends` to write", async () => {
    const blue = await load("theme", "brand-blue.ts");
    const { raw, messages } = await fromDTCG({ files: await exported(blue) });
    expect(messages.map((m) => m.code)).toEqual(["import.extends-imported"]);
    const { extends: _parent, ...own } = blue;
    expect(JSON.stringify(raw)).toBe(JSON.stringify(plain(own)));
    // with its parent given back, the model is the original's
    expect(await modelOf({ ...raw, extends: await load("theme", "theme.ts") })).toEqual(await modelOf(blue));
  });

  it("the `themes` children of the export come back beside the raw theme, each as a config entry's parts", async () => {
    const t = await load("theme", "theme.ts");
    const files = await exported(t, { themes: [{ name: "main", theme: t }, { name: "blue", theme: { extends: t, colors: { accent: { palette: "blue" } } }, route: "island" }] });
    const { themes, messages } = await fromDTCG({ files });
    // the island extended the parent object: its theme is its own layer, with the warning that no `extends` can be written
    expect(themes).toEqual({ blue: { route: "island", theme: { colors: { accent: { palette: "blue" } } } } });
    expect(messages.map((m) => `${m.code} ${m.path}`)).toEqual(["import.extends-imported themes.blue.extends"]);
  });
});

/** Export `theme`, import it back: the raw theme with its key order, and the model, are the original's. */
const same = async (theme: R): Promise<void> => {
  const t = plain(theme) as R;
  const { raw, messages } = await fromDTCG({ files: await exported(t) });
  expect(messages).toEqual([]);
  const { format: _f, ...back } = raw;
  expect(JSON.stringify(back)).toBe(JSON.stringify(t));
  expect(await modelOf(raw)).toEqual(await modelOf(t));
};

describe("the forms the fixtures don't show", () => {
  it("an entry's keys in any order, and a modes table in any order (the model keeps override order)", async () => {
    await same({ modes: { theme: { values: ["light", "dark", "dim"], scheme: { light: "light", dark: "dark", dim: "dark" } } }, colors: { s: { base: "#ffffff", modes: { theme: { dim: "#1c2230", dark: "#0e1117" } } } } });
    await same({ colors: { ink: { $description: "ink", base: "#111111" }, paper: { modes: { theme: { dark: "#000000" } }, base: "#ffffff" } } });
    await same({ colors: { ink: { base: "#111111", $extensions: { "x.tool": { a: 1 } }, $description: "ink" } } });
  });

  it("a group whose tokens are all left out keeps its head: a domain's and a group's `$description`, a slot's `unit`", async () => {
    await same({ layout: { $description: "space", spacing: { unit: "rem", $description: "steps", b: "50%" } } });
  });

  it("a `$root` group, a rem slot, a px length written as a string, a leaf written `{ base }`", async () => {
    await same({ layout: { gutters: { unit: "rem", sm: 12, md: "16px" } }, borders: { radius: { base: 4, sm: { base: 2 }, pill: "9999px" } } });
  });
});

describe("what it cannot read is a message", () => {
  it("no resolver, a missing file, no profile", async () => {
    expect((await fromDTCG({ files: {} })).messages.map((m) => m.code)).toEqual(["import.no-resolver"]);
    const resolver = { version: "2025.10", sets: { base: { sources: [{ $ref: "base.tokens.json" }] } }, resolutionOrder: [{ $ref: "#/sets/base" }], $extensions: { "com.refractkit.profile": { version: 2 } } };
    expect((await fromDTCG({ files: { "theme.resolver.json": resolver } })).messages.map((m) => m.code)).toEqual(["import.missing-file"]);
  });

  it("the file is not what Refract wrote: bad JSON, not an object, no base set, another profile version", async () => {
    const profile = { "com.refractkit.profile": { version: 2 } };
    const resolver = { version: "2025.10", sets: { base: { sources: [{ $ref: "base.tokens.json" }] } }, resolutionOrder: [{ $ref: "#/sets/base" }], $extensions: profile };
    const codes = async (files: Record<string, unknown>): Promise<string[]> => (await fromDTCG({ files })).messages.map((m) => `${m.code} ${m.path}`);
    expect(await codes({ "theme.resolver.json": "{ nope" })).toEqual(["import.bad-json files.theme.resolver.json"]);
    expect(await codes({ "theme.resolver.json": resolver, "base.tokens.json": [] })).toEqual(["import.bad-file files.base.tokens.json"]);
    expect(await codes({ "theme.resolver.json": { ...resolver, sets: {} } })).toEqual(["import.no-base sets.base"]);
    expect(await codes({ "theme.resolver.json": { ...resolver, $extensions: { "com.refractkit.profile": { version: 1 } } } })).toEqual(["import.profile-version "]);
    // 0.1's profile key (version 1) is a 0.1 file: it says `refract migrate`, in the resolver or in a token file
    const v1 = { "com.theme-registry.refract.profile": { version: 1 } };
    expect(await codes({ "theme.resolver.json": { ...resolver, $extensions: v1 } })).toEqual(["import.profile-version files.theme.resolver.json"]);
    expect(await codes({ "theme.resolver.json": { ...resolver, $extensions: { "com.refractkit.profile": { version: 2 } } }, "base.tokens.json": { $extensions: v1 } })).toContain("import.profile-version files.base.tokens.json");
    expect((await fromDTCG({ files: { "base.tokens.json": { $extensions: v1 } } })).messages[0]!.fix).toContain("`refract migrate <file>`");
    expect((await fromDTCG({ files: { "theme.resolver.json": { ...resolver, $extensions: { "com.refractkit.profile": { version: 1 } } } } })).messages[0]!.fix).toContain("`refract migrate <file>`");
    // a missing file is named once, however many times the resolver names it
    expect(await codes({ "theme.resolver.json": { ...resolver, sets: { base: { sources: [{ $ref: "base.tokens.json" }, { $ref: "base.tokens.json" }] } } } })).toEqual(["import.missing-file files.base.tokens.json"]);
  });

  it("a key or a path that reaches an object's prototype is refused, and nothing is polluted", async () => {
    const resolver = { version: "2025.10", sets: { base: { sources: [{ $ref: "base.tokens.json" }] } }, $extensions: { "com.refractkit.profile": { version: 2 } } };
    const viaSource = { colors: { a: { $type: "color", $value: { colorSpace: "srgb", components: [0, 0, 0], hex: "#000000" }, $extensions: { "com.refractkit.profile": { source: "__proto__.polluted", raw: "#111111" } } } } };
    expect((await fromDTCG({ files: { "theme.resolver.json": resolver, "base.tokens.json": viaSource } })).messages.map((m) => `${m.code} ${m.path}`)).toEqual(["import.bad-path __proto__.polluted"]);
    expect((await fromDTCG({ files: { "theme.resolver.json": resolver, "base.tokens.json": '{ "__proto__": { "polluted": 1 } }' } })).messages.map((m) => m.code)).toEqual(["import.bad-path"]);
    expect(({} as R)["polluted"]).toBeUndefined();
  });

  it("what another tool added or broke: a token with no profile is placed at its path (no message, step 251), a mode cell it can't read is a message; an `order` that is a list is read", async () => {
    const files = await exported({ modes: { theme: ["light", "dark"] }, colors: { ink: ["#111111", "#eeeeee"], paper: "#ffffff" } });
    const tokens = JSON.parse(files["base.tokens.json"]!) as R;
    tokens["colors"]["added"] = { $type: "color", $value: tokens["colors"]["paper"]["$value"] };
    const dark = JSON.parse(files["theme.dark.tokens.json"]!) as R;
    dark["colors"]["ink"]["$value"] = "not a colour";
    const resolver = JSON.parse(files["theme.resolver.json"]!) as R;
    resolver["sets"]["base"]["$extensions"]["com.refractkit.profile"]["order"] = ["colors", "modes"];
    const { raw, messages } = await fromDTCG({ files: { ...files, "theme.resolver.json": resolver, "base.tokens.json": tokens, "theme.dark.tokens.json": dark } });
    expect(messages.map((m) => `${m.code} ${m.level} ${m.path}`)).toEqual(["import.edits note ", "import.edit-unapplied warning colors.ink.modes.theme.dark", "import.value-unread warning colors.ink"]); // `ink` carries `raw`, so the broken cell is also an unreadable edit (211a)
    expect(Object.keys(raw)).toEqual(["colors", "modes", "format"]);
    expect((raw["colors"] as R)["added"]).toBe("#ffffff"); // a token with no profile has no source: it is placed at its own path, as the tokens-only import would
  });

  it("the generated `brand` modifier is not a mode: the brands come back from the root", async () => {
    await same({ colors: { white: "#ffffff" }, brands: { ocean: { colors: { white: "#fafafa" } } } });
  });

  it("the imported raw theme builds with the same messages as the original, like a hand-written one (R-IN-7)", async () => {
    const t = await load("extras", "theme", "extras.ts");
    const { raw } = await fromDTCG({ files: await exported(t) });
    const r = await build(raw, { prefix: "df", adapters: [] } as never);
    expect(r.messages.filter((m) => m.level !== "note")).toEqual((await build(plain(t) as R, { prefix: "df", adapters: [] } as never)).messages.filter((m) => m.level !== "note"));
  });
});
