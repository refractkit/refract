// Steps 129a/129b (M1.T4.S9): the derivation data the css adapter writes (the `data` of `derivations.js`, 129b; `derivations.json` while it was part 1) against the golden's `derivations.json` (M1.T0.S10), which theme-fixtures checks against the golden `theme.css`, declaration by declaration.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { cellIn, textIn } from "../src/printed-data.ts";
import { RETHEME_BRANDS_WIDTHS_SOURCE } from "../src/retheme-source.ts";
import { BRANDS, FIXTURES } from "./retheme-fixtures.ts";
import { loadModule } from "./load-module.ts";
import { declared, textAt, textsOf } from "@theme-registry/theme-fixtures/token-text";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
const blue = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;
const want = JSON.parse(readFileSync(golden("expected", "css-only", "derivations.json"), "utf8")) as { data: R; functions: string[] };

const built = async () => {
  const theme = await worked();
  const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: await blue(), route: "island" }], adapters: ["css"] } as never, { adapters: { css }, theme: "diffract" } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.outputs["css"] as Record<string, string>;
};

const dataOf = async (): Promise<R> => ((await loadModule(await built())) as { data: R }).data;

describe("the derivation data against the golden's derivations.json", () => {
  it("is printed with the theme's call only, next to theme.css, as a module and its types", async () => {
    expect(Object.keys(await built())).toEqual(["scopes/blue.css", "theme.css", "css-data.json", "derivations.js", "derivations.d.ts", "_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts", "components/button.js", "components/button.d.ts"]);
  });
  it("is the golden's data as it is written, the order of the keys too", async () => {
    const line = (await built())["derivations.js"]!.split("\n").find((l) => l.startsWith("export const data"))!;
    const [got, full] = [JSON.parse(line.slice("export const data = ".length, -1)) as R, want.data];
    for (const key of Object.keys(full)) expect(got[key], key).toEqual(full[key]);
    expect(line).toBe(`export const data = ${JSON.stringify(full)};`);
  });
  it("holds a text once: no declaration list, no names a text reads, no colour value its token's text says, and no variable its path says", async () => {
    const js = (await built())["derivations.js"]!;
    const line = js.split("\n").find((l) => l.startsWith("export const data"))!;
    for (const key of ["decls", "refs", "chain", "variable"]) expect(line.includes(`"${key}"`), key).toBe(false);
    // (the seeds' values are as the theme writes them, with a %)
    expect(line).not.toMatch(/"value":"oklch\([\d.]+ /);
  });
  it("the module exports exactly the functions the golden lists, by their short names", async () => {
    const m = await loadModule(await built());
    const short = want.functions.filter((n) => n !== "color.parse" && n !== "ladder.table").map((n) => (n === "color.normalize" ? "normalize" : n === "color.parse" ? "parseColour" : n === "ladder.table" ? "ladderLightness" : n.replace(/^scale\./, "")));
    expect(Object.keys(m).filter((k) => k !== "data" && k !== "retheme").sort()).toEqual([...short].sort());
  });
  it("the data states what the sheets print: every decl value is a declaration of theme.css or scopes/blue.css, and every token of the root block is listed", async () => {
    const f = await built();
    const got = ((await loadModule(f)) as { data: R }).data;
    const root = [...f["theme.css"]!.matchAll(/^ {4}(--[\w-]+):/gm)].map((m) => m[1]!);
    const listed = new Set(Object.values(got["tokens"] as R).map((t: R) => t["variable"] as string));
    for (const v of root) if (!v.startsWith("--df-theme-") && !v.startsWith("--df-tone-") && !v.startsWith("--df-size-") && !v.startsWith("--df-_pad")) expect(listed.has(v), v).toBe(true);
    for (const [path, t] of Object.entries(got["tokens"] as R) as [string, R][])
      for (const at of [undefined, ...(t["dep"] as string[]).flatMap((m) => (got["modes"][m]["values"] as string[]).map((v) => ({ [m]: v })))]) {
        // a value of a mode the sheet has no other text for has no declaration: its text is the root's
        const text = at === undefined ? textAt(t) : declared(got, t, at);
        expect(f["theme.css"]!.includes(`${t["variable"]}: ${text};`), `${path}: ${text}`).toBe(true);
      }
  });
  it("every variable a text reads is a token of the data or a mode's toggle", async () => {
    const got = await dataOf();
    const known = new Set([...(Object.values(got["tokens"] as R) as R[]).map((t) => t["variable"] as string), ...(Object.values(got["modes"] as R) as R[]).flatMap((m) => (m["toggles"] as [string, string][]).map((x) => x[1]))]);
    let seen = 0;
    for (const t of Object.values(got["tokens"] as R) as R[]) for (const x of textsOf(t)) for (const m of x.matchAll(/var\((--[\w-]+)/g)) {
      seen++;
      expect(known.has(m[1]!), m[1]).toBe(true);
    }
    expect(seen).toBeGreaterThan(20);
  });
});

describe("the data of every fixture theme", () => {
  const themes = Object.entries(FIXTURES).flatMap(([name, theme]) => [[name, { format: 2, ...theme }], ...(BRANDS[name] === undefined ? [] : [[`${name}, with brands`, { format: 2, ...theme, brands: BRANDS[name] }]])] as [string, R][]);
  const load = async (theme: R): Promise<{ files: Record<string, string>; data: R }> => {
    const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const files = r.outputs["css"] as Record<string, string>;
    return { files, data: (await loadModule(files))["data"] as R };
  };
  /** `retheme`'s own reading of a text and of a cell, cut from its source. */
  const runtime = (modes: R): { textAt: (t: R, cm?: R) => string; cellFor: (r: R, cm: R) => R | undefined } => {
    const lines = ["inCell", "cellFor", "textAt"].map((n) => RETHEME_BRANDS_WIDTHS_SOURCE.split("\n").find((l) => l.startsWith(`  const ${n} = `))!);
    return new Function("MODES", `${lines.join("\n")}\nreturn { textAt, cellFor };`)(modes) as never;
  };
  it("the build reads a text and a cell as retheme does, in every combination of modes", async () => {
    let texts = 0, cells = 0;
    for (const [name, theme] of themes) {
      const { data } = await load(theme);
      const modes = data["modes"] as R, { textAt: at, cellFor } = runtime(modes);
      const combos = Object.keys(modes).reduce<R[]>((list, m) => list.flatMap((c) => (modes[m]["values"] as unknown[]).map((v) => ({ ...c, [m]: v }))), [{}]);
      const none = Object.fromEntries(Object.keys(modes).map((m) => [m, ""])), usual = Object.fromEntries(Object.keys(modes).map((m) => [m, modes[m]["default"]]));
      const views = [data, ...((data["widths"] ?? []) as [string, R][]).map(([, over]) => over)].flatMap((x) => [x, ...(Object.values(x["brands"] ?? {}) as R[])]);
      for (const view of views) {
        for (const [p, t] of Object.entries((view["tokens"] ?? {}) as R)) {
          const own = { ...data["tokens"][p], ...t } as R;
          for (const cm of [undefined, ...combos]) { texts++; expect(textIn(own["dep"], own["text"], cm ?? none), `${name}: ${p}`).toBe(at(own, cm)); }
        }
        for (const [p, r] of Object.entries((view["resolved"] ?? {}) as R)) if (r !== null) for (const cm of combos) { cells++; expect(cellIn(r["cells"], cm, usual), `${name}: ${p}`).toBe(cellFor(r, cm) ?? cellFor(r, {})); }
      }
    }
    expect(texts).toBeGreaterThan(5000);
    expect(cells).toBeGreaterThan(1000);
  });
  it("`names` gives every token the variable the sheet declares, also for a part the variable spells another way", async () => {
    const odd = { format: 2, colors: { brandBlue: { base: "#336699", ladder: true }, brand: { base: "#993366", ladder: true }, "brand-blue2": "#112233", a1B: { deepSea: { ref: "colors.brand" } } }, layout: { sizes: { sideBar: 200 }, spacing: { base: 4, scale: { md: 4, xl2: 8 } } }, typography: { fontSize: { base: 16, scale: { ratio: 1.2 } } } };
    for (const [name, theme] of [...themes, ["odd names", odd] as const]) {
      const { files, data } = await load(theme);
      for (const [p, t] of Object.entries(data["tokens"] as R) as [string, R][]) expect(files["theme.css"]!.includes(`${t["variable"]}: `), `${name}: ${p} ${t["variable"]}`).toBe(true);
      expect(new Set((Object.values(data["tokens"] as R) as R[]).map((t) => t["variable"])).size, name).toBe(Object.keys(data["tokens"] as R).length);
    }
  });
  it("the data of a large design system (441 tokens, two palettes, five brands) stays small", async () => {
    const hues = ["red", "orange", "amber", "green", "teal", "blue", "violet", "pink", "slate", "sand"];
    const roles = ["surface", "text", "border", "accent", "danger", "success", "warning", "info", "link", "focus", "muted", "raised", "sunken", "overlay", "field"];
    const parts = ["base", "hover", "pressed", "on", "subtle", "line", "strong", "disabled", "selected", "ring", "inverse", "faint", "solid", "tint", "shade", "glow"];
    const step = (i: number): string => `colors.${hues[i % hues.length]}.${[100, 200, 300, 400, 500, 600, 700, 800][(i * 3) % 8]}`;
    const alias = (i: number): R => ({ base: { ref: step(i) }, modes: { theme: { dark: { ref: step(i + 13) } }, ...(i % 3 === 0 && { palette: { pastel: { base: { ref: step(i + 5) }, modes: { theme: { dark: { ref: step(i + 18) } } } } } }) } });
    const names = roles.flatMap((r) => parts.map((p) => `${r}-${p}`));
    const theme = {
      format: 2,
      modes: { theme: ["light", "dark"], palette: ["standard", "pastel"] },
      colors: { ...Object.fromEntries(hues.map((h, i) => [h, { base: `oklch(${55 + i}% 0.${10 + i} ${i * 36})`, ladder: true }])), ...Object.fromEntries(names.map((n, i) => [n, alias(i)])) },
      layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4, lg: 6, xl: 8 } }, sizes: Object.fromEntries(Array.from({ length: 68 }, (_, i) => [`s${i}`, 8 + i * 4])) },
      typography: { fontSize: { base: 16, scale: { ratio: 1.2 } } },
      brands: Object.fromEntries(["north", "south", "east", "west", "center"].map((b, i) => [b, { colors: { blue: { base: `oklch(60% 0.15 ${i * 70})` }, violet: { base: `oklch(48% 0.12 ${i * 50})` }, "accent-base": { ref: step(i) } } }])),
    };
    const { files, data } = await load(theme);
    expect(Object.keys(data["tokens"] as R).length).toBe(441);
    // 6,426 B and about 4 % of room
    expect(gzipSync(files["derivations.js"]!.split("\n").find((l) => l.startsWith("export const data"))!, { level: 9 }).length).toBeLessThanOrEqual(6_700);
  });
});
