// M1.T7.S5 (steps 211a, 211a-fix): an edited cell is detected and reported (ADR 0009 decision 3): `import.edited`, one per cell, with the token path, the raw path, the cell, the old and the new value.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const exported = async (theme: R, extra: R = {}, options: R = {}): Promise<Record<string, string>> => {
  const r = await build(theme, { prefix: "df", adapters: ["dtcg"], ...extra } as never, { adapters: { dtcg }, ...options } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return Object.fromEntries(Object.entries((r.outputs["dtcg"] ?? {}) as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
};
/** The token at a DTCG path of a parsed token file (a `$root` is the path's last key). */
const at = (doc: R, path: string): R => path.split(".").reduce<R>((o, k) => o[k] as R, doc);
/** Every token of a parsed file: `[path, token]`, a `$root` token at its group's path. */
const tokensOf = (doc: R, prefix = ""): [string, R][] =>
  Object.entries(doc).flatMap(([k, v]) => (typeof v !== "object" || v === null || Array.isArray(v) || (k.startsWith("$") && k !== "$root") ? [] : "$value" in v ? [[`${prefix}${k === "$root" ? "" : k}`.replace(/\.$/, ""), v as R] as [string, R]] : tokensOf(v as R, `${prefix}${k}.`)));
const importFiles = (docs: Record<string, R>, extra: R = {}) => fromDTCG({ files: Object.fromEntries(Object.entries(docs).map(([k, v]) => [k, JSON.stringify(v)])), ...extra });
/** Parses the files, lets `edit` change them, and imports them; the files stay as text for the importer. */
const importEdited = (files: Record<string, string>, edit: (doc: (name: string) => R) => void) => {
  const docs = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v) as R]));
  edit((name) => docs[name]!);
  return importFiles(docs);
};
const h2 = (c: number): string => Math.round(c * 255).toString(16).padStart(2, "0");
const colour = (components: number[], alpha = 1): R => ({ colorSpace: "srgb", components, alpha, hex: `#${components.map(h2).join("")}` });
const notes = (r: ReturnType<typeof fromDTCG>, code = "import.edited") => r.messages.filter((m) => m.code === code);

