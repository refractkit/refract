// Step 235 (M2.9.T1.S6): `{ use: "dtcg", for: "figma" }`, the files Figma's variables import takes: the worked example against its golden, what every file of a collection holds, the units, the values against the plain export, what is left out and said, and the config.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { dtcg } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const FIGMA = { use: "dtcg", for: "figma" };
const run = async (theme: R, adapters: unknown[] = [FIGMA], config: R = {}) => {
  const r = await build(theme, { prefix: "df", adapters, ...config } as never, { adapters: { dtcg } } as never);
  const files = Object.fromEntries(Object.entries((r.outputs["figma"] ?? {}) as Record<string, string>).map(([f, c]) => [f.replace(/^figma\//, ""), c]));
  const json = (f: string): R => JSON.parse(files[f] ?? "null") as R;
  const message = (code: string): string => r.messages.find((m) => m.code === code)?.problem ?? "";
  return { r, files, json, message, names: Object.keys(files) };
};
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
/** Every token of a token file as `path -> token`, a `$root` token at its group's path, its group's `$type` given to it. */
const tokensOf = (doc: R, prefix = "", inherited: unknown = doc["$type"]): Record<string, R> =>
  Object.fromEntries(Object.entries(doc).flatMap(([k, v]) => (k.startsWith("$") && k !== "$root" ? [] : "$value" in v ? [[`${prefix}${k === "$root" ? "" : k}`.replace(/\.$/, ""), { $type: inherited, ...v }]] : Object.entries(tokensOf(v, `${prefix}${k}.`, v["$type"] ?? inherited)))));
const units = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap(units) : typeof v === "object" && v !== null ? Object.entries(v).flatMap(([k, x]) => (k === "unit" ? [x as string] : units(x))) : []);

const theme = (extra: R = {}): R => ({
  format: 2,
  modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } }, tone: ["calm", "loud"] },
  colors: {
    white: "#ffffff",
    ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
    accent: { base: "#336699", modes: { tone: { loud: "#ff0000" } } },
    both: { base: "#000000", modes: { theme: { dark: { base: "#222222", modes: { tone: { loud: "#444444" } } } }, tone: { loud: "#333333" } } },
    link: { ref: "colors.ink" },
    pop: { ref: "colors.accent" },
    brand: "#6d28d9",
    out: { var: "--brand" },
    paper: { ref: "colors.white" },
  },
  layout: { spacing: { unit: "rem", base: "1rem", sm: "0.5rem" }, sizes: { base: "10px", wide: "50%", tall: "2em" } },
  typography: { fontFamily: { base: "'Inter Var', sans-serif", mono: "monospace, ui-monospace" }, fontWeight: { base: "bold", mid: 500 }, lineHeight: { base: 1.5 }, textTransform: { base: "uppercase" } },
  animation: { duration: { base: 200 }, easing: { base: "linear" } },
  effects: { zIndex: { base: 10 }, opacity: { base: 0.5 } },
  ...extra,
});

