// `_tokens.scss` read back through real Sass compilers: the variables against theme.css, the maps against the model, on every conformance fixture.
import { beforeAll, describe, expect, it } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import type { Core, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { fixtures } from "@refractkit/conformance";
import type { Fixture } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import { scss } from "../src/index.js";
import { compile } from "./sass.js";
import type { Version } from "./sass.js";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const VERSIONS: Version[] = ["1.50.0", "1.x", "2.x"];
const ALL = await fixtures();

interface Built {
  r: R;
  files: Record<string, string>;
  sheet: string;
  model: ThemeModel;
  core: Core;
}
/** The fixture built by css and scss, with the model and core an adapter is handed. */
async function built(theme: R, themes?: Fixture["themes"]): Promise<Built> {
  let seen: { model: ThemeModel; core: Core } | undefined;
  const spy = defineAdapter({
    name: "model-spy", api: 2,
    capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" },
    print: (model, core, ctx) => {
      if (ctx.brand === undefined) seen = { model, core };
      return [];
    },
  });
  const r = (await build(theme as never, { prefix: "df", ...(themes && { themes }), adapters: [{ use: css }, { use: "scss" }, { use: "model-spy" }] } as never, { adapters: { css, scss, "model-spy": spy } } as never)) as R;
  expect(r.messages.filter((m: R) => m.level === "error")).toEqual([]);
  return { r, files: r.outputs.scss, sheet: r.outputs.css["theme.css"], ...seen! };
}

// every variable, and every map walked to its leaves, each printed in an ordinary property
const PROBE = `@use "sass:color";
@use "sass:map";
@use "sass:meta";
@use "api" as df;

@mixin walk($value, $path) {
  @if meta.type-of($value) == "map" {
    @each $k, $v in $value { @include walk($v, "#{$path}|#{$k}"); }
  } @else if $value != () {
    x { k: "#{$path}"; v: $value; t: meta.type-of($value); }
    @if meta.type-of($value) == "color" {
      x { k: "adjusted#{$path}"; v: color.adjust($value, $lightness: -5%); t: meta.type-of(color.mix($value, #000000, 50%)); }
    }
  }
}
$all: meta.module-variables("df");
@each $name, $value in $all {
  @if $name != "tokens" and $name != "tokens-static" and $name != "scopes-static" and not map.has-key(("breakpoints": 1, "queries": 1, "containers": 1, "modes": 1, "states": 1, "keyframes": 1, "typography": 1), $name) {
    x { k: "var|#{$name}"; v: $value; t: meta.type-of($value); }
  }
}
@include walk(df.$tokens, "tokens");
@include walk(df.$tokens-static, "static");
@include walk(df.$scopes-static, "scope");
`;

type Read = Map<string, { v: string; t: string }>;
async function read(files: Record<string, string>, version: Version): Promise<Read> {
  const out = await compile({ ...files, "scss/probe.scss": PROBE }, "scss/probe.scss", version);
  expect([out.ok, out.stderr]).toEqual([true, ""]);
  return new Map([...out.css.matchAll(/k: "([^"]*)";\s+v: (.*);\s+t: "?([a-z]+)"?;/g)].map((m) => [m[1]!, { v: m[2]!, t: m[3]! }]));
}
const under = (got: Read, head: string): [string, { v: string; t: string }][] => [...got].filter(([k]) => k.startsWith(`${head}|`)).map(([k, v]) => [k.slice(head.length + 1), v]);
/** A `|`-joined map path as the token's path: a parent's own value is under `base`. */
const pathOf = (keys: string, paths: ReadonlySet<string>): string => {
  const path = keys.replaceAll("|", ".");
  return paths.has(path) ? path : path.replace(/\.base$/, "");
};

// ---- colours, compared as colours

const channels = (text: string): number[] => {
  const hex = /^#([0-9a-f]{3,8})$/i.exec(text)?.[1];
  if (hex !== undefined) {
    const long = hex.length < 6 ? [...hex].map((c) => c + c).join("") : hex;
    const n = [0, 2, 4].map((i) => parseInt(long.slice(i, i + 2), 16));
    return [...n, long.length === 8 ? parseInt(long.slice(6), 16) / 255 : 1];
  }
  const rgb = /^rgba?\(([^)]*)\)$/.exec(text)?.[1];
  if (rgb !== undefined) {
    const [r, g, b, a = 1] = rgb.split(/[\s,/]+/).filter(Boolean).map(Number);
    return [r!, g!, b!, a];
  }
  const named: Record<string, number[]> = { black: [0, 0, 0, 1], white: [255, 255, 255, 1], transparent: [0, 0, 0, 0] };
  if (named[text] !== undefined) return named[text]!;
  throw new Error(`not a colour: ${text}`);
};
/** An `oklch()` of the sheet as sRGB channels (the sheet's colours are inside sRGB already). */
const fromOklch = (l: number, c: number, h: number, a: number): number[] => {
  const x = c * Math.cos((h * Math.PI) / 180);
  const y = c * Math.sin((h * Math.PI) / 180);
  const [L, M, S] = [(l + 0.3963377774 * x + 0.2158037573 * y) ** 3, (l - 0.1055613458 * x - 0.0638541728 * y) ** 3, (l - 0.0894841775 * x - 1.291485548 * y) ** 3];
  const lin = [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
  return [...lin.map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)))), a];
};
const near = (a: number[], b: number[]): boolean => a.every((x, i) => Math.abs(x - b[i]!) <= (i < 3 ? 1 : 0.005));
const COLOURS = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|oklch\((?!from )[^)]*\)/gi;
const colourOf = (text: string): number[] => {
  const ok = /^oklch\(([^)]*)\)$/.exec(text)?.[1];
  if (ok === undefined) return channels(text);
  const [l, c, h, a = 1] = ok.split(/[\s/]+/).filter(Boolean).map(Number);
  return fromOklch(l!, c!, h!, a);
};
/** The same text, its colours compared as colours. */
const same = (got: string, want: string): void => {
  expect(got.replace(COLOURS, "C")).toBe(want.replace(COLOURS, "C"));
  const [a, b] = [got, want].map((t) => (t.match(COLOURS) ?? []).map(colourOf));
  a!.forEach((c, i) => expect(near(c, b![i]!), `${got} is not ${want}`).toBe(true));
};