describe("no edit: a tool that re-serialises pins nothing", () => {
  it("colours re-serialised (hex upper-cased or dropped, components rounded to 3 places, alpha 1 dropped), lengths nudged, keys reordered", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const r = importEdited(files, (doc) => {
      for (const name of Object.keys(files)) {
        if (name === "resolver.json") continue;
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
    const r = fromDTCG({ files: await exported(await load("theme", "theme.ts")) });
    expect(r.edits).toBeUndefined();
    expect(r.messages).toEqual([]);
  });
});

describe("an edited cell, one per kind in the worked example's export", () => {
  it("a ladder step at default, a derived colour, a cell in theme=dark, the oklch seed, a plain colour", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const r = importEdited(files, (doc) => {
      at(doc("tokens.json"), "colors.neutral.200")["$value"] = colour([0.5, 0.5, 0.5]); // a ladder step
      at(doc("tokens.json"), "colors.accent.on")["$value"] = colour([1, 1, 1]); // a derived colour
      at(doc("tokens.json"), "colors.neutral.$root")["$value"] = colour([0.6, 0.3961, 0.4196]); // the `oklch(...)` seed, the group's `raw`
      at(doc("theme.dark.json"), "colors.border")["$value"] = colour([0.1, 0.2, 0.3]); // an alias cell in theme=dark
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
    expect(dark.file).toBe("theme.dark.json");
    const ms = notes(r);
    expect(ms.map((m) => [m.level, m.path])).toEqual(r.edits!.map((e) => ["warning", e.raw]));
    expect(ms[3]!.problem).toBe("theme=dark: {colors.neutral.700} → #1a334d");
    expect(ms[0]!.problem).toMatch(/^default: #[0-9a-f]{6} → #808080$/);
    expect(ms[3]!.fix).toContain("theme.dark.json");
    expect(ms[3]!.fix).toContain("colors.border.modes.theme.dark");
    expect(notes(r, "import.edits")[0]!.problem).toBe("4 edits found: 0 applied, 4 not applied");
  });

  it("a plain token's edit is applied and listed", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const before = fromDTCG({ files }).raw;
    const r = importEdited(files, (doc) => (at(doc("tokens.json"), "layout.sizes.control-md")["$value"] = { value: 44, unit: "px" }));
    expect(r.edits).toEqual([{ path: "layout.sizes.control-md", raw: "layout.sizes.control-md", cell: "default", old: { value: 40, unit: "px" }, new: { value: 44, unit: "px" }, file: "tokens.json", applied: true, readable: true }]);
    expect(notes(r)[0]).toMatchObject({ level: "note", problem: "default: 40px → 44px" });
    expect(notes(r, "import.edits")[0]!.problem).toBe("1 edit found: 1 applied, 0 not applied");
    expect(JSON.stringify(r.raw)).not.toBe(JSON.stringify(before));
  });

  it("a ladder step in a theme=dark cell", async () => {
    const t: R = { format: 2, modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } }, colors: { brand: { ladder: "#6d28d9", modes: { theme: { dark: "#a78bfa" } } } } };
    const files = await exported(t);
    expect(Object.keys(files)).toContain("theme.dark.json");
    const r = importEdited(files, (doc) => (at(doc("theme.dark.json"), "colors.brand.600")["$value"] = colour([0.2, 0.2, 0.2])));
    expect(r.edits?.map((e) => [e.path, e.cell, e.applied])).toEqual([["colors.brand.600", "theme=dark", false]]);
  });

  const small = (): R => ({ format: 2, colors: { pop: "oklch(60% 0.2 30)" }, layout: { sizes: { pad: "12px" } }, animation: { duration: { fast: "100ms" } } });
  it('a "12px" length, a standalone oklch literal, a duration by 1 ms (reported) and by 0.2 ms (not)', async () => {
    const files = await exported(small());
    const pad = importEdited(files, (doc) => (at(doc("tokens.json"), "layout.sizes.pad")["$value"] = { value: 14, unit: "px" }));
    expect(pad.edits).toMatchObject([{ path: "layout.sizes.pad", cell: "default", old: { value: 12, unit: "px" }, new: { value: 14, unit: "px" }, applied: false }]);
    expect(notes(pad)[0]!.problem).toBe("default: 12px → 14px");
    const pop = importEdited(files, (doc) => (at(doc("tokens.json"), "colors.pop")["$value"] = colour([0.1, 0.9, 0.1])));
    expect(pop.edits?.map((e) => [e.path, e.applied])).toEqual([["colors.pop", false]]);
    const one = importEdited(files, (doc) => (at(doc("tokens.json"), "animation.duration.fast")["$value"] = { value: 101, unit: "ms" }));
    expect(one.edits?.map((e) => e.path)).toEqual(["animation.duration.fast"]);
    const tiny = importEdited(files, (doc) => (at(doc("tokens.json"), "animation.duration.fast")["$value"] = { value: 100.2, unit: "ms" }));
    expect(tiny.edits).toBeUndefined();
    // the same length as a string, and in rem: not edits (rem is one grouped note)
    const str = importEdited(files, (doc) => (at(doc("tokens.json"), "layout.sizes.pad")["$value"] = "12px"));
    expect(str.edits).toBeUndefined();
    const rem = importEdited(files, (doc) => (at(doc("tokens.json"), "layout.sizes.pad")["$value"] = { value: 0.75, unit: "rem" }));
    expect(rem.edits).toBeUndefined();
    expect(notes(rem, "import.unit-changed")).toHaveLength(1);
  });

  it("a cell of a single-mode context file is told by its `<mode>=<context>` key", async () => {
    const t: R = { format: 2, modes: { size: ["md", "sm"] }, layout: { sizes: { control: { base: { ref: "layout.sizes.hi" }, modes: { size: { sm: { ref: "layout.sizes.lo" } } } }, hi: 40, lo: 32 } } };
    const files = await exported(t);
    const r = importEdited(files, (doc) => (at(doc("size.sm.json"), "layout.sizes.control")["$value"] = { value: 30, unit: "px" }));
    expect(r.edits).toMatchObject([{ path: "layout.sizes.control", cell: "size=sm", old: "{layout.sizes.lo}", new: { value: 30, unit: "px" } }]);
  });
});

describe("what a tool may do to the values without editing them", () => {
  it("inlining every alias to its value is no edit, one grouped note", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const docs = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v) as R]));
    const base = new Map(tokensOf(docs["tokens.json"]!));
    const valueIn = (file: string, path: string): unknown => (file === "tokens.json" ? undefined : new Map(tokensOf(docs[file]!)).get(path)?.["$value"]) ?? base.get(path)?.["$value"];
    const resolve = (file: string, v: unknown, d = 0): unknown => (typeof v === "string" && v.startsWith("{") && d < 20 ? resolve(file, valueIn(file, v.slice(1, -1).replace(/\.\$root$/, "")), d + 1) : v);
    let n = 0;
    for (const [file, doc] of Object.entries(docs)) {
      if (file === "resolver.json") continue;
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
    const r = importFiles(docs);
    expect(r.edits).toBeUndefined();
    expect(notes(r, "import.alias-inlined")).toHaveLength(1);
    expect(notes(r, "import.edited")).toEqual([]);
  });
  it("an alias changed to another alias, or to a different value, is an edit; alias spelling is not", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const same = importEdited(files, (doc) => (at(doc("theme.dark.json"), "colors.border")["$value"] = "{ colors.neutral.700 }"));
    expect(same.edits).toBeUndefined();
    const other = importEdited(files, (doc) => (at(doc("theme.dark.json"), "colors.border")["$value"] = "{colors.neutral.600}"));
    expect(other.edits).toMatchObject([{ path: "colors.border", cell: "theme=dark", new: "{colors.neutral.600}" }]);
    const lit = importEdited(files, (doc) => (at(doc("theme.dark.json"), "colors.border")["$value"] = colour([0.1, 0.2, 0.3])));
    expect(lit.edits).toHaveLength(1);
  });
  it("other notations of the same colour (hex string, display-p3) are no edit; a hex-only edit is one, and what the main import reads", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const t = JSON.parse(files["tokens.json"]!) as R;
    const w = at(t, "colors.neutral.200")["$value"] as R;
    expect(importEdited(files, (doc) => (at(doc("tokens.json"), "colors.neutral.200")["$value"] = String(w["hex"]).toUpperCase())).edits).toBeUndefined();
    expect(importEdited(files, (doc) => (at(doc("tokens.json"), "colors.neutral.200")["$value"] = { ...w, hex: "#ff0000" })).edits).toHaveLength(1); // hex wins, as on a plain token
  });
  it("a `$type` set on a group, not on the tokens, is read", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const r = importEdited(files, (doc) => {
      const d = doc("tokens.json");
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
    const r = importEdited(files, (doc) => ((doc("theme.dark.json")["colors"] as R)["accent"]["on"] = { $type: "color", $value: colour([1, 1, 1]) }));
    expect(r.edits).toMatchObject([{ path: "colors.accent.on", cell: "theme=dark", old: undefined, applied: false }]);
    expect(notes(r)[0]!.problem).toBe("theme=dark: (none) → #ffffff");
  });
  it("a context the tool renamed is a warning, not a pile of added cells", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const docs = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v) as R]));
    const mods = docs["resolver.json"]!["modifiers"] as R;
    mods["theme"]["contexts"]["Dark"] = mods["theme"]["contexts"]["dark"];
    delete mods["theme"]["contexts"]["dark"];
    const r = importFiles(docs);
    expect(r.edits).toBeUndefined();
    expect(notes(r, "import.context-unmatched")).toMatchObject([{ level: "warning", path: "modifiers.theme.contexts.Dark" }]);
  });
  it("an unreadable new value is an edit that is not readable, a warning, and never applied", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const r = importEdited(files, (doc) => {
      at(doc("tokens.json"), "colors.neutral.200")["$value"] = "banana";
      at(doc("tokens.json"), "layout.sizes.control-md")["$value"] = "wide";
    });
    expect(r.edits?.map((e) => [e.path, e.readable, e.applied])).toEqual([
      ["colors.neutral.200", false, false],
      ["layout.sizes.control-md", false, false],
    ]);
    expect(notes(r).map((m) => m.level)).toEqual(["warning", "warning"]);
    expect(notes(r)[0]!.problem).toMatch(/→ banana \(unreadable\)$/);
  });
  it("a token or a cell the files lost is one grouped note, and comes back from the profile", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const before = fromDTCG({ files }).raw;
    const r = importEdited(files, (doc) => {
      delete (doc("tokens.json")["colors"] as R)["border"]; // gone from the base, its dark cell stays
      delete (doc("theme.dark.json")["colors"] as R)["focus"]; // gone from the dark file only
    });
    expect(notes(r, "import.deleted")).toHaveLength(1);
    expect(notes(r, "import.deleted")[0]!.problem).toContain("colors.border (default)");
    expect(notes(r, "import.deleted")[0]!.problem).toContain("colors.focus (theme=dark)");
    expect(r.edits).toBeUndefined();
    // a cell lost from a context file only comes back from the profile
    const dark = importEdited(files, (doc) => delete (doc("theme.dark.json")["colors"] as R)["focus"]);
    expect(dark.raw).toEqual(before);
    expect(notes(dark, "import.deleted")).toHaveLength(1);
  });
  it("a file listed twice reports a cell once", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const docs = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v) as R]));
    const mods = docs["resolver.json"]!["modifiers"] as R;
    mods["theme"]["contexts"]["dark"].push({ $ref: "theme.dark.json" });
    at(docs["theme.dark.json"]!, "colors.border")["$value"] = colour([0.1, 0.2, 0.3]);
    expect(importFiles(docs).edits).toHaveLength(1);
  });
});

