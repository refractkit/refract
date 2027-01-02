// M1.T7.S5 (steps 211a, 211a-fix): an edited cell is detected and reported (ADR 0009 decision 3): `import.edited`, one per cell, with the token path, the raw path, the cell, the old and the new value.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";
import { edited } from "../src/tolerance.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const exported = async (theme: R, extra: R = {}, options: R = {}): Promise<Record<string, string>> => {
  const r = await build(theme, { prefix: "df", adapters: [{ use: "dtcg", profile: true }], ...extra } as never, { adapters: { dtcg }, ...options } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return Object.fromEntries(Object.entries((r.outputs["dtcg"] ?? {}) as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
};
/** The token at a DTCG path of a parsed token file (a `$root` is the path's last key). */
const at = (doc: R, path: string): R => path.split(".").reduce<R>((o, k) => o[k] as R, doc);
/** Every token of a parsed file: `[path, token]`, a `$root` token at its group's path. */
/** (A token with no `$type` is given its group's, on the parsed object: the export hoists a shared type to the group, step 251.) */
const tokensOf = (doc: R, prefix = "", inherited: unknown = doc["$type"]): [string, R][] =>
  Object.entries(doc).flatMap(([k, v]) => {
    if (typeof v !== "object" || v === null || Array.isArray(v) || (k.startsWith("$") && k !== "$root")) return [];
    if ("$value" in v) {
      if ((v as R)["$type"] === undefined && inherited !== undefined) (v as R)["$type"] = inherited;
      return [[`${prefix}${k === "$root" ? "" : k}`.replace(/\.$/, ""), v as R] as [string, R]];
    }
    return tokensOf(v as R, `${prefix}${k}.`, (v as R)["$type"] ?? inherited);
  });
const importFiles = async (docs: Record<string, R>, extra: R = {}, options: R = {}) => await fromDTCG({ files: Object.fromEntries(Object.entries(docs).map(([k, v]) => [k, JSON.stringify(v)])), ...extra }, options);
/** Parses the files, lets `edit` change them, and imports them; the files stay as text for the importer. */
const importEdited = async (files: Record<string, string>, edit: (doc: (name: string) => R) => void, options: R = {}) => {
  const docs = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v) as R]));
  edit((name) => docs[name]!);
  return await importFiles(docs, {}, options);
};
/** Does what a pin's `unpin` sentence says (`; `-joined operations), on a copy of the raw theme (a `delete` of something already gone is nothing to do). */
const undoSentence = (raw: R, unpin: string): R => {
  const out = JSON.parse(JSON.stringify(raw)) as R;
  for (const op of unpin.split(/; (?=(?:delete|restore) `)/)) {
    const m = /^(delete|restore) `([^`]+)`(?: to (.*))?$/s.exec(op);
    if (m === null) throw new Error(`not a sentence: ${op}`);
    const keys = m[2]!.split(".");
    const parent = keys.slice(0, -1).reduce<R | undefined>((o, k) => o?.[k], out);
    if (parent === undefined) continue;
    if (m[1] === "delete") delete parent[keys[keys.length - 1]!];
    else parent[keys[keys.length - 1]!] = JSON.parse(m[3]!);
  }
  return out;
};
const h2 = (c: number): string => Math.round(c * 255).toString(16).padStart(2, "0");
const colour = (components: number[], alpha = 1): R => ({ colorSpace: "srgb", components, alpha, hex: `#${components.map(h2).join("")}` });
/** An edit's two codes (taken: a note; not taken: a warning) and a pin's two (kept; kept over something the author wrote): a test that asks for one gets both, and checks the level. */
const PAIR: Record<string, string> = { "import.edited": "import.edit-unapplied", "import.pinned": "import.pin-replaced" };
const notes = (r: Awaited<ReturnType<typeof fromDTCG>>, code = "import.edited") => r.messages.filter((m) => m.code === code || m.code === PAIR[code]);
/** A cell's report: its `import.edited`, or its `import.pinned` once 211b keeps it. */
const reported = (r: Awaited<ReturnType<typeof fromDTCG>>) => [...notes(r), ...notes(r, "import.pinned")];

describe("no edit: a tool that re-serialises pins nothing", () => {
  it("colours re-serialised (hex upper-cased or dropped, components rounded to 3 places, alpha 1 dropped), lengths nudged, keys reordered", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const r = await importEdited(files, (doc) => {
      for (const name of Object.keys(files)) {
        if (name === "theme.resolver.json") continue;
        const walk = (o: R): R => {
          const out: R = {};
          for (const k of Object.keys(o).reverse()) {
            const v = o[k];
            if (typeof v !== "object" || v === null || Array.isArray(v)) {
              out[k] = v;
              continue;
            }
            if ("$value" in v) {
              const val = v["$value"] as R;
              if (val?.["colorSpace"] === "srgb") {
                if (k.length % 2 === 0) val["hex"] = String(val["hex"]).toUpperCase();
                else delete val["hex"];
                val["components"] = val["components"].map((c: number) => Math.round(c * 1e3) / 1e3);
                if (val["alpha"] === 1) delete val["alpha"];
              }
              if (val?.["unit"] === "px") val["value"] = val["value"] + 0.0004;
              out[k] = Object.fromEntries(Object.entries(v).reverse());
            } else out[k] = walk(v as R);
          }
          return out;
        };
        const d = doc(name);
        const re = walk(d);
        for (const k of Object.keys(d)) delete d[k];
        Object.assign(d, re);
      }
    });
    expect(notes(r)).toEqual([]);
    expect(r.edits).toBeUndefined();
    expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
  });
  it("the untouched export has none, and no message", async () => {
    const r = await fromDTCG({ files: await exported(await load("theme", "theme.ts")) });
    expect(r.edits).toBeUndefined();
    expect(r.messages).toEqual([]);
  });
});

describe("an edited cell, one per kind in the worked example's export", () => {
  it("a ladder step at default, a derived colour, a cell in theme=dark, the oklch seed, a plain colour", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const r = await importEdited(files, (doc) => {
      at(doc("base.tokens.json"), "colors.neutral.200")["$value"] = colour([0.5, 0.5, 0.5]); // a ladder step
      at(doc("base.tokens.json"), "colors.accent.on")["$value"] = colour([1, 1, 1]); // a derived colour
      at(doc("base.tokens.json"), "colors.neutral.$root")["$value"] = colour([0.6, 0.3961, 0.4196]); // the `oklch(...)` seed, the group's `raw`
      at(doc("theme.dark.tokens.json"), "colors.border")["$value"] = colour([0.1, 0.2, 0.3]); // an alias cell in theme=dark
    });
    // (the order is the files': a parsed object puts the integer key `200` before `$root`)
    expect(r.edits?.map((e) => [e.path, e.raw, e.cell, e.applied])).toEqual([
      ["colors.neutral.200", "colors.neutral.ladder", "default", false],
      ["colors.neutral", "colors.neutral.base", "default", false],
      ["colors.accent.on", "colors.accent.on", "default", false],
      ["colors.border", "colors.border.modes.theme.dark", "theme=dark", false],
    ]);
    const dark = r.edits!.find((e) => e.cell === "theme=dark")!;
    expect(dark.old).toBe("{colors.neutral.700}");
    expect(dark.new).toEqual(colour([0.1, 0.2, 0.3]));
    expect(dark.file).toBe("theme.dark.tokens.json");
    // 211b pins each: its `import.edited` is an `import.pinned` note (the pins' own tests are in pin.test.ts)
    const ms = notes(r, "import.pinned");
    expect(notes(r)).toEqual([]);
    expect(ms.map((m) => m.level)).toEqual(["warning", "warning", "warning", "warning"]); // each replaced a value the author wrote there (an `at`, a derivation, a seed, a ref)
    expect(ms[3]!.problem).toContain("theme.dark.tokens.json"); // the pinned note names the file, and its path the raw place
    expect(ms[3]!.problem).toMatch(/^colors\.border \(theme=dark\): \{colors\.neutral\.700\} → #1a334d, /);
    expect(ms[0]!.problem).toMatch(/^colors\.neutral\.200 \(default\): #[0-9a-f]{6} → #808080, /);
    expect(ms[3]!.path).toContain("colors.border.modes.theme.dark");
    expect(notes(r, "import.edits")[0]!.problem).toBe("4 edits found: 0 applied, 4 pinned, 0 not kept");
  });

  it("a plain token's edit is applied and not listed (it has no `written`, Q1374); a file written before then lists it", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const before = (await fromDTCG({ files })).raw;
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.sizes.control-md")["$value"] = { value: 44, unit: "px" }));
    expect(r.edits).toBeUndefined();
    expect(notes(r)).toEqual([]);
    expect(((r.raw as R)["layout"] as R)["sizes"]["control-md"]).toBe(44);
    expect(JSON.stringify(r.raw)).not.toBe(JSON.stringify(before));
    const old = await importEdited(files, (doc) => {
      const t = at(doc("base.tokens.json"), "layout.sizes.control-md");
      t["$extensions"] = { "com.refractkit.profile": { source: "layout.sizes.control-md", written: { default: t["$value"] } } };
      t["$value"] = { value: 44, unit: "px" };
    });
    expect(old.edits).toEqual([{ path: "layout.sizes.control-md", raw: "layout.sizes.control-md", cell: "default", old: { value: 40, unit: "px" }, new: { value: 44, unit: "px" }, file: "base.tokens.json", applied: true, readable: true }]);
    expect(notes(old)[0]).toMatchObject({ level: "note", problem: "default: 40px → 44px" });
    expect(notes(old, "import.edits")[0]!.problem).toBe("1 edit found: 1 applied, 0 not applied");
    expect(JSON.stringify(old.raw)).not.toBe(JSON.stringify(before));
  });

  it("a ladder step in a theme=dark cell", async () => {
    const t: R = { format: 2, modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } }, colors: { brand: { ladder: "#6d28d9", modes: { theme: { dark: "#a78bfa" } } } } };
    const files = await exported(t);
    expect(Object.keys(files)).toContain("theme.dark.tokens.json");
    const r = await importEdited(files, (doc) => (at(doc("theme.dark.tokens.json"), "colors.brand.600")["$value"] = colour([0.2, 0.2, 0.2])));
    expect(r.edits?.map((e) => [e.path, e.cell, e.applied])).toEqual([["colors.brand.600", "theme=dark", false]]);
  });

  const small = (): R => ({ format: 2, colors: { pop: "oklch(60% 0.2 30)" }, layout: { sizes: { pad: "12px" } }, animation: { duration: { fast: "100ms" } } });
  it('a "12px" length, a standalone oklch literal, a duration by 1 ms (reported) and by 0.2 ms (not)', async () => {
    const files = await exported(small());
    const pad = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.sizes.pad")["$value"] = { value: 14, unit: "px" }));
    expect(pad.edits).toMatchObject([{ path: "layout.sizes.pad", cell: "default", old: { value: 12, unit: "px" }, new: { value: 14, unit: "px" }, applied: false }]);
    expect(notes(pad, "import.pinned")[0]!.problem).toMatch(/^layout\.sizes\.pad \(default\): 12px → 14px, /);
    const pop = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.pop")["$value"] = colour([0.1, 0.9, 0.1])));
    expect(pop.edits?.map((e) => [e.path, e.applied])).toEqual([["colors.pop", false]]);
    const one = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "animation.duration.fast")["$value"] = { value: 101, unit: "ms" }));
    expect(one.edits?.map((e) => e.path)).toEqual(["animation.duration.fast"]);
    const tiny = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "animation.duration.fast")["$value"] = { value: 100.2, unit: "ms" }));
    expect(tiny.edits).toBeUndefined();
    // the same length as a string, and in rem: not edits (rem is one grouped note)
    const str = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.sizes.pad")["$value"] = "12px"));
    expect(str.edits).toBeUndefined();
    const rem = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.sizes.pad")["$value"] = { value: 0.75, unit: "rem" }));
    expect(rem.edits).toBeUndefined();
    expect(notes(rem, "import.unit-changed")).toHaveLength(1);
  });

  it("a cell of a single-mode context file is told by its `<mode>=<context>` key", async () => {
    const t: R = { format: 2, modes: { size: ["md", "sm"] }, layout: { sizes: { control: { base: { ref: "layout.sizes.hi" }, modes: { size: { sm: { ref: "layout.sizes.lo" } } } }, hi: 40, lo: 32 } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("size.sm.tokens.json"), "layout.sizes.control")["$value"] = { value: 30, unit: "px" }));
    expect(r.edits).toMatchObject([{ path: "layout.sizes.control", cell: "size=sm", old: "{layout.sizes.lo}", new: { value: 30, unit: "px" } }]);
  });
});

