// Step 206a (M1.T7.S2 part a): the profile v2 writer. On a token or a group the raw entry, its origin and the value written in each cell; at `sets.base` of theme.resolver.json the registry, the tokens left out and the owners, verbatim from the raw theme.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { dtcg, fromDTCGValue } from "../src/index.ts";
import { cellKey, isPlain, leftOutOf, rootOf, same } from "../src/profile.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PROFILE = "com.refractkit.profile";
const run = async (theme: R) => {
  const r = await build(theme, { prefix: "df", adapters: [{ use: "dtcg", profile: true }] } as never, { adapters: { dtcg } });
  if (r.messages.some((m) => m.level === "error")) process.stdout.write(r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem}\n`).join(""));
  const files = (r.outputs["dtcg"] ?? {}) as Record<string, string>;
  const json = (name: string): R => JSON.parse(files[`dtcg/${name}`] ?? "null") as R;
  return { r, files, json, errors: r.messages.filter((m) => m.level === "error"), root: (json("theme.resolver.json")?.["sets"]?.["base"]?.["$extensions"] as R | undefined)?.[PROFILE] as R };
};
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
/** Every token of a token file as `path -> token`, a `$root` token at its group's path. */
// a token with no `$type` has its group's (DTCG 2025.10 group type inheritance, which the adapter uses since step 251)
const tokensOf = (doc: R, prefix = "", inherited: unknown = doc["$type"]): Record<string, R> =>
  Object.fromEntries(Object.entries(doc).flatMap(([k, v]) => (k.startsWith("$") && k !== "$root" ? [] : "$value" in v ? [[`${prefix}${k === "$root" ? "" : k}`.replace(/\.$/, ""), v["$type"] === undefined && inherited !== undefined ? { $type: inherited, ...v } : v]] : Object.entries(tokensOf(v, `${prefix}${k}.`, v["$type"] ?? inherited)))));
/** The group objects of a token file as `path -> group`, those that carry a profile. */
const groupsOf = (doc: R, prefix = ""): Record<string, R> =>
  Object.fromEntries(Object.entries(doc).flatMap(([k, v]) => (k.startsWith("$") || "$value" in v ? [] : [...(v["$extensions"] === undefined ? [] : [[`${prefix}${k}`, v]]), ...Object.entries(groupsOf(v, `${prefix}${k}.`))])));
const profileOf = (token: R): R => (token["$extensions"] ?? {})[PROFILE] ?? {};

const theme = (extra: R = {}): R => ({
  format: 2,
  modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } }, tone: ["accent", "danger"] },
  colors: {
    brand: { ladder: "#6d28d9" },
    flat: "#336699",
    ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
    soft: {
      base: { ref: "colors.brand.600", modifiers: [{ alpha: 0.3 }] },
      modes: {
        tone: { danger: { ref: "colors.brand.900", modifiers: [{ alpha: 0.4 }] } },
        theme: { dark: { base: { ref: "colors.brand.300", modifiers: [{ alpha: 0.5 }] }, modes: { tone: { danger: { ref: "colors.brand.950", modifiers: [{ alpha: 0.6 }] } } } } },
      },
    },
    same: { ref: "colors.flat" },
    fill: {
      base: { ref: "colors.flat" },
      modes: {
        tone: { danger: { ref: "colors.ink" } },
        theme: { dark: { base: { ref: "colors.brand.300" }, modes: { tone: { danger: { ref: "colors.brand.900" } } } } },
      },
    },
  },
  layout: { gutters: { base: 16, at: { md: 24 } }, spacing: { base: 4, scale: { sm: 2, md: 4 } } },
  ...extra,
});

describe("on a token and a group", () => {
  it("a ladder is raw on its group, each step has origin ladder and written per cell; a derived token has raw {ref, modifiers}, origin derived and written; a plain literal has no raw", async () => {
    const { json, files, errors } = await run(theme());
    expect(errors).toEqual([]);
    const doc = json("base.tokens.json");
    const all = tokensOf(doc);
    // the generator sits on the group that owns its steps, and the group's own profile comes first in it
    expect(files["dtcg/base.tokens.json"]).toMatch(/"brand": \{\n\s+"\$extensions"/); // (a parsed object puts "50" first)
    expect(groupsOf(doc)["colors.brand"]!["$extensions"][PROFILE]).toEqual({ raw: { ladder: "#6d28d9" } });
    for (const step of [50, 100, 300, 600, 950]) {
      const p = profileOf(all[`colors.brand.${step}`]!);
      expect(p["origin"], String(step)).toBe("ladder");
      expect(p["raw"], String(step)).toBeUndefined();
      expect(p["written"], String(step)).toEqual({ default: all[`colors.brand.${step}`]!["$value"] });
    }
    expect(profileOf(all["colors.brand"]!)).toEqual({ written: { default: all["colors.brand"]!["$value"] } }); // the seed is a literal under the group that carries the generator: import does not read its $value, so it has `written` (211a, Q1374); its source is its path
    // a derived colour: its authoring form, and the value in every cell its modes make (registry order)
    const soft = profileOf(all["colors.soft"]!);
    expect(soft["origin"]).toBe("derived");
    expect(soft["raw"]).toEqual(theme()["colors"]["soft"]);
    expect(Object.keys(soft["written"])).toEqual(["default", "theme=dark", "tone=danger"]); // the cells a file prints; the pair is in none (Q1124)
    expect(soft["written"]["default"]).toEqual(all["colors.soft"]!["$value"]);
    expect(soft["written"]["theme=dark"]["alpha"]).toBe(0.5);
    expect(soft["written"]["tone=danger"]["alpha"]).toBe(0.4);
    expect(soft["written"]["theme=dark,tone=danger"]).toBeUndefined(); // no file shows it, so no tool can edit it
    // plain literals, a single-mode table of literals and an alias: nothing to restore from a literal; an alias is not a literal
    for (const p of ["colors.flat", "colors.ink"]) expect(all[p]!["$extensions"], p).toBeUndefined(); // a plain token has no profile: its source is its path and import reads its $value (Q1374)
    expect(profileOf(all["colors.same"]!)).toEqual({ raw: { ref: "colors.flat" }, written: { default: "{colors.flat}" } });
    // a scale: its group has the scale with its base, each step origin scale
    expect(groupsOf(doc)["layout.spacing"]!["$extensions"][PROFILE]).toEqual({ raw: { base: 4, scale: { sm: 2, md: 4 } } });
    expect(profileOf(all["layout.spacing.md"]!)).toMatchObject({ source: "layout.spacing.scale", origin: "scale", written: { default: all["layout.spacing.md"]!["$value"] } });
  });

  it("a combination value carries its modes table in raw; a token with when/at carries its entries; the $values stay what a resolver reader sees", async () => {
    const { json } = await run(theme());
    const all = tokensOf(json("base.tokens.json"));
    expect(profileOf(all["colors.fill"]!)["raw"]).toEqual({
      base: { ref: "colors.flat" },
      modes: { tone: { danger: { ref: "colors.ink" } }, theme: { dark: { base: { ref: "colors.brand.300" }, modes: { tone: { danger: { ref: "colors.brand.900" } } } } } },
    }); // the pair (dark with danger) is in the table, whole
    expect(all["colors.fill"]!["$value"]).toBe("{colors.flat}");
    expect(json("tone.danger.tokens.json")["colors"]["fill"]["$value"]).toBe("{colors.ink}");
    expect(profileOf(all["layout.gutters"]!)["raw"]).toEqual({ base: 16, at: { md: 24 } });
    expect(all["layout.gutters"]!["$value"]).toEqual({ value: 16, unit: "px" });
    // a token carrying `raw` has `written` (211a, Q1145): its cells are aliases here, which a tool may change; it has no origin
    expect(profileOf(all["colors.fill"]!)["written"]).toEqual({ default: "{colors.flat}", "theme=dark": "{colors.brand.300}", "tone=danger": "{colors.ink}" });
    expect(profileOf(all["colors.fill"]!)["origin"]).toBeUndefined();
  });

  it("the profile stays in $extensions: a token file with its $extensions removed is the one a reader without the profile sees (every value, type and name unchanged)", async () => {
    const { json } = await run(theme());
    const strip = (v: unknown): unknown => (Array.isArray(v) ? v.map(strip) : v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v as R).filter(([k]) => k !== "$extensions").map(([k, x]) => [k, strip(x)])) : v);
    const all = tokensOf(json("base.tokens.json"));
    for (const [p, t] of Object.entries(all)) {
      expect(Object.keys(t).filter((k) => k !== "$extensions"), p).toEqual(["$type", "$value"]);
      expect(JSON.stringify(strip(t)), p).toBe(JSON.stringify({ $type: t["$type"], $value: t["$value"] }));
    }
  });
});

describe("at the root", () => {
  it("holds the registry, the tokens left out, the owners and every other top-level key verbatim from the raw theme, and the key order", async () => {
    const t = theme({
      $description: "a root note",
      breakpoints: { sm: 600, md: 768 },
      containers: { card: { type: "inline-size", sizes: { sm: 320, lg: 640 } } },
      states: { busy: [{ aria: "busy" }] },
      rootSize: 10,
      external: { prefix: "ds" },
      colors: { ...theme()["colors"], ext: { external: "colors.brand" }, wash: { ref: "colors.ext", modifiers: [{ alpha: 0.12 }] } },
      typography: { fontFamily: { sans: "system-ui" }, fontSize: { base: 16, scale: { sm: 0.875 } }, fontWeight: { regular: 400 }, mixins: { body: { css: { fontFamily: { ref: "typography.fontFamily.sans" }, fontSize: { ref: "typography.fontSize" }, fontWeight: { ref: "typography.fontWeight.regular" }, lineHeight: 1.5 } } } },
      components: { chip: { css: { background: { ref: "colors.wash" }, color: { ref: "colors.flat" } } } },
      globals: { reset: true },
      utilities: true,
      presets: { local: { name: "local", version: "1.0.0", library: { "local-lib": "^1.0.0" }, states: { busy2: [{ aria: "busy" }] } } },
    });
    delete t["layout"];
    const { root, errors, r } = await run(t);
    expect(errors).toEqual([]);
    expect(Object.keys(root)).toEqual(["version", "prefix", "registry", "leftOut", "owners", "settings", "order", "tokens"]);
    // the registry as the raw theme writes it, in its order
    expect(root["registry"]).toEqual({ modes: t["modes"], breakpoints: t["breakpoints"], containers: t["containers"], states: t["states"], rootSize: 10 });
    // the external token and the colour that reads it, each by its path, as written
    expect(root["leftOut"]).toEqual({ "colors.ext": t["colors"]["ext"], "colors.wash": t["colors"]["wash"] });
    expect(r.messages.filter((m) => m.code === "dtcg.left-out").map((m) => m.problem.split(" ")[0]).sort()).toEqual(["colors.ext", "colors.wash"]);
    // the owners, deep-equal to the raw theme's own sub-objects, presets by name
    expect(root["owners"]["components"]).toEqual(t["components"]);
    expect(root["owners"]["globals"]).toEqual(t["globals"]);
    expect(root["owners"]["utilities"]).toBe(true);
    expect(root["owners"]["typography"]).toEqual({ mixins: t["typography"]["mixins"] });
    expect(root["owners"]["presets"]).toEqual(t["presets"]);
    expect(Object.keys(root["owners"]["presets"])).toEqual(["local"]);
    // every other top-level key that is no token domain, so `external` (without it a re-import fails value.external-no-prefix) and any future key survive
    expect(root["settings"]).toEqual({ format: 2, $description: "a root note", external: { prefix: "ds" } });
    expect(root["order"][""]).toEqual(Object.keys(t));
    expect(root["order"]["colors"]).toEqual(Object.keys(t["colors"]));
  });

  it("a top-level key nobody knows travels in settings (a deny-list: only the token domains stay out)", () => {
    const raw = { format: 2, colors: { ink: "#000" }, future: { x: 1 }, $extensions: { a: 1 }, extends: "x", brands: {} };
    const r = rootOf(raw, new Set(["colors"]), new Set(["colors.ink"]));
    expect(r.settings).toEqual({ format: 2, future: { x: 1 }, $extensions: { a: 1 } });
    expect(r.order).toEqual({ "": ["format", "colors", "future", "$extensions", "extends", "brands"], colors: ["ink"] });
    expect(r.owners).toEqual({ brands: {} }); // `ink` is a token's: no `colors` owner
  });

  it("a domain key no token comes from is an owner, whatever its name (`fontFaces`, `mixins`, a later one)", () => {
    const raw = { typography: { fontFamily: { sans: "Inter" }, fontFaces: { Inter: "/i.woff2" }, mixins: { body: { fontFamily: { ref: "typography.fontFamily.sans" } } }, later: { x: 1 } } };
    const r = rootOf(raw, new Set(["typography"]), new Set(["typography.fontFamily"]));
    expect(r.owners).toEqual({ typography: { fontFaces: raw.typography.fontFaces, mixins: raw.typography.mixins, later: { x: 1 } } });
    expect(r.order["typography"]).toEqual(["fontFamily", "fontFaces", "mixins", "later"]);
  });

  it("the worked example: the registry and the owners are the raw theme's own objects", async () => {
    const t = await worked();
    const { root, errors } = await run(t);
    expect(errors).toEqual([]);
    expect(root["registry"]).toEqual({ modes: t["modes"] });
    expect(root["settings"]).toEqual({ format: 2 });
    for (const k of ["components", "globals"]) expect(root["owners"][k], k).toEqual(t[k]);
    expect(root["owners"]["typography"]).toEqual({ mixins: t["typography"]["mixins"] });
    expect(root["leftOut"]).toBeUndefined(); // nothing is left out
  });

  it("a generator has one home: the group of its printed steps; listed in leftOut only when none of its steps is printed", async () => {
    const t = { format: 2, typography: { fontSize: { base: 16, scale: "major-third", live: true } } } as R;
    const { root, errors, json } = await run(t);
    expect(errors).toEqual([]);
    expect(root["leftOut"]).toBeUndefined(); // two of its steps are printed: the group has the entry
    expect(groupsOf(json("base.tokens.json"))["typography.fontSize"]!["$extensions"][PROFILE]["raw"]).toEqual(t["typography"]["fontSize"]);
  });
});

describe("written", () => {
  /** What a reader of the files sees for a cell: the value in the file of the cell's one mode value, else the default. */
  const walk = async (t: R) => {
    const { json, files } = await run(t);
    const base = tokensOf(json("base.tokens.json"));
    const byFile = new Map<string, Record<string, R>>();
    for (const f of Object.keys(files)) if (!/(theme\.resolver|base\.tokens)\.json$/.test(f)) byFile.set(f.replace(/^dtcg\//, ""), tokensOf(json(f.replace(/^dtcg\//, ""))));
    let cells = 0;
    let combos = 0;
    for (const [path, token] of Object.entries(base)) {
      const written = profileOf(token)["written"] as R | undefined;
      if (written === undefined) continue;
      expect(Object.keys(written)[0], path).toBe("default");
      for (const [key, value] of Object.entries(written)) {
        cells++;
        const set = key === "default" ? [] : key.split(",").map((c) => c.split("="));
        if (set.length === 0) expect(value, `${path} ${key}`).toEqual(token["$value"]);
        else if (set.length === 1) {
          const file = byFile.get(`${set[0]![0]}.${set[0]![1]}.tokens.json`);
          expect(file, `${path} ${key}: the file of the cell`).toBeDefined(); // a cell is written only where a file prints it: no fallback to the default
          expect(file![path], `${path} ${key}: the token in that file`).toBeDefined();
          expect(value, `${path} ${key}`).toEqual(file![path]!["$value"]);
        } else combos++; // a combination is in no file, so it is not written (Q1124)
      }
    }
    return { cells, combos };
  };

  it("every written value equals the $value printed in that cell's file (every cell of every token with an origin), the combination cells held for the profile", async () => {
    const small = await walk(theme());
    expect(small.cells).toBe(23); // 11 ladder steps, 2 scale steps, soft's default and two single-mode cells, and the cells of the tokens that keep `written` (Q1374): the seed, fill (3), same, gutters, spacing, link; a plain token (flat, ink) has none
    expect(small.combos).toBe(0);
    const w = await walk(await worked());
    expect(w.cells).toBeGreaterThan(60);
  });

  it("two builds are byte-equal, the profile included", async () => {
    const a = await run(await worked());
    const b = await run(await worked());
    expect(Object.keys(a.files).sort()).toEqual(Object.keys(b.files).sort());
    for (const f of Object.keys(a.files)) expect(a.files[f], f).toBe(b.files[f]);
    const c = await run(theme());
    const d = await run(theme());
    for (const f of Object.keys(c.files)) expect(c.files[f], f).toBe(d.files[f]);
  });
});

describe("the pieces", () => {
  it("cell keys: default, one mode, several joined in registry order; a boolean mode by its value", () => {
    const modes = [["theme", { kind: "values", default: "light", values: ["light", "dark"], order: 0 }], ["tone", { kind: "values", default: "accent", values: ["accent", "danger"], order: 1 }], ["compact", { kind: "toggle", order: 2 }]] as never;
    expect(cellKey(modes, { theme: "light", tone: "accent" })).toBe("default");
    expect(cellKey(modes, {})).toBe("default");
    expect(cellKey(modes, { theme: "dark" })).toBe("theme=dark");
    expect(cellKey(modes, { tone: "danger", theme: "dark" })).toBe("theme=dark,tone=danger");
    expect(cellKey(modes, { compact: true, tone: "danger" })).toBe("tone=danger,compact=true");
  });

  it("isPlain: literals and single-mode tables of literals are plain; refs, modifiers, generators, conditions, a combination and a ref inside a struct are not", () => {
    for (const plain of ["#fff", 4, true, ["a", "b"], { base: "#fff" }, { base: 1, modes: { theme: { dark: 2 } } }, { base: "#fff", $description: "x" }, { offsetX: 0, blur: 4 }]) expect(isPlain(plain), JSON.stringify(plain)).toBe(true);
    for (const entry of [{ ref: "a.b" }, { ref: "a", modifiers: [] }, { ladder: "#fff" }, { base: 4, scale: {} }, { base: 1, at: { md: 2 } }, { base: 1, when: [] }, { base: 1, modes: { theme: { dark: { base: 2, modes: {} } } } }, { base: { ref: "a" } }, { color: { ref: "a" }, blur: 2 }, { base: 1, fluid: {} }]) expect(isPlain(entry), JSON.stringify(entry)).toBe(false);
  });

  it("leftOut lists a generator's steps by the entry that owns them, a composite by path alone, and nothing that already has a home", () => {
    const raw = { a: { b: 1 }, c: { base: 4, scale: { sm: 1 } }, d: { e: 2 } };
    expect(leftOutOf(raw, ["a.b", "a.b", "a.missing", "c.scale"], ["m.mixins.x"], new Set())).toEqual({ "a.b": 1, c: raw.c, "m.mixins.x": null });
    expect(leftOutOf(raw, ["d.e", "c.scale"], [], new Set(["c"]))).toEqual({ "d.e": 2 }); // c's entry sits on a group of the files
    expect(leftOutOf(raw, ["d", "d.e"], [], new Set())).toEqual({ d: raw.d }); // d.e is inside d
  });

  it("same: exact (import gives a px length and a ms time back as a number, so `\"16px\"` is not `16`)", () => {
    expect(same(16, 16)).toBe(true);
    expect(same("16px", 16)).toBe(false);
    expect(same(16, "16px")).toBe(false);
    expect(same(16, "1rem")).toBe(false);
    expect(same("#fff", "#ffffff")).toBe(false);
    expect(same({ ref: "a" }, { ref: "a" })).toBe(true);
  });

  it("the profile of a plain token is its ids and name as written, with no source (its path) and no written (step 204, 251)", async () => {
    const t = theme();
    t["colors"]["flat"] = { base: "#336699", $extensions: { [PROFILE]: { name: "Flat", ids: { figma: "VariableID:1:2" } } } };
    const { json } = await run(t);
    expect(profileOf(tokensOf(json("base.tokens.json"))["colors.flat"]!)).toEqual({ name: "Flat", ids: { figma: "VariableID:1:2" } });
  });
});