describe("every cell of the worked example is reported or applied", () => {
  it("each cell set to a new literal of its type: a plain token's is applied and listed, any other is listed and not applied; none is silent", async () => {
    const files = await exported(await load("theme", "theme.ts"));
    const raw0 = JSON.stringify(fromDTCG({ files }).raw);
    const lit: R = { color: colour([0.123, 0.9, 0.321]), dimension: { value: 77, unit: "px" }, number: 0.77, fontWeight: 777, duration: { value: 777, unit: "ms" }, cubicBezier: [0.7, 0.7, 0.7, 0.7], fontFamily: ["Zzz"] };
    const cells: [string, string, string][] = [];
    for (const [name, text] of Object.entries(files)) if (name !== "resolver.json") for (const [p, t] of tokensOf(JSON.parse(text) as R)) cells.push([name, p, String(t["$type"])]);
    expect(cells.length).toBeGreaterThan(150);
    const silent: string[] = [];
    let listed = 0;
    let applied = 0;
    for (const [name, p, type] of cells) {
      if (!(type in lit)) continue;
      const cell = name === "tokens.json" ? "default" : name.replace(/\.json$/, "").replace(".", "=");
      const r = importEdited(files, (doc) => {
        for (const [q, t] of tokensOf(doc(name))) if (q === p) t["$value"] = lit[type];
      });
      const e = (r.edits ?? []).filter((x) => x.path === p && x.cell === cell);
      if (e.length !== 1) {
        silent.push(`${name}:${p}`);
        continue;
      }
      listed++;
      const changed = JSON.stringify(r.raw) !== raw0;
      if (e[0]!.applied) applied++;
      expect(changed, `${name}:${p}`).toBe(e[0]!.applied);
    }
    expect(silent).toEqual([]);
    expect(listed).toBeGreaterThan(100);
    expect(applied).toBeGreaterThan(10);
    expect(applied).toBeLessThan(listed);
  });
});

