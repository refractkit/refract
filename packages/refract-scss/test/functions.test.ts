// `_functions.scss` through real Sass compilers: `token()` and `value()` on every token, the colour functions' CSS, and the text of each error.
import { beforeAll, describe, expect, it } from "vitest";
import { fixtures } from "@refractkit/conformance";
import { built, compileAll, leaves, message, VERSIONS } from "./built.js";
import type { Built, Case, R, Result } from "./built.js";

const ALL = await fixtures();
const RAW = ["tokens", "tokens-static", "scopes-static", "breakpoints", "queries", "containers", "modes", "states", "keyframes", "typography"];

/** Every check of one theme as one stylesheet; each prints `true`. */
function checks(b: Built): string {
  const entries = b.core.values(b.model).filter((e) => e.kind !== "keyframes");
  const paths = entries.map((e) => e.path);
  const known = new Set(entries.filter((e) => e.value !== undefined && !(e.kind === "color" && e.value.kind === "css")).map((e) => e.path));
  /** Where a path's own value sits in a map: a parent's under `base`. */
  const keys = (path: string): string => [...path.split("."), ...(paths.some((p) => p.startsWith(`${path}.`)) ? ["base"] : [])].map((k) => `"${k}"`).join(", ");
  const scopes = [...Object.keys(b.model.context.modes["brand"]?.kind === "values" ? Object.fromEntries((b.model.context.modes["brand"] as R).values.slice(1).map((v: string) => [v, 1])) : {}), ...(b.model.scopes ?? []).map((s) => s.name)];
  const out: string[] = [];
  const check = (key: string, got: string, want: string): void => void out.push(`x { k: "${key}"; v: meta.inspect(${got}) == meta.inspect(${want}); }`);
  for (const path of paths) {
    const name = b.core.variableName(path, { prefix: "" }).slice(2);
    check(`token ${path}`, `df.token("${path}")`, `df.$${name}`);
    check(`token ${name}`, `df.token("${name}")`, `df.$${name}`);
    check(`token unquoted ${name}`, `df.token(${name.replace(/-/g, "_")})`, `df.$${name}`);
    if (!known.has(path)) continue;
    const want = `map.get(df.$tokens-static, ${keys(path)})`;
    check(`value ${path}`, `df.value("${path}")`, want);
    check(`value ${name}`, `df.value("${name}")`, want);
    for (const scope of scopes) {
      const own = `map.get(df.$scopes-static, "${scope}", ${keys(path)})`;
      check(`value ${path} in ${scope}`, `df.value("${path}", "${scope}")`, `own-or(${own}, ${want})`);
      if (keys(path).endsWith('"base"')) check(`value ${path}.base in ${scope}`, `df.value("${path}.base", "${scope}")`, `own-or(${own}, ${want})`);
    }
  }
  return ["@function own-or($a, $b) { @if $a != null { @return $a; } @return $b; }", ...out].join("\n");
}

const CHECKS: { body: string }[] = [];
const CHECKED: Result[][] = [];
beforeAll(async () => {
  const cases: Case[] = [];
  for (const f of ALL) {
    const b = await built(f.theme, f.themes);
    const body = checks(b);
    CHECKS.push({ body });
    cases.push({ files: b.files, body });
  }
  CHECKED.push(...(await Promise.all(VERSIONS.map((v) => compileAll(cases, v)))));
});

describe.each(ALL.map((f, i) => [f.name, i] as const))("%s", (name, i) => {
  it("token() is the variable on every path and name, value() the static value, in every scope", () => {
    const { body } = CHECKS[i]!;
    const count = body.split("\n").length - 1;
    for (const results of CHECKED) {
      const got = leaves(results[i]!);
      expect([...got].filter(([, v]) => v !== "true")).toEqual([]);
      expect(got.size).toBe(count);
    }
    if (name === "brands" || name === "islands") expect(body).toContain(" in ");
  });
});

const THEME: R = {
  format: 2,
  colors: { accent: { base: "#8d5bed", hover: "#7a3fe0" }, brand_a: { "500": "#336699", "600": "#224466" }, ext: { external: "colors.x" } },
  layout: { spacing: { sm: "8px", md: "16px" } },
  animation: { keyframes: { fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } } } },
  external: { prefix: "up" },
};