describe("the golden", () => {
  const strip = (v: unknown): unknown => (Array.isArray(v) ? v.map(strip) : v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v as R).filter(([k]) => k !== "$extensions").map(([k, x]) => [k, strip(x)])) : v);
  const FILES = ["base.tokens.json", "size.lg.tokens.json", "size.sm.tokens.json", "theme.dark.tokens.json", "theme.resolver.json", "tone.danger.tokens.json", "tone.neutral.tokens.json"];
  it("with every $extensions removed the profile files are the plain default's, content and order (the profile adds nothing else)", () => {
    for (const f of FILES) {
      const now = JSON.parse(readFileSync(golden("expected", "dtcg-profile", f), "utf8")) as unknown;
      const before = JSON.parse(readFileSync(golden("expected", "dtcg", f), "utf8")) as unknown;
      expect(JSON.stringify(strip(now)), f).toBe(JSON.stringify(strip(before)));
    }
  });
  it("the profile files are byte for byte the golden's, and the plain files are what the adapter prints with the profile removed from the output text", async () => {
    const { files } = await run(await worked());
    for (const f of FILES) {
      expect(files[`dtcg/${f}`], f).toBe(readFileSync(golden("expected", "dtcg-profile", f), "utf8"));
      expect(JSON.stringify(strip(JSON.parse(files[`dtcg/${f}`]!))), f).toBe(JSON.stringify(strip(JSON.parse(readFileSync(golden("expected", "dtcg", f), "utf8")))));
    }
  });
});