describe("what a tool may do to the values without editing them", () => {
  it("inlining every alias to its value is no edit, one grouped note", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const docs = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v) as R]));
    const base = new Map(tokensOf(docs["base.tokens.json"]!));
    const valueIn = (file: string, path: string): unknown => (file === "base.tokens.json" ? undefined : new Map(tokensOf(docs[file]!)).get(path)?.["$value"]) ?? base.get(path)?.["$value"];
    const resolve = (file: string, v: unknown, d = 0): unknown => (typeof v === "string" && v.startsWith("{") && d < 20 ? resolve(file, valueIn(file, v.slice(1, -1).replace(/\.\$root$/, "")), d + 1) : v);
    let n = 0;
    for (const [file, doc] of Object.entries(docs)) {
      if (file === "theme.resolver.json") continue;
      for (const [, t] of tokensOf(doc)) {
        const v = t["$value"];
        if (typeof v === "string" && v.startsWith("{")) {
          const r = resolve(file, v);
          if (typeof r !== "string") {
            t["$value"] = JSON.parse(JSON.stringify(r));
            n++;
          }
        }
      }
    }
    expect(n).toBeGreaterThan(20);
    const r = await importFiles(docs);
    expect(r.edits).toBeUndefined();
    expect(notes(r, "import.alias-inlined")).toHaveLength(1);
    expect(notes(r, "import.edited")).toEqual([]);
  });
  it("an alias changed to another alias, or to a different value, is an edit; alias spelling is not", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const same = await importEdited(files, (doc) => (at(doc("theme.dark.tokens.json"), "colors.border")["$value"] = "{ colors.neutral.700 }"));
    expect(same.edits).toBeUndefined();
    const other = await importEdited(files, (doc) => (at(doc("theme.dark.tokens.json"), "colors.border")["$value"] = "{colors.neutral.600}"));
    expect(other.edits).toMatchObject([{ path: "colors.border", cell: "theme=dark", new: "{colors.neutral.600}" }]);
    const lit = await importEdited(files, (doc) => (at(doc("theme.dark.tokens.json"), "colors.border")["$value"] = colour([0.1, 0.2, 0.3])));
    expect(lit.edits).toHaveLength(1);
  });
  it("other notations of the same colour (hex string, display-p3) are no edit; a hex-only edit is one, and what the main import reads", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const t = JSON.parse(files["base.tokens.json"]!) as R;
    const w = at(t, "colors.neutral.200")["$value"] as R;
    expect((await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.neutral.200")["$value"] = String(w["hex"]).toUpperCase()))).edits).toBeUndefined();
    expect((await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.neutral.200")["$value"] = { ...w, hex: "#ff0000" }))).edits).toHaveLength(1); // hex wins, as on a plain token
  });
  it("a `$type` set on a group, not on the tokens, is read", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const r = await importEdited(files, (doc) => {
      const d = doc("base.tokens.json");
      const hoist = (g: R): void => {
        for (const [k, v] of Object.entries(g)) {
          if (typeof v !== "object" || v === null || k.startsWith("$")) continue;
          if (k === "colors") {
            (v as R)["$type"] = "color";
            const strip = (o: R): void => {
              for (const [kk, vv] of Object.entries(o)) {
                if (typeof vv !== "object" || vv === null || kk.startsWith("$")) continue;
                if ("$value" in vv) delete (vv as R)["$type"];
                else strip(vv as R);
              }
            };
            strip(v as R);
          }
        }
      };
      hoist(d);
      for (const [, t] of tokensOf(d)) if (t["$value"]?.["hex"] !== undefined) t["$value"]["hex"] = String(t["$value"]["hex"]).toUpperCase();
    });
    expect(r.edits).toBeUndefined();
  });
});