const WRITES = `x { k: "adjust"; v: color.adjust(df.value("colors.accent"), $lightness: -10%); }
x { k: "div"; v: math.div(df.value("layout.spacing.md"), 2); }
x { k: "alpha var"; v: df.alpha(df.$color-accent, 0.2); }
x { k: "alpha percent"; v: df.alpha(df.value("colors.accent"), 20%); }
x { k: "mix"; v: df.mix(df.$color-accent, df.value("colors.accent.hover"), 30%); }
x { k: "mix half"; v: df.mix(red, blue); }
x { k: "at runtime"; v: df.alpha(red, var(--a)) df.mix(red, blue, calc(var(--b) * 1%)); }
x { k: "keyframe"; v: df.keyframe("fade-in"); }
x { k: "parent"; v: df.value("colors.accent.base"); }
x { k: "underscore"; v: df.token("color-brand-a-500") == df.token("color_brand_a_500"); }`;

const statementCase = (files: Record<string, string>, statement: string) => ({ files, body: `x { v: ${statement}; }` });

const PARENT = { format: 2, external: { prefix: "up" }, colors: { ink: "#111111", extra: "#123456" } };
/** An island that changes one token and makes another's value unknowable. */
const ISLANDS = [
  { name: "main", theme: PARENT },
  { name: "isle", route: "island", theme: { format: 2, extends: PARENT, colors: { ink: "#222222", extra: { external: "colors.y" } } } },
];

const CASES: [name: string, statement: string, message: string, of?: "bare"][] = [
  ["an unknown token, with the keys where the path stops", 'df.token("colors.brnd.500")', 'token(): unknown token "colors.brnd.500": "colors" has "accent", "brand_a", "ext".'],
  ["an unknown domain", 'df.value("colour.accent")', 'value(): unknown token "colour.accent": this theme has "colors", "layout".'],
  ["a path past a token", 'df.token("colors.ext.no")', 'token(): unknown token "colors.ext.no": "colors.ext" is a token with nothing under it, so write that.'],
  ["an unknown variable name", 'df.token("color-brand-a-700")', 'token(): unknown token variable "color-brand-a-700": after "color-brand-a-" the theme\'s variables go on with "500", "600".'],
  ["a variable name with no known start", 'df.token("colour")', 'token(): unknown token variable "colour": the theme\'s variables start with "color", "spacing".'],
  ["a group with no value of its own", 'df.token("colors.brand_a")', 'token(): "colors.brand_a" is a group with no value of its own; "colors.brand_a" has "500", "600".'],
  ["a value the build can't know", 'df.value("colors.ext")', 'value(): the build can\'t know the value of "colors.ext"; use the variable, var(--df-color-ext).'],
  ["a scope in a theme with none", 'df.value("colors.accent", "blue")', 'value(): unknown scope "blue": this theme has none.'],
  ["an unknown keyframe", 'df.keyframe("spin")', 'keyframe(): unknown keyframes "spin": this theme has "fade-in".'],
  ["a keyframe in a theme with none", 'df.keyframe("spin")', 'keyframe(): unknown keyframes "spin": this theme has none.', "bare"],
  ["an alpha that is no number", "df.alpha(red, half)", "alpha(): the alpha half is no number or percentage; write 0.2 or 20%."],
  ["an alpha with a length", "df.alpha(red, 2px)", "alpha(): the alpha 2px is no number or percentage; write 0.2 or 20%."],
  ["a mix share that is no percentage", "df.mix(red, blue, 0.3)", "mix(): 0.3 is no percentage from 0% to 100%; write 30%."],
  ["a mix share that is text", 'df.mix(red, blue, "30%")', 'mix(): "30%" is no percentage from 0% to 100%; write 30%.'],
  ["a mix share past the end", "df.mix(red, blue, 150%)", "mix(): 150% is no percentage from 0% to 100%; write 30%."],
  ["a null colour", 'df.alpha(map.get(df.$tokens, "colors", "nope"), 0.2)', "alpha(): the colour is null; a map.get() with a wrong key gives that (keys are quoted strings), token() stops with the names there are."],
  ["a null colour in a mix", "df.mix(red, null, 20%)", "mix(): the colour is null; a map.get() with a wrong key gives that (keys are quoted strings), token() stops with the names there are."],
];