// ---- theme.css

/** The custom properties theme.css declares in its tokens layer, with the value of each one's first declaration (the root's). */
const declared = (sheet: string): Map<string, string> => {
  const start = sheet.indexOf("@layer refract.tokens {");
  const end = sheet.indexOf("\n}\n", start);
  const out = new Map<string, string>();
  for (const [, name, value] of sheet.slice(start, end).matchAll(/^\s*(--[\w-]+): ([^;]*);/gm)) if (!out.has(name!)) out.set(name!, value!);
  return out;
};
const expand = (value: string, root: Map<string, string>): string => value.replace(/var\((--[\w-]+)\)/g, (m, n: string) => (root.has(n) ? expand(root.get(n)!, root) : m));
/** The properties that are tokens: not a mode's toggle, not a padding or a generated variable. */
const tokenProperties = (b: Built): string[] => {
  const toggles = new Set(Object.entries(b.model.context.modes).flatMap(([m, i]) => (i.kind === "values" ? i.values : ["on", "off"]).map((v) => b.core.toggleName(m, String(v), { prefix: "df" }))));
  return [...declared(b.sheet).keys()].filter((n) => !toggles.has(n) && !n.startsWith("--df-_"));
};

/** Whether core knows the value, so the static maps hold it. */
const known = (e: ValueEntry): boolean => e.value !== undefined && !(e.kind === "color" && e.value.kind === "css");
/** A known value against the entry core gives, for the kinds a test can spell itself. */
const againstEntry = (got: string, e: ValueEntry, core: Core): boolean => {
  const v = e.value as { kind: string; value?: unknown; unit?: string; text?: string; fluid?: { max: number } };
  if (v.kind === "color") expect(near(channels(got), channels(core.spell(e.value!, "rgb"))), `${e.path}: ${got}`).toBe(true);
  // a size that grows with the width: its `clamp()`, whose bounds are the two ends (the line between them is the kit's to read)
  else if (v.fluid !== undefined) expect([/^clamp\((\S+), /, /, (\S+)\)$/].map((x) => x.exec(got)?.[1]), e.path).toEqual([Math.min(v.value as number, v.fluid.max), Math.max(v.value as number, v.fluid.max)].map((n) => `${n}${v.unit}`));
  else if (v.kind === "length" || v.kind === "time") expect(got, e.path).toBe(`${v.value as number}${v.unit}`);
  else if (v.kind === "number" && e.kind !== "length") expect(Number(got), e.path).toBe(v.value);
  // a live scale step: a bare number of px, printed in its seed's unit (the root size is 16)
  else if (v.kind === "number") expect(parseFloat(got) * (got.endsWith("rem") ? 16 : 1), e.path).toBeCloseTo(v.value as number, 2);
  else if (v.kind === "string" || v.kind === "easing") expect(got, e.path).toBe(v.value);
  else if (v.kind === "css") expect(got, e.path).toBe(v.text);
  else return false;
  return true;
};