describe("a child theme", () => {
  it("an edited token is reported and not applied, and the raw theme is still { extends, ...own }", async () => {
    const parent = JSON.parse(JSON.stringify(await load("theme", "theme.ts"))) as R;
    const child = { extends: "@acme/system/raw", colors: { accent: { palette: "blue" } } };
    const r = await build(child, { prefix: "df", adapters: ["dtcg"] } as never, { adapters: { dtcg }, load: async (t: { name: string }) => (t.name === "@acme/system/raw" ? parent : undefined) } as never);
    const files = Object.fromEntries(Object.entries(r.outputs["dtcg"] as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
    const out = importEdited(files, (doc) => {
      at(doc("tokens.json"), "colors.neutral.200")["$value"] = colour([0.5, 0.5, 0.5]); // a made token
      at(doc("tokens.json"), "layout.sizes.control-md")["$value"] = { value: 44, unit: "px" }; // a plain token: the child imports from `own`, so it is not applied
    });
    expect(out.edits?.map((e) => [e.path, e.cell, e.applied])).toEqual([
      ["colors.neutral.200", "default", false],
      ["layout.sizes.control-md", "default", false],
    ]);
    expect(notes(out).map((m) => m.level)).toEqual(["warning", "warning"]);
    expect(JSON.stringify(out.raw)).toBe(JSON.stringify(child));
    expect(fromDTCG({ files }).edits).toBeUndefined();
  });
});