describe("the functions", () => {
  let worked: Built;
  let b: Built;
  /** By version: the writes, the cases in order, then the island's three. */
  let results: Result[][];
  beforeAll(async () => {
    const [theme, bare, scoped] = [await built(THEME), await built({ format: 2, colors: { ink: "#000000" } }), await built(PARENT, ISLANDS as never)];
    b = theme;
    worked = await built(ALL[0]!.theme);
    const cases = [
      { files: theme.files, body: WRITES },
      ...CASES.map(([, statement, , of]) => statementCase((of === "bare" ? bare : theme).files, statement)),
      { files: scoped.files, body: 'x { k: "own"; v: df.value("color-ink", isle); } x { k: "plain"; v: df.value("colors.extra"); }' },
      statementCase(scoped.files, 'df.value("colors.ink", "nope")'),
      statementCase(scoped.files, 'df.value("colors.extra", "isle")'),
    ];
    results = await Promise.all(VERSIONS.map((v) => compileAll(cases, v)));
  });

  it("value() is a real Sass value, and alpha(), mix() and keyframe() write their CSS", () => {
    for (const got of results)
      expect(Object.fromEntries(leaves(got[0]!))).toEqual({
        adjust: expect.stringMatching(/^(#|rgb|hsl|color)/),
        div: "8px",
        "alpha var": "oklch(from var(--df-color-accent) l c h / 0.2)",
        "alpha percent": "oklch(from #8d5bed l c h / 20%)",
        mix: "color-mix(in oklch, var(--df-color-accent) 30%, #7a3fe0)",
        "mix half": "color-mix(in oklch, red 50%, blue)",
        "at runtime": "oklch(from red l c h / var(--a)) color-mix(in oklch, red calc(var(--b) * 1%), blue)",
        keyframe: "df-fade-in",
        parent: "#8d5bed",
        underscore: "true",
      });
  });

  it.each(CASES.map((c, i) => [c[0], i, c[2]] as const))("stops on %s", (_name, i, text) => {
    for (const got of results) expect(message(got[1 + i]!)).toBe(text);
  });

  it("stops on an unknown scope, and on a value only a scope makes unknowable", () => {
    for (const got of results) {
      const [own, nope, unknown] = got.slice(1 + CASES.length);
      expect(Object.fromEntries(leaves(own!))).toEqual({ own: "#222222", plain: "#123456" });
      expect(message(nope!)).toBe('value(): unknown scope "nope": this theme has "isle".');
      expect(message(unknown!)).toBe('value(): the build can\'t know the value of "colors.extra" in the scope "isle"; use the variable, var(--df-color-extra).');
    }
  });

  it("is the golden file for the worked example", async () => {
    await expect(worked.files["scss/_functions.scss"]).toMatchFileSnapshot("golden/worked-example/_functions.scss");
  });

  it.each(VERSIONS)("_api.scss has the token variables and core's closed list of members, and no other, on Sass %s", async (version) => {
    const body = `@each $n, $v in meta.module-variables("df") { x { k: "variable|#{$n}"; v: 1; } }
@each $n, $v in meta.module-functions("df") { x { k: "function|#{$n}"; v: 1; } }`;
    const read = leaves((await compileAll([{ files: b.files, body }], version))[0]!);
    const got = (kind: string): string[] => [...read.keys()].filter((k) => k.startsWith(`${kind}|`)).map((k) => k.slice(kind.length + 1).replace(/_/g, "-")).sort();
    const tokens = b.core.values(b.model).filter((e) => e.kind !== "keyframes").map((e) => b.core.variableName(e.path, { prefix: "" }).slice(2).replace(/_/g, "-"));
    expect(got("variable")).toEqual([...RAW, ...tokens].sort());
    expect(got("function")).toEqual(["alpha", "keyframe", "mix", "token", "value"]);
  });
});