describe.each(ALL.map((f) => [f.name, f] as const))("%s", (_name, f) => {
  let b: Built;
  beforeAll(async () => {
    b = await built(f.theme, f.themes);
  });

  it.each(VERSIONS)("reads back on Sass %s", async (version) => {
    const got = await read(b.files, version);
    const entries = b.core.values(b.model).filter((e) => e.kind !== "keyframes");
    const paths = new Set(entries.map((e) => e.path));
    const variable = (path: string): string => b.core.variableName(path, { prefix: "df" });
    const root = declared(b.sheet);

    // the variables: each its var(), and the set is the tokens theme.css declares
    const variables = under(got, "var");
    for (const [name, x] of variables) expect(x.v.replaceAll("_", "-")).toBe(`var(--df-${name.replaceAll("_", "-")})`);
    expect(variables.map(([, x]) => x.v.slice(4, -1)).sort()).toEqual(tokenProperties(b).sort());

    // $tokens: the same variables by path
    const tree = under(got, "tokens").map(([k, x]) => [pathOf(k, paths), x.v] as const);
    expect(tree.map(([p]) => p).sort()).toEqual([...paths].sort());
    for (const [p, v] of tree) expect(v).toBe(`var(${variable(p)})`);

    // $tokens-static: every known value, against core.values() and against the sheet's text
    const statics = new Map(under(got, "static").map(([k, x]) => [pathOf(k, paths), x]));
    expect([...statics.keys()].sort()).toEqual(entries.filter(known).map((e) => e.path).sort());
    let spelt = 0;
    let sheetCompared = 0;
    for (const e of entries.filter(known)) {
      const x = statics.get(e.path)!;
      if (againstEntry(x.v, e, b.core)) spelt += 1;
      if (e.kind === "color") {
        expect(x.t, e.path).toBe("color");
        const at = [...got.keys()].find((k) => k.startsWith("adjustedstatic|") && pathOf(k.slice("adjustedstatic|".length), paths) === e.path)!;
        expect(got.get(at)!.t, e.path).toBe("color");
      }
      const text = expand(root.get(variable(e.path))!, root);
      // an expression the browser computes (calc, a relative colour, a toggle) is no literal to compare with
      if (e.print === "expression" && /(?<![\w-])(calc|round|pow)\(|oklch\(from |var\(/.test(text)) continue;
      same(x.v, text);
      sheetCompared += 1;
    }
    expect(spelt).toBeGreaterThan(0);
    expect(sheetCompared).toBeGreaterThan(entries.filter(known).length / 2);

    // $scopes-static: for each island and brand, the values that differ from the theme's
    const want = new Map<string, Map<string, ValueEntry>>();
    const differs = (e: ValueEntry, of: ValueEntry | undefined): boolean => known(e) && JSON.stringify(e.value) !== JSON.stringify(of?.value);
    const theme = new Map(entries.map((e) => [e.path, e]));
    const brand = b.model.context.modes["brand"];
    if (brand?.kind === "values")
      for (const v of brand.values) if (v !== brand.default) want.set(String(v), new Map(entries.map((e) => b.core.entryAt(b.model, e.path, { brand: v })!).filter((e, i) => differs(e, entries[i])).map((e) => [e.path, e])));
    for (const s of b.model.scopes ?? []) want.set(s.name, new Map(b.core.values(s.model!).filter((e) => e.kind !== "keyframes" && differs(e, theme.get(e.path))).map((e) => [e.path, e])));
    const scoped = under(got, "scope");
    for (const [name, values] of want) {
      const mine = new Map(scoped.filter(([k]) => k.startsWith(`${name}|`)).map(([k, x]) => [pathOf(k.slice(name.length + 1), paths), x]));
      expect([...mine.keys()].sort(), name).toEqual([...values.keys()].sort());
      for (const [p, e] of values) {
        const text = mine.get(p)!.v;
        // a kind the test can't spell itself is at least another text than the theme's
        if (!againstEntry(text, e, b.core)) expect(text, `${name} ${p}`).not.toBe(statics.get(p)?.v);
      }
    }
    expect(scoped.every(([k]) => want.has(k.split("|")[0]!))).toBe(true);
  });
});

describe("_tokens.scss", () => {
  it.each(VERSIONS)("_api.scss emits nothing on Sass %s", async (version) => {
    const b = await built(ALL[0]!.theme);
    expect(await compile(b.files, "scss/_api.scss", version)).toEqual({ ok: true, css: "", stderr: "" });
  });
  it.each(VERSIONS)("text Sass could evaluate, or read as its own, reaches the page as written on Sass %s", async (version) => {
    const family = String.raw`"A #{x} \ B", 'C', serif`;
    const b = await built({
      format: 2,
      colors: { clear: "transparent", now: "currentColor", half: "#11223380" },
      typography: { fontFamily: { base: family }, fontSize: { base: "clamp(1rem, 2vw, 2rem)" } },
      layout: { sizes: { base: 1, sum: "calc(1px + 2px)" } },
    });
    const got = await read(b.files, version);
    const root = declared(b.sheet);
    expect(got.get("static|typography|fontFamily")!.v).toBe(root.get("--df-font"));
    expect(got.get("static|typography|fontSize")!.v).toBe("clamp(1rem, 2vw, 2rem)");
    expect(got.get("static|layout|sizes|sum")!.v).toBe("calc(1px + 2px)");
    // a token that is also a group keeps its value under "base"
    expect(got.get("static|layout|sizes|base")!.v).toBe("1px");
    expect(got.get("static|colors|clear")!.t).toBe("color");
    expect(channels(got.get("static|colors|half")!.v)[3]).toBeCloseTo(0.502, 2);
    expect(got.has("static|colors|now")).toBe(false);
    expect(got.get("var|color-now")!.v).toBe("var(--df-color-now)");
  });
  it("one note names every token whose value core can't know", async () => {
    const b = await built(ALL.find((f) => f.name === "external")!.theme);
    const notes = b.r.messages.filter((m: R) => m.code === "scss.unknown-value");
    expect(notes.map((m: R) => [m.level, m.path])).toEqual([["note", "colors.ext"]]);
    const list = /the value of (.*), so \$tokens-static/.exec(notes[0].problem)![1]!.split(", ");
    const left = b.core.values(b.model).filter((e) => e.kind !== "keyframes" && !known(e)).map((e) => e.path);
    expect(list).toEqual(left);
  });
  it.each(VERSIONS)("what only an island has or can't know: a variable for its font family, null for the unknown value, on Sass %s", async (version) => {
    const theme = { format: 2, colors: { accent: "#0a0b0c", red: "#ff0000" }, typography: { fontFamily: { base: "serif" } } };
    const isle = { format: 2, extends: theme, colors: { accent: { var: "--host" } }, typography: { fontFamily: { brandy: "Brandy, serif" } } };
    const b = await built(theme, [{ name: "main", theme }, { name: "isle", theme: isle, route: "island" }] as never);
    const got = await read(b.files, version);
    expect(b.files["scss/_tokens.scss"]).toContain("$font-brandy: var(--df-font-brandy);");
    expect(b.r.outputs.css["scopes/isle.css"]).toContain("--df-font-brandy:");
    expect(got.get("tokens|typography|fontFamily|brandy")!.v).toBe("var(--df-font-brandy)");
    expect([got.get("static|typography|fontFamily|base")!.v, got.has("static|typography|fontFamily|brandy")]).toEqual(["serif", false]);
    expect(got.get("scope|isle|typography|fontFamily|brandy")!.v).toBe("Brandy, serif");
    const out = await compile({ ...b.files, "scss/p.scss": `@use "sass:map"; @use "sass:meta"; @use "api" as df; $c: map.get(df.$scopes-static, "isle", "colors"); x { has: map.has-key($c, "accent"); v: meta.inspect(map.get($c, "accent")); }` }, "scss/p.scss", version);
    expect(out.css.replace(/\s+/g, " ")).toContain("has: true; v: null;");
    expect(b.r.messages.find((m: R) => m.code === "scss.unknown-value").problem).toContain("the value of colors.accent (in isle),");
  });
  it.each(VERSIONS)("a number with more than ten decimals still divides on Sass %s", async (version) => {
    const b = await built({ format: 2, layout: { sizes: { third: "0.333333333333rem" } } });
    const out = await compile({ ...b.files, "scss/p.scss": '@use "sass:map"; @use "sass:math"; @use "api" as df; x { v: math.div(map.get(df.$tokens-static, "layout", "sizes", "third"), 3); }' }, "scss/p.scss", version);
    expect([out.stderr, out.css.includes("v: 0.1111111111rem")]).toEqual(["", true]);
  });
});

describe("names, with scss alone", () => {
  const errors = async (colors: R): Promise<R[]> => ((await build({ format: 2, colors } as never, { prefix: "df", adapters: [{ use: "scss" }] } as never, { adapters: { scss } } as never)) as R).messages.filter((m: R) => m.level === "error");
  it("two paths that give one Sass name are core's name.clash", async () => {
    const got = await errors({ brand_600: "#000000", brand: { "600": "#111111" } });
    expect(got.map((m) => m.code)).toEqual(["name.clash"]);
    expect(got[0]!.problem + JSON.stringify(got[0]!.sources)).toMatch(/brand_600/);
  });
  it("core refuses a child written base beside its parent's own value", async () => {
    expect((await errors({ accent: { base: { base: "#000000", hover: "#111111" } } })).map((m) => m.code)).toContain("shape.no-branch");
  });
});