describe("what is not just a changed `$value`", () => {
  it("a cell a tool added to a made token is an edit with no old value", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const r = await importEdited(files, (doc) => ((doc("theme.dark.tokens.json")["colors"] as R)["accent"]["on"] = { $type: "color", $value: colour([1, 1, 1]) }));
    expect(r.edits).toMatchObject([{ path: "colors.accent.on", cell: "theme=dark", old: undefined, applied: false }]);
    expect(notes(r, "import.pinned")[0]!.problem).toMatch(/^colors\.accent\.on \(theme=dark\): \(none\) → #ffffff, /);
  });
  it("a context the tool renamed is a warning, not a pile of added cells", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const docs = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v) as R]));
    const mods = docs["theme.resolver.json"]!["modifiers"] as R;
    mods["theme"]["contexts"]["Dark"] = mods["theme"]["contexts"]["dark"];
    delete mods["theme"]["contexts"]["dark"];
    const r = await importFiles(docs);
    expect(r.edits).toBeUndefined();
    expect(notes(r, "import.context-unmatched")).toMatchObject([{ level: "warning", path: "modifiers.theme.contexts.Dark" }]);
  });
  it("a context a tool added or renamed on a mode only plain tokens use is `import.context-unmatched`, and its cells are not read", async () => {
    const files = await exported({ format: 2, modes: { size: { values: ["md", "lg"] } }, layout: { spacing: { sm: { base: 4, modes: { size: { lg: 8 } } } } }, colors: { flat: "#336699" } });
    const docs = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v) as R]));
    expect(docs["theme.resolver.json"]!["modifiers"]["size"]["$extensions"]["com.refractkit.profile"]["contexts"]).toEqual(["md", "lg"]);
    // renamed: lg -> xl
    const renamed = JSON.parse(JSON.stringify(docs)) as Record<string, R>;
    const mods = renamed["theme.resolver.json"]!["modifiers"] as R;
    mods["size"]["contexts"]["xl"] = mods["size"]["contexts"]["lg"];
    delete mods["size"]["contexts"]["lg"];
    const r1 = await importFiles(renamed);
    expect(notes(r1, "import.context-unmatched")).toMatchObject([{ level: "warning", path: "modifiers.size.contexts.xl" }]);
    expect(JSON.stringify(r1.raw)).not.toContain("xl");
    // added: a context `dim` with a file that has a token
    const added = JSON.parse(JSON.stringify(docs)) as Record<string, R>;
    const m2 = added["theme.resolver.json"]!["modifiers"] as R;
    m2["size"]["contexts"]["dim"] = [{ $ref: "size.dim.json" }];
    added["size.dim.json"] = { layout: { spacing: { sm: { $type: "dimension", $value: { value: 6, unit: "px" } } } } };
    const r2 = await importFiles(added);
    expect(notes(r2, "import.context-unmatched")).toMatchObject([{ level: "warning", path: "modifiers.size.contexts.dim" }]);
    expect(JSON.stringify(r2.raw)).not.toContain("dim");
    // untouched: no message
    expect(notes(await importFiles(docs), "import.context-unmatched")).toEqual([]);
  });
  it("a token another tool adds under a group the profile carries (a ladder) is a warning, not dropped silently", async () => {
    const files = await exported({ format: 2, colors: { gray: { ladder: "#6b7280" } } });
    const r = await importEdited(files, (doc) => ((at(doc("base.tokens.json"), "colors.gray") as R)["975"] = { $type: "color", $value: colour([0.1, 0.1, 0.1]) }));
    expect(r.messages.filter((m) => m.code === "import.no-source")).toMatchObject([{ level: "warning", path: "colors.gray.975" }]);
    expect(JSON.stringify(r.raw)).not.toContain("975");
    expect((await importFiles(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v) as R])))).messages.filter((m) => m.code === "import.no-source")).toEqual([]);
  });
  it("an unreadable new value is an edit that is not readable, a warning, and never applied", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const r = await importEdited(files, (doc) => {
      at(doc("base.tokens.json"), "colors.neutral.200")["$value"] = "banana";
      at(doc("base.tokens.json"), "layout.sizes.control-md")["$value"] = "wide";
    });
    expect(r.edits?.map((e) => [e.path, e.readable, e.applied])).toEqual([["colors.neutral.200", false, false]]); // control-md is a plain token: not listed (Q1374), its unreadable value is the main import's `import.value-unread`
    expect(r.messages.filter((m) => m.code === "import.value-unread" && m.path === "layout.sizes.control-md")).toHaveLength(1);
    expect(notes(r).map((m) => m.level)).toEqual(["warning"]);
    expect(notes(r)[0]!.problem).toMatch(/→ banana \(unreadable\)$/);
  });
  it("a token or a cell the files lost is one grouped note, and comes back from the profile", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const before = (await fromDTCG({ files })).raw;
    const r = await importEdited(files, (doc) => {
      delete (doc("base.tokens.json")["colors"] as R)["border"]; // gone from the base, its dark cell stays
      delete (doc("theme.dark.tokens.json")["colors"] as R)["focus"]; // gone from the dark file only
    });
    expect(notes(r, "import.deleted")).toHaveLength(1);
    expect(notes(r, "import.deleted")[0]!.problem).toContain("colors.border (default)"); // a plain token has no `written`: the profile's record of tokens says it (step 238)
    expect(notes(r, "import.deleted")[0]!.problem).toContain("colors.focus (theme=dark)");
    expect(r.edits).toBeUndefined();
    // a cell lost from a context file only comes back from the profile
    const dark = await importEdited(files, (doc) => delete (doc("theme.dark.tokens.json")["colors"] as R)["focus"]);
    expect(dark.raw).toEqual(before);
    expect(notes(dark, "import.deleted")).toHaveLength(1);
  });
  it("a file listed twice reports a cell once", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const docs = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v) as R]));
    const mods = docs["theme.resolver.json"]!["modifiers"] as R;
    mods["theme"]["contexts"]["dark"].push({ $ref: "theme.dark.tokens.json" });
    at(docs["theme.dark.tokens.json"]!, "colors.border")["$value"] = colour([0.1, 0.2, 0.3]);
    expect((await importFiles(docs)).edits).toHaveLength(1);
  });
});