// ---- the coverage test: every leaf of the raw theme is recoverable from the export (Q1123)

const coverageTheme = (): R => ({
  format: 2,
  $description: "a root note",
  external: { prefix: "ds" },
  modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } },
  colors: {
    $description: "the palette",
    brand: { ladder: "#0d9488", harmony: { triadic: ["mint", "coral"] } },
    ok: "oklch(62% 0.18 245)",
    soft: "hsl(0 72% 51%)",
    flat: "#336699",
    same: { base: "#111111", modes: { theme: { dark: "#111111" } } },
    ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
    ext: { external: "colors.brand" },
    wash: { ref: "colors.ext", modifiers: [{ alpha: 0.12 }] },
    sand: { $description: "hand-written shades", 50: "#faf7f2", 100: "#f2ebe0" },
  },
  layout: { spacing: { base: 4, unit: "rem", scale: { sm: 2, md: 4 } }, gutters: { base: 16, at: { md: 24 } } },
  utilities: true,
  components: { chip: { apply: "px-md" } },
});

/** Every leaf of a raw theme as a path and a value (an array is one leaf). */
const leavesOf = (v: unknown, path: string[] = []): { path: string; value: unknown }[] =>
  v !== null && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 0 ? Object.entries(v).flatMap(([k, x]) => leavesOf(x, [...path, k])) : [{ path: path.join("."), value: v }];