describe("the worked example", () => {
  it("prints the golden: a folder per collection, a file per mode, byte for byte", async () => {
    const { r, files, names } = await run(await worked());
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const expected = readdirSync(golden("expected", "figma"), { recursive: true }).map(String).filter((f) => f.endsWith(".json")).sort();
    expect([...names].sort()).toEqual(expected);
    expect(names).toEqual(["theme/light.tokens.json", "theme/dark.tokens.json", "size/sm.tokens.json", "size/md.tokens.json", "size/lg.tokens.json"]);
    for (const f of expected) expect(files[f], f).toBe(readFileSync(golden("expected", "figma", f), "utf8"));
  });

  it("every file of a collection has the same paths with the same types, and no unit but px and s", async () => {
    for (const t of [await worked(), theme()]) {
      const { names, json } = await run(t);
      const shape = (f: string) => Object.entries(tokensOf(json(f))).map(([p, x]) => `${p}:${x["$type"]}`);
      for (const f of names) {
        const first = names.find((x) => x.split("/")[0] === f.split("/")[0])!;
        expect(shape(f), f).toEqual(shape(first));
        for (const u of units(json(f))) expect(["px", "s"]).toContain(u);
        for (const t of Object.values(tokensOf(json(f)))) {
          expect(["color", "dimension", "duration", "fontFamily", "number", "string"]).toContain(t["$type"]);
          if (t["$type"] === "fontFamily" && !String(t["$value"]).startsWith("{")) expect(typeof t["$value"]).toBe("string");
        }
      }
    }
  });

  it("holds at each mode the values of the plain export, the units converted", async () => {
    const t = await worked();
    const { r, names, json } = await run(t, [FIGMA, "dtcg"]);
    const plain = (f: string): Record<string, R> => tokensOf(JSON.parse((r.outputs["dtcg"] as Record<string, string>)[`dtcg/${f}`] ?? (r.outputs["dtcg"] as Record<string, string>)[f]!));
    const weights: Record<string, number> = { normal: 400, bold: 700 };
    const converted = (x: R): unknown => {
      const v = x["$value"];
      if (x["$type"] === "dimension") return { value: v.unit === "rem" ? v.value * 16 : v.value, unit: "px" };
      if (x["$type"] === "duration") return { value: v.value / 1000, unit: "s" };
      if (x["$type"] === "fontFamily") return v.find((n: string) => !["sans-serif", "system-ui", "ui-sans-serif", "monospace", "ui-monospace"].includes(n)) ?? v[0];
      return x["$type"] === "fontWeight" && typeof v === "string" ? weights[v] : v;
    };
    const resolve = (set: Record<string, R>, path: string): unknown => {
      const v = set[path]!["$value"];
      return typeof v === "string" && v.startsWith("{") ? resolve(set, v.slice(1, -1).replace(/\.\$root$/, "")) : converted(set[path]!);
    };
    const figmaValue = (set: Record<string, R>, path: string): unknown => {
      const v = set[path]!["$value"];
      return typeof v === "string" && v.startsWith("{") ? figmaValue(set, v.slice(1, -1).replace(/\.\$root$/, "")) : v;
    };
    let compared = 0;
    for (const f of names) {
      const [collection, file] = f.split("/") as [string, string];
      const value = file.replace(".tokens.json", "");
      const override = existsSync(golden("expected", "dtcg", `${collection}.${value}.tokens.json`)) ? plain(`${collection}.${value}.tokens.json`) : {};
      const set = { ...plain("base.tokens.json"), ...override };
      const mine = tokensOf(json(f));
      for (const path of Object.keys(mine)) {
        expect(figmaValue(mine, path), `${f} ${path}`).toEqual(resolve(set, path));
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(200);
  });

  it("names every token that is in no file", async () => {
    for (const t of [await worked(), theme()]) {
      const { r, names, json, message } = await run(t);
      const held = new Set(names.flatMap((f) => Object.keys(tokensOf(json(f)))));
      const said = message("dtcg.figma-left-out");
      const missing = r.model!.tokens.map((x) => x.path).filter((p) => !held.has(p));
      for (const p of missing) expect(said, p).toMatch(new RegExp(`[ ]${p.replace(/\./g, "\\.")}(?![\\w.-])`));
    }
  });
});

describe("the values", () => {
  it("are in Figma's shapes: px by the root size, s, one family, a weight as a number, strings and whole numbers", async () => {
    const { json, message } = await run(theme({ rootSize: 20 }));
    const t = tokensOf(json("theme/light.tokens.json"));
    expect(t["layout.spacing"]!["$value"]).toEqual({ value: 20, unit: "px" });
    expect(t["layout.spacing.sm"]!["$value"]).toEqual({ value: 10, unit: "px" });
    expect(t["animation.duration"]).toMatchObject({ $type: "duration", $value: { value: 0.2, unit: "s" } });
    expect(t["typography.fontFamily"]!["$value"]).toBe("Inter Var");
    expect(t["typography.fontFamily.mono"]!["$value"]).toBe("monospace"); // every name is generic: the first
    expect(t["typography.fontWeight"]).toMatchObject({ $type: "number", $value: 700 });
    expect(t["typography.fontWeight.mid"]!["$value"]).toBe(500);
    expect(t["typography.lineHeight"]).toMatchObject({ $type: "number", $value: 1.5 });
    expect(t["typography.textTransform"]).toMatchObject({ $type: "string", $value: "uppercase" });
    expect(t["effects.zIndex"]).toMatchObject({ $type: "number", $value: 10 });
    expect(t["colors.ink"]!["$value"]).not.toHaveProperty("alpha");
    expect(message("dtcg.figma-font")).toContain('typography.fontFamily keeps "Inter Var" of Inter Var, sans-serif');
    const left = message("dtcg.figma-left-out");
    expect(left).toContain("length in a unit with no px (em, %): layout.sizes.wide, layout.sizes.tall");
    expect(left).toContain("color read from a CSS variable: colors.out");
    expect(left).toContain("easing: animation.easing");
  });

  it("keep an alias to a token of the same file, and write the value otherwise", async () => {
    const { json, message } = await run(theme());
    const main = tokensOf(json("theme/dark.tokens.json"));
    expect(main["colors.link"]!["$value"]).toBe("{colors.ink}");
    expect(main["colors.paper"]!["$value"]).toBe("{colors.white}");
    const tone = tokensOf(json("tone/loud.tokens.json"));
    expect(Object.keys(tone)).toEqual(["colors.accent", "colors.pop"]); // what tone alone changes, an alias of it with it
    expect(tone["colors.pop"]!["$value"]).toBe("{colors.accent}");
    expect(message("dtcg.figma-alias")).toBe("");
    const other = await run(theme({ colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, tint: { base: { ref: "colors.ink" }, modes: { tone: { loud: "#ff0000" } } }, plain: "#000000", dim: { base: { ref: "colors.plain" }, modes: { tone: { loud: "#ffffff" } } } } }));
    expect(tokensOf(other.json("tone/loud.tokens.json"))["colors.dim"]!["$value"]).toMatchObject({ hex: "#ffffff" });
    expect(tokensOf(other.json("tone/calm.tokens.json"))["colors.dim"]!["$value"]).toMatchObject({ hex: "#000000" });
    expect(other.message("dtcg.figma-alias")).toContain("colors.dim (reads colors.plain)");
  });

  it("put a token two modes change in the first one's collection, and name the mode it does not show", async () => {
    const { json, names, message } = await run(theme());
    expect(names).toEqual(["theme/light.tokens.json", "theme/dark.tokens.json", "tone/calm.tokens.json", "tone/loud.tokens.json"]);
    expect(tokensOf(json("theme/dark.tokens.json"))["colors.both"]!["$value"]).toMatchObject({ hex: "#222222" });
    expect(tokensOf(json("tone/loud.tokens.json"))["colors.both"]).toBeUndefined();
    expect(message("dtcg.figma-two-modes")).toContain("tone is not shown (the collection is theme) for colors.both");
  });

  it("make one default file for a theme with no mode that changes a token", async () => {
    const { names } = await run({ format: 2, colors: { ink: "#111111" } });
    expect(names).toEqual(["tokens/default.tokens.json"]);
  });

  it("say once that a value per width is not shown", async () => {
    const { message } = await run({ format: 2, layout: { spacing: { base: 4, page: { base: 8, when: [{ if: { at: "lg" }, value: 16 }] } } } });
    expect(message("dtcg.figma-width")).toContain("layout.spacing.page");
  });

  it("leave islands out and say so; a brand is a mode like the others", async () => {
    const root = { format: 2, colors: { ink: "#111111", other: "#222222" } };
    const child = (ink: string) => ({ extends: root, colors: { ink } });
    const { names, json, message } = await run(root, [FIGMA], { themes: [{ name: "x", theme: root }, { name: "sea", route: "island", theme: child("#0000ff") }, { name: "leaf", route: "mode", theme: child("#00ff00") }] });
    expect(names).toEqual(["brand/default.tokens.json", "brand/leaf.tokens.json"]);
    expect(tokensOf(json("brand/leaf.tokens.json"))["colors.ink"]!["$value"]).toMatchObject({ hex: "#00ff00" });
    expect(message("dtcg.figma-islands")).toContain("the island sea is not in the Figma files");
  });
});

describe("the instance", () => {
  it("is named and placed `figma` beside the plain one, whichever is first; a name moves it", async () => {
    const t = { format: 2, colors: { ink: "#111111" } };
    for (const adapters of [["dtcg", FIGMA], [FIGMA, "dtcg"]]) {
      const { r, names } = await run(t, adapters);
      expect(names).toEqual(["tokens/default.tokens.json"]);
      expect(Object.keys(r.outputs).sort()).toEqual(["dtcg", "figma"]);
    }
    const named = await run(t, ["dtcg", { ...FIGMA, name: "design" }]);
    expect(Object.keys(named.r.outputs).sort()).toEqual(["design", "dtcg"]);
  });

  it("refuses another value of `for`, and a profile or `partial` beside it, each with a fix", async () => {
    const t = { format: 2, colors: { ink: "#111111" } };
    const errors = async (adapter: R) => (await run(t, [adapter])).r.messages.filter((m) => m.level === "error");
    const sketch = await errors({ use: "dtcg", for: "sketch" });
    expect(sketch[0]!.fix).toContain('for: "figma"');
    for (const key of ["profile", "partial"]) {
      const e = await errors({ ...FIGMA, [key]: true });
      expect(e.map((m) => [m.code, m.problem])).toEqual([["config.adapter-option", `for: "figma" takes no ${key}`]]);
      expect(e[0]!.fix).toContain("second dtcg instance");
    }
    expect(await errors({ ...FIGMA, profile: false })).toEqual([]);
  });
});

describe("through the CLI", () => {
  const here = new URL("..", import.meta.url).pathname;
  const dir = mkdtempSync(join(tmpdir(), "dtcg-figma-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  it("build and `refract export dtcg` write refract/figma/", () => {
    mkdirSync(join(dir, "node_modules/@refractkit"), { recursive: true });
    symlinkSync(join(here, "../refract"), join(dir, "node_modules/@refractkit/core"), "dir");
    symlinkSync(here, join(dir, "node_modules/@refractkit/dtcg"), "dir");
    writeFileSync(join(dir, "package.json"), '{ "name": "acme", "private": true, "type": "module" }');
    writeFileSync(join(dir, "theme.json"), JSON.stringify({ format: 2, colors: { ink: "#111111" } }));
    writeFileSync(join(dir, "refract.config.ts"), 'export default { adapters: [{ use: "dtcg", for: "figma" }] };\n');
    for (const args of [["build"], ["export", "dtcg"]]) {
      rmSync(join(dir, "refract"), { recursive: true, force: true });
      const done = spawnSync(process.execPath, [join(here, "../refract/dist/cli/bin.cjs"), ...args], { cwd: dir, encoding: "utf8" });
      expect(done.status, done.stdout + done.stderr).toBe(0);
      expect(existsSync(join(dir, "refract/figma/tokens/default.tokens.json")), args.join(" ")).toBe(true);
    }
  });
});

describe("a mode named island", () => {
  it("does not print an island's file for a value of the same name", async () => {
    const root = { format: 2, modes: { island: ["calm", "sea"] }, colors: { ink: { base: "#111111", modes: { island: { sea: "#222222" } } } } };
    const r = await build(root, { prefix: "df", adapters: ["dtcg"], themes: [{ name: "x", theme: root }, { name: "sea", route: "island", theme: { extends: root, colors: { ink: "#333333" } } }] } as never, { adapters: { dtcg } } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const files = r.outputs["dtcg"] as Record<string, string>;
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["dtcg/island_mode.sea.tokens.json", "dtcg/island.sea.tokens.json"]));
    const resolver = JSON.parse(files["dtcg/theme.resolver.json"]!) as R;
    expect(resolver["modifiers"]["island"]["contexts"]["sea"]).toEqual([{ $ref: "island_mode.sea.tokens.json" }]);
    expect(resolver["sets"]["island.sea"]["sources"]).toEqual([{ $ref: "island.sea.tokens.json" }]);
  });
});