describe("every cell of the worked example is reported or applied", () => {
  /** What a model shows per token and cell, every override and cell kept (nothing filtered), with what each token reads. */
  const viewOf = async (raw: R): Promise<Map<string, { cells: Map<string, unknown>; reads: string[] }>> => {
    const r = await build(raw, { prefix: "df", adapters: [] } as never);
    expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`)).toEqual([]);
    const key = (m: unknown): string => (typeof m === "object" && m !== null ? Object.entries(m).map(([k, v]) => `${k}=${String(v)}`).sort().join(",") : JSON.stringify(m));
    return new Map(
      (r.model as R).tokens.map((x: R) => {
        const cells = new Map<string, unknown>([["default", x.computed]]);
        for (const o of x.overrides as R[]) cells.set(`ov:${key(o.condition?.mode ?? o.condition)}`, o.computed);
        for (const c of (x.cells ?? []) as R[]) cells.set(`ov:${key(c.modes)}`, c.computed);
        return [x.path as string, { cells, reads: ((x.reads ?? []) as R[]).map((q) => q.path as string) }];
      }),
    );
  };
  const asOklch = (c: R | undefined): R | undefined => (c?.["kind"] === "color" ? { colorSpace: "oklch", components: [c["value"].l, c["value"].c, c["value"].h], alpha: 1 } : undefined);
  /** Equal cells; or two colours within one 8-bit step (a colour a pin writes back is the hex the profile wrote). */
  const sameShown = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b) || (asOklch(a as R) !== undefined && asOklch(b as R) !== undefined && !edited("color", asOklch(a as R), asOklch(b as R)));

  it("each cell set to a new literal of its type is applied (a plain token), or pinned and verified, or a warning with its reason; none is silent, none leaves the model changed beyond the edited cell", async () => {
    const t = JSON.parse(JSON.stringify(await load("theme", "theme.ts"))) as R;
    const files = await exported(t);
    const plain = await fromDTCG({ files });
    const raw0 = JSON.stringify(plain.raw);
    const was = await viewOf(plain.raw as R);
    const written = new Map<string, string[]>(); // the cells the profile wrote, by token path
    for (const [name, text] of Object.entries(files)) if (name === "base.tokens.json") for (const [p, tk] of tokensOf(JSON.parse(text) as R)) written.set(p, Object.keys(tk["$extensions"]?.["com.refractkit.profile"]?.["written"] ?? {}));
    const lit: R = { color: colour([0.123, 0.9, 0.321]), dimension: { value: 77, unit: "px" }, number: 0.77, fontWeight: 777, duration: { value: 777, unit: "ms" }, cubicBezier: [0.7, 0.7, 0.7, 0.7], fontFamily: ["Zzz"] };
    const cells: [string, string, string][] = [];
    for (const [name, text] of Object.entries(files)) if (name !== "theme.resolver.json") for (const [p, tk] of tokensOf(JSON.parse(text) as R)) cells.push([name, p, String(tk["$type"])]);
    expect(cells.length).toBeGreaterThan(150);
    const silent: string[] = [];
    const count = { applied: 0, plain: 0, pinned: 0, warning: 0 };
    const reasons: Record<string, number> = {};
    const failures: string[] = [];
    const scalePins: string[] = [];
    for (const [name, p, type] of cells) {
      if (!(type in lit)) continue;
      const cell = name === "base.tokens.json" ? "default" : name.replace(/\.tokens\.json$/, "").replace(".", "=");
      const id = `${name}:${p}`;
      const r = await importEdited(files, (doc) => {
        for (const [q, tk] of tokensOf(doc(name))) if (q === p) tk["$value"] = lit[type];
      });
      const e = (r.edits ?? []).filter((x) => x.path === p && x.cell === cell);
      if (e.length === 0 && JSON.stringify(r.raw) !== raw0) {
        // a plain token (no `written`, Q1374): the import reads its `$value`, so the edit is in the raw theme and is listed nowhere
        count.plain++;
        if (reported(r).length > 0) failures.push(`${id}: a plain token's edit was reported`);
        continue;
      }
      if (e.length !== 1) {
        silent.push(id);
        continue;
      }
      if (e[0]!.applied) {
        count.applied++;
        if (JSON.stringify(r.raw) === raw0) failures.push(`${id}: applied but the raw theme did not change`);
        continue;
      }
      const pin = (r.pins ?? []).filter((x) => x.path === p && x.cell === cell);
      if (pin.length > 0 && e[0]!.raw.endsWith(".scale")) scalePins.push(id);
      if (pin.length === 0) {
        // a warning: the raw theme is the profile's, and the message says why and what to write
        count.warning++;
        const w = notes(r).filter((m) => m.path === e[0]!.raw);
        if (JSON.stringify(r.raw) !== raw0 || w.length !== 1 || w[0]!.level !== "warning" || !/ by hand/.test(w[0]!.fix ?? "")) failures.push(`${id}: not kept without a clear warning`);
        const why = /not kept: (.*?)(?:[(;,.]| To keep)/.exec(w[0]?.fix ?? "")?.[1]?.trim() ?? "?";
        reasons[why] = (reasons[why] ?? 0) + 1;
        continue;
      }
      count.pinned++;
      // the pinned theme builds, and the model differs from the import's only in the edited cell and in what reads it
      const after = await viewOf(r.raw as R);
      const readers = new Set([p]);
      for (let grew = true; grew; ) {
        grew = false;
        for (const [q, v] of [...was, ...after]) if (!readers.has(q) && v.reads.some((x) => readers.has(x))) {
          readers.add(q);
          grew = true;
        }
      }
      const moved = [...new Set([...was.keys(), ...after.keys()])].filter((q) => !readers.has(q) && JSON.stringify([...(was.get(q)?.cells ?? [])]) !== JSON.stringify([...(after.get(q)?.cells ?? [])]));
      if (moved.length > 0) failures.push(`${id}: moved ${moved.slice(0, 3).join(", ")}`);
      const x = was.get(p)!.cells;
      const y = after.get(p)!.cells;
      const mine = (k: string): boolean => (cell === "default" ? k === "default" || !k.slice(3).split(",").some((part) => (written.get(p) ?? []).includes(part)) : k.slice(3).split(",").includes(cell));
      const stray = [...new Set([...x.keys(), ...y.keys()])].filter((k) => !mine(k) && !sameShown(x.get(k) ?? x.get("default"), y.get(k) ?? y.get("default")));
      if (stray.length > 0) failures.push(`${id}: other cells of the token moved: ${stray.join(", ")}`);
      if (![...new Set([...x.keys(), ...y.keys()])].some((k) => !sameShown(x.get(k) ?? x.get("default"), y.get(k) ?? y.get("default")))) failures.push(`${id}: the edited token did not change`);
      // every unpin, in order, gives the import back: its model and its export
      let undone = r.raw as R;
      for (const q of r.pins!) undone = undoSentence(undone, q.unpin);
      let reversed = r.raw as R;
      for (const q of [...r.pins!].reverse()) reversed = undoSentence(reversed, q.unpin);
      if (JSON.stringify(reversed) !== JSON.stringify(undone)) failures.push(`${id}: unpin in reverse order gives another raw theme`);
      if (JSON.stringify(undone) !== raw0) {
        const m = await viewOf(undone);
        if (JSON.stringify([...m].map(([k, v]) => [k, [...v.cells]])) !== JSON.stringify([...was].map(([k, v]) => [k, [...v.cells]]))) failures.push(`${id}: unpin did not restore the model`);
        else if (JSON.stringify(await exported(undone)) !== JSON.stringify(files)) failures.push(`${id}: unpin did not restore the export`);
      }
    }
    expect(silent).toEqual([]);
    expect(failures).toEqual([]);
    expect(count.pinned).toBeGreaterThan(100);
    expect(count.plain).toBeGreaterThan(10);
    // what is not kept: only the ladder's own step (it would re-anchor the ladder); a scale's step is pinned by `scale.at` (M1.T7.S16)
    expect(Object.keys(reasons).sort()).toEqual(["it re-anchors the ladder"]);
    // the worked example's 13 scale cells (fontSize, spacing, ...) are each pinned in `scale.at`, none is a warning
    expect(scalePins).toHaveLength(13);
  }, 300_000);
});