describe("every leaf of the raw theme is recoverable from the export", () => {
  /** @param own the raw whose leaves must have a home (default: `t`; for a child theme, its own layer without `extends`, which the root profile records as `extends`). */
  const check = async (t: R, what: string, own: R = t) => {
    const { files, json, root, errors } = await run(t);
    expect(errors, what).toEqual([]);
    // the homes: raw paths whose entry sits on a token or group, in the root's registry, owners, settings or leftOut
    const homes: string[] = [];
    const tokens: Record<string, { source: string; token: R; path: string }> = {};
    const groups: Record<string, R> = {};
    const visit = (node: R, path: string[], inherited: unknown = node["$type"]): void => {
      for (const [k, v0] of Object.entries(node)) {
        if (k.startsWith("$") && k !== "$root") continue;
        const v: R = "$value" in v0 && v0["$type"] === undefined && inherited !== undefined ? { $type: inherited, ...v0 } : v0; // a token has its group's `$type` (step 251)
        if ("$value" in v) {
          const p = profileOf(v);
          const at = (k === "$root" ? path : [...path, k]).join(".");
          const source = p["source"] ?? at; // a token with no `source` is at its own path (step 251)
          tokens[source] = { source, token: v, path: at };
          if (p["raw"] !== undefined) homes.push(source);
        } else {
          groups[[...path, k].join(".")] = v;
          const p = profileOf(v);
          if (p["raw"] !== undefined) homes.push(p["source"] ?? [...path, k].join("."));
          visit(v, [...path, k], v["$type"] ?? inherited);
        }
      }
    };
    visit(json("base.tokens.json"), []);
    for (const k of Object.keys(root["registry"] ?? {})) homes.push(k);
    for (const [k, v] of Object.entries(root["owners"] ?? {})) {
      if (typeof v === "object" && v !== null && !Array.isArray(v) && !["components", "globals", "utilities", "presets"].includes(k)) for (const s of Object.keys(v)) homes.push(`${k}.${s}`);
      else homes.push(k);
    }
    for (const k of Object.keys(root["settings"] ?? {})) homes.push(k);
    for (const [k, v] of Object.entries(root["leftOut"] ?? {})) if (v !== null) homes.push(k);
    const modeFile = (m: string, v: string): R => (files[`dtcg/${m}.${v}.tokens.json`] === undefined ? {} : tokensOf(json(`${m}.${v}.tokens.json`)));
    const lost: string[] = [];
    for (const { path, value } of leavesOf(own)) {
      const seg = path.split(".");
      const covering = homes.filter((h) => path === h || path.startsWith(`${h}.`));
      if (covering.length > 1) lost.push(`${path}: ${covering.length} homes (${covering.join(", ")})`);
      if (covering.length >= 1) continue;
      // no home: the literal must come back from a value
      const back = (token: R | undefined, authored: unknown): boolean => {
        if (token === undefined) return false;
        const r = fromDTCGValue({ $type: token["$type"], $value: token["$value"], $extensions: token["$extensions"] });
        return r.value !== undefined && same(authored, r.value);
      };
      const last = seg[seg.length - 1]!;
      const src = (p: string): string => p;
      let ok = false;
      if (last === "$description") {
        const owner = seg.slice(0, -1).join(".");
        ok = groups[owner]?.["$description"] === value || tokens[owner]?.token["$description"] === value || tokensOf(json("base.tokens.json"))[owner]?.["$description"] === value;
      } else if (tokens[src(path)] !== undefined) ok = back(tokens[path]!.token, value);
      else if (last === "base" && tokens[seg.slice(0, -1).join(".")] !== undefined) ok = back(tokens[seg.slice(0, -1).join(".")]!.token, value);
      else {
        const mi = seg.indexOf("modes");
        const owner = seg.slice(0, mi).join(".");
        if (mi > 0 && seg.length === mi + 3 && tokens[owner] !== undefined) ok = back(modeFile(seg[mi + 1]!, seg[mi + 2]!)[tokens[owner]!.path], value);
      }
      if (!ok) lost.push(`${path} = ${JSON.stringify(value)}`);
    }
    expect(lost, `${what}: leaves with no home and no value that gives them back`).toEqual([]);
    return { leaves: leavesOf(own).length };
  };

  it("the worked example", async () => {
    expect((await check(await worked(), "worked example")).leaves).toBeGreaterThan(200);
  });

  it("the merged export of a child theme: every leaf of the child's own raw that is a value has a home in the export, and the root's `own` holds the whole layer (nulls included): own + extends restores it", async () => {
    const own: R = {
      colors: { flat: "#445566", fresh: "oklch(70% 0.1 200)", sand: null },
      layout: { gutters: { base: 24, at: { md: 32 } } },
      components: { tag: { apply: "px-md" } },
      brands: { ocean: { colors: { flat: "#0369a1" } } },
      $description: "a child",
    };
    const whole: R = { extends: coverageTheme(), ...own };
    const { colors: { sand: _gone, ...values }, ...rest } = own as { colors: R } & R;
    expect((await check(whole, "child", { ...rest, colors: values })).leaves).toBe(7); // flat, fresh, the gutter base and its md entry, tag, ocean's flat, the description
    const { root, json } = await run(whole);
    expect(root["extendsImported"]).toBe(true);
    expect(root["extends"]).toBeUndefined();
    expect(root["own"]).toEqual(own); // verbatim: `colors.sand: null` is only here
    expect(root["owners"]["components"]["tag"]).toEqual({ apply: "px-md" });
    expect(root["owners"]["brands"]).toEqual({ ocean: { colors: { flat: "#0369a1" } } });
    expect(tokensOf(json("base.tokens.json"))["colors.ink"]).toBeDefined(); // the parent's tokens are in the export, merged
    expect(tokensOf(json("base.tokens.json"))["colors.sand.50"]).toBeUndefined(); // removed
  });

  it("a fixture with a harmony, an external token, oklch and hsl literals, a slot unit, an equal mode entry, group descriptions and apply", async () => {
    const { json, root } = await run(coverageTheme());
    const all = tokensOf(json("base.tokens.json"));
    // the literals whose value does not give them back carry their entry; the ones that do carry nothing
    expect(profileOf(all["colors.ok"]!)["raw"]).toBe("oklch(62% 0.18 245)");
    expect(profileOf(all["colors.soft"]!)["raw"]).toBe("hsl(0 72% 51%)");
    expect(profileOf(all["colors.flat"]!)["raw"]).toBeUndefined();
    expect(profileOf(all["colors.ink"]!)["raw"]).toBeUndefined();
    expect(profileOf(all["colors.same"]!)["raw"]).toEqual({ base: "#111111", modes: { theme: { dark: "#111111" } } }); // the dark entry equals the base: no file shows it
    expect(groupsOf(json("base.tokens.json"))["layout.spacing"]!["$extensions"][PROFILE]["raw"]).toEqual({ base: 4, unit: "rem", scale: { sm: 2, md: 4 } }); // the unit rides on the group, once
    expect(profileOf(all["layout.spacing.md"]!)["raw"]).toBeUndefined();
    // a harmony owner's generator (the triadic names) has one home, on its group
    expect(groupsOf(json("base.tokens.json"))["colors.brand"]!["$extensions"][PROFILE]["raw"]).toEqual({ ladder: "#0d9488", harmony: { triadic: ["mint", "coral"] } });
    expect(JSON.stringify(json("base.tokens.json")).split("triadic").length - 1).toBe(1);
    // descriptions of groups, DTCG's own key
    expect(json("base.tokens.json")["colors"]["$description"]).toBe("the palette");
    expect(json("base.tokens.json")["colors"]["sand"]["$description"]).toBe("hand-written shades");
    expect(root["settings"]).toEqual({ format: 2, $description: "a root note", external: { prefix: "ds" } });
    expect(root["owners"]["components"]).toEqual({ chip: { apply: "px-md" } }); // as authored, not expanded
    await check(coverageTheme(), "fixture");
  });
});