describe("a child theme", () => {
  it("an edited token is reported and not applied, and is pinned into `own` when the parent can be read; an unedited export is still { extends, ...own }", async () => {
    const parent = JSON.parse(JSON.stringify(await load("theme", "theme.ts"))) as R;
    const child = { extends: "@acme/system/raw", colors: { accent: { palette: "blue" } } };
    const options = { load: async (t: { name: string }) => (t.name === "@acme/system/raw" ? parent : undefined) };
    const r = await build(child, { prefix: "df", adapters: [{ use: "dtcg", profile: true }] } as never, { adapters: { dtcg }, ...options } as never);
    const files = Object.fromEntries(Object.entries(r.outputs["dtcg"] as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
    const edit = (doc: (name: string) => R): void => {
      at(doc("base.tokens.json"), "colors.neutral.200")["$value"] = colour([0.5, 0.5, 0.5]); // a made token
      at(doc("base.tokens.json"), "layout.sizes.control-md")["$value"] = { value: 44, unit: "px" }; // a plain token: the child imports from `own`, so it is not applied
    };
    const out = await importEdited(files, edit, options);
    expect(out.edits?.map((e) => [e.path, e.cell, e.applied])).toEqual([
      ["colors.neutral.200", "default", false],
      ["layout.sizes.control-md", "default", false],
    ]);
    expect(reported(out).map((m) => m.code)).toEqual(["import.pinned", "import.pinned"]);
    expect(out.raw).toEqual({ extends: "@acme/system/raw", colors: { accent: { palette: "blue" }, neutral: { ladder: { at: { 200: "#808080" } } } }, layout: { sizes: { "control-md": 44 } } });
    const built = await build(out.raw, { prefix: "df", adapters: [] } as never, options as never);
    expect(built.messages.filter((m) => m.level === "error")).toEqual([]); // the pinned child builds
    // without a way to read the parent a pin cannot be checked: both stay warnings, and the raw theme is { extends, ...own }
    const blind = await importEdited(files, edit);
    expect(reported(blind).map((m) => m.code)).toEqual(["import.edit-unapplied", "import.edit-unapplied"]);
    expect(notes(blind).map((m) => m.fix).every((f) => (f ?? "").includes("base.tokens.json") && (f ?? "").includes("options.load"))).toBe(true);
    expect(JSON.stringify(blind.raw)).toBe(JSON.stringify(child));
    expect(JSON.stringify((await fromDTCG({ files })).raw)).toBe(JSON.stringify(child));
    expect((await fromDTCG({ files })).edits).toBeUndefined();
  });
});