describe("written, for edit detection (step 211a, Q1145)", () => {
  it("`written` is on a token that carries `raw`, a `$root` whose group carries it and a made token; a plain token has none (Q1374)", async () => {
    const { json, errors } = await run({
      format: 2,
      modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } },
      colors: { brand: { ladder: "#6d28d9" }, flat: "#336699", fill: { base: { ref: "colors.brand.600" }, modes: { theme: { dark: { ref: "colors.brand.300" } } } } },
      layout: { sizes: { pad: "12px", plain: 4 } },
    });
    expect(errors).toEqual([]);
    const all = tokensOf(json("base.tokens.json"));
    expect(profileOf(all["colors.fill"]!)["written"]).toEqual({ default: "{colors.brand.600}", "theme=dark": "{colors.brand.300}" });
    expect(profileOf(all["layout.sizes.pad"]!)["written"]).toEqual({ default: { value: 12, unit: "px" } }); // raw "12px"
    expect(profileOf(all["colors.brand"]!)["written"]).toEqual({ default: all["colors.brand"]!["$value"] }); // the seed: its group carries the raw
    expect(profileOf(all["colors.brand.600"]!)["written"]).toEqual({ default: all["colors.brand.600"]!["$value"] });
    expect(all["colors.flat"]!["$extensions"]).toBeUndefined(); // a plain token has none (Q1374): import reads its $value, so its edit is applied and not listed
    expect(all["layout.sizes.plain"]!["$extensions"]).toBeUndefined();
  });
});
