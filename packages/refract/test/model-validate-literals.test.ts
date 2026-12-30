import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { CODES } from "../src/core/messages/codes";
import type { Message } from "../src/core/messages/index";
import { resolveExtends } from "../src/core/model/merge";
import { valuesOf } from "../src/core/model/refs";
import { buildRegistry } from "../src/core/model/registry";
import { buildTokens } from "../src/core/model/tokens";
import { validateLiterals } from "../src/core/model/validate-literals";
import { checkShape, formatPath } from "../src/core/schema/index";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";

// The reference examples import their helpers from the package's published name: here that is this package's source.
vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const grammarOf = (json: boolean) => (json ? RawThemeJson : RawTheme);

/** Builds the registry and the tokens, and returns what the earlier passes said (errors) and this pass's messages. */
function run(theme: R, o: { json?: boolean } = {}): { upstream: string[]; out: Message[] } {
  const grammar = grammarOf(o.json === true);
  const raw = { format: 2, ...theme } as never;
  const reg = buildRegistry(raw, { grammar });
  const tk = buildTokens(raw, reg.context, { grammar, units: {} });
  const upstream = [...reg.messages, ...tk.messages].filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);
  return { upstream, out: validateLiterals(raw, { context: reg.context, tokens: tk.tokens }, { grammar }) };
}
/** As `run`, with the registry and the tokens required to build clean (so what is reported is this pass's). */
function check(theme: R, o: { json?: boolean } = {}): Message[] {
  const r = run(theme, o);
  expect(r.upstream, "the registry and the tokens build clean").toEqual([]);
  return r.out;
}
const shapeOf = (theme: R, o: { json?: boolean } = {}) => checkShape(grammarOf(o.json === true), { format: 2, ...theme });
const shape = (theme: R, o: { json?: boolean } = {}) => shapeOf(theme, o).map((m) => `${m.code} ${m.path}`);
const summary = (ms: readonly { code: string; path: string }[]) => ms.map((m) => `${m.code} ${m.path}`);
const base = (extra: R = {}): R => ({ colors: { neutral: { ladder: "#64748b" }, ink: "#111111", ...(extra["colors"] ?? {}) }, layout: { spacing: { base: 4, lg: 24 } }, ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== "colors")) });
const css = (declarations: R, extra: R = {}): R => base({ components: { box: { css: declarations } }, ...extra });
const COMP = { css: { color: "red" } };

describe("1. a literal that is a token path", () => {
  it("every code this pass emits is registered, and an edit sits only on a fixable code", () => {
    for (const c of ["ref.literal-path", "ref.literal-var", "ref.literal-braced", "name.reserved", "name.clash"]) expect(CODES).toHaveProperty(c);
    for (const c of ["ref.literal-path", "ref.literal-var", "ref.literal-braced"]) expect((CODES as Record<string, { fixable?: true }>)[c]!.fixable).toBe(true);
    const all = [
      ...check(css({ color: "colors.ink", width: "var(--a)", border: "1px {colors.ink}" })),
      ...shapeOf(base({ layout: { spacing: { base: "colors.ink" } } })),
    ];
    expect(all.filter((m) => m.edit).length).toBeGreaterThanOrEqual(4);
    for (const m of all) if (m.edit) expect((CODES as Record<string, { fixable?: true }>)[m.code]!.fixable, m.code).toBe(true);
  });
  it("a theme with no such literal has no message", () => {
    expect(check(css({ color: { ref: "colors.ink" }, padding: "4px 8px", border: "1px solid red" }))).toEqual([]);
  });
  it("a css literal equal to a token path names the ref to write (TS spelling), and carries the edit as segments", () => {
    const m = check(css({ color: "colors.ink" }));
    expect(summary(m)).toEqual(["ref.literal-path components.box.css.color"]);
    expect(m[0]!.level).toBe("error");
    expect(m[0]!.problem).toBe('"colors.ink" is a token path written as a string, and a string is a literal');
    expect(m[0]!.fix).toBe('write ref("colors.ink") to read the token; for the text itself write { literal: "colors.ink" }');
    expect(m[0]!.edit).toEqual({ path: ["components", "box", "css", "color"], value: { ref: "colors.ink" } });
  });
  it("the JSON spelling names { ref } and the alias string", () => {
    const m = check(css({ color: "colors.ink" }), { json: true });
    expect(m[0]!.fix).toBe('write { "ref": "colors.ink" } or "{colors.ink}" to read the token; for the text itself write { literal: "colors.ink" }');
  });
  it("whitespace around it does not hide it", () => {
    const m = check(css({ color: " colors.ink " }));
    expect(summary(m)).toEqual(["ref.literal-path components.box.css.color"]);
    expect(m[0]!.edit!.value).toEqual({ ref: "colors.ink" });
  });
  it("a generated step is a token path too (a ladder's step, a scale's step)", () => {
    expect(summary(check(css({ color: "colors.neutral.500" })))).toEqual(["ref.literal-path components.box.css.color"]);
    expect(summary(check(css({ gap: "layout.spacing.lg" })))).toEqual(["ref.literal-path components.box.css.gap"]);
  });
  it("a join part, a token's own free string, a var fallback, an element's css and a mode cell are values too", () => {
    expect(summary(check(css({ width: { join: ["layout.spacing.lg"] } })))).toEqual(["ref.literal-path components.box.css.width.join[0]"]);
    expect(summary(check(base({ typography: { fontFamily: { body: "colors.ink" } } })))).toEqual(["ref.literal-path typography.fontFamily.body"]);
    expect(summary(check(css({ width: { var: "--w", fallback: "layout.spacing.lg" } })))).toEqual(["ref.literal-path components.box.css.width.fallback"]);
    expect(summary(check(base({ globals: { elements: { a: { css: { color: "colors.ink" } } } } })))).toEqual(["ref.literal-path globals.elements.a.css.color"]);
    const cell = base({ typography: { fontFamily: { body: { base: "serif", modes: { tone: { x: "colors.ink", y: "mono" } } } } } });
    expect(summary(check(cell))).toEqual(["ref.literal-path typography.fontFamily.body.modes.tone.x"]);
  });
  it("a component variable's value is a value, and a variable or a mode value named `literal` is no escape (the escape is the grammar's mark)", () => {
    const m = check(css({}, { components: { box: { css: {}, vars: { literal: "colors.ink", gap: "colors.ink" } } } }));
    expect(summary(m)).toEqual(["ref.literal-path components.box.vars.literal", "ref.literal-path components.box.vars.gap"]);
    expect(m[0]!.edit!.path).toEqual(["components", "box", "vars", "literal"]); // the one value, never the whole map
    const mode = base({ typography: { fontFamily: { body: { base: "serif", modes: { tone: { literal: "colors.ink" } } } } } });
    expect(summary(check(mode))).toEqual(["ref.literal-path typography.fontFamily.body.modes.tone.literal"]);
  });
  it("a brand's value is a value", () => {
    expect(summary(check(base({ brands: { ocean: { typography: { fontFamily: { body: "colors.ink" } } } } })))).toEqual(["ref.literal-path brands.ocean.typography.fontFamily.body"]);
  });
  it("not a path: text around it, a path that is no token, a group, CSS text", () => {
    expect(check(css({ border: "1px solid colors.ink", content: "colors.nothing", margin: "colors", width: "clamp(1rem, 2vw, 3rem)" }))).toEqual([]);
  });
  it("not a key and not metadata: only the marked value strings are compared", () => {
    const t = base();
    t["$description"] = "colors.ink";
    t["colors"]["ink"] = { base: "#111111", $description: "colors.neutral.500" };
    t["components"] = { "colors-ink": { css: { color: { ref: "colors.ink" } } } };
    expect(check(t)).toEqual([]);
  });
  it("Q599: { literal } escapes the path rule and the var( rule", () => {
    expect(check(css({ content: { literal: "colors.ink" }, width: { literal: "var(--a)" } }))).toEqual([]);
  });
  it("in JSON an alias string is a reference, not a literal; any other string is checked", () => {
    expect(check(css({ color: "{colors.ink}" }), { json: true })).toEqual([]);
    expect(summary(check(css({ color: "colors.ink" }), { json: true }))).toEqual(["ref.literal-path components.box.css.color"]);
  });
  it("one fault, one message: a typed slot says it from the shape check (with the edit), and the pass skips what the shape check reported", () => {
    const t = base({ layout: { spacing: { base: "colors.ink" } } });
    const m = shapeOf(t);
    expect(summary(m)).toEqual(["ref.literal-path layout.spacing.base"]);
    expect(m[0]!.edit).toEqual({ path: ["layout", "spacing", "base"], value: { ref: "colors.ink" } });
    expect(shape(base({ layout: { spacing: { base: "1.5x" } } }))).toEqual(["shape.pattern layout.spacing.base"]); // not path-shaped: the slot's own text
    const raw = { format: 2, ...css({ color: "colors.ink" }) } as never;
    const reg = buildRegistry(raw, { grammar: RawTheme });
    const tk = buildTokens(raw, reg.context, { grammar: RawTheme, units: {} });
    const told = [{ code: "ref.literal-path", level: "error", path: "components.box.css.color", problem: "x" }] as Message[];
    expect(validateLiterals(raw, { context: reg.context, tokens: tk.tokens }, { grammar: RawTheme, shape: told })).toEqual([]);
  });
  it("the grammar refuses the alias form in TS (ref.alias-in-ts), so this pass leaves it to it", () => {
    expect(shape(css({ color: "{colors.ink}" }))).toEqual(["ref.alias-in-ts components.box.css.color"]);
  });
  it("a path inside braces in a literal warns, prints the whole join, and carries the edit in a css declaration", () => {
    const m = check(css({ border: "2px solid {colors.ink} {nope}" }));
    expect(summary(m)).toEqual(["ref.literal-braced components.box.css.border"]);
    expect(m[0]!.level).toBe("warning");
    expect(m[0]!.fix).toBe('write { join: ["2px solid ", ref("colors.ink"), " {nope}"] }');
    expect(m[0]!.edit).toEqual({ path: ["components", "box", "css", "border"], value: { join: ["2px solid ", { ref: "colors.ink" }, " {nope}"] } });
    expect(check(css({ border: "2px solid {colors.nothing}" }))).toEqual([]);
    const elsewhere = check(base({ typography: { fontFamily: { body: "a {colors.ink}" } } }));
    expect(elsewhere[0]!.edit).toBeUndefined(); // the slot decides whether a join is a value there
  });
});

describe("2. var( in a literal, and the reserved names", () => {
  it("a literal with var( is an error that leads with the replacement; one var() is fixable, with its fallback", () => {
    const m = check(css({ width: "var(--card-w)", height: "var(--card-h, 4px)", margin: "calc(var(--x) * 2)" }));
    expect(summary(m)).toEqual(["ref.literal-var components.box.css.width", "ref.literal-var components.box.css.height", "ref.literal-var components.box.css.margin"]);
    expect(m[0]!.edit).toEqual({ path: ["components", "box", "css", "width"], value: { var: "--card-w" } });
    expect(m[0]!.fix).toBe('write { var: "--card-w" } (a theme token is ref("colors.brand"), a parent theme\'s is { external: "colors.brand" })');
    expect(m[1]!.edit!.value).toEqual({ var: "--card-h", fallback: "4px" });
    expect(m[2]!.edit).toBeUndefined(); // text around the variable needs a join the author composes
    expect(m[2]!.fix).toContain("inside a join");
  });
  it("whitespace, any case and an empty fallback are kept", () => {
    const m = check(css({ width: " var(--a) ", height: "VAR(--b)", margin: "var(--c,)" }));
    expect(m.map((x) => x.edit?.value)).toEqual([{ var: "--a" }, { var: "--b" }, { var: "--c", fallback: "" }]);
  });
  it("var(--_x) is a variable the build generates: no edit, a suggestion of local()", () => {
    const m = check(css({ width: "var(--_box-w)" }));
    expect(m[0]!.edit).toBeUndefined();
    expect(m[0]!.suggestions).toEqual([{ text: 'local("box-w") in a component\'s declaration' }]);
  });
  it("a token's own string is checked, and the right forms are not", () => {
    expect(summary(check(base({ typography: { fontFamily: { body: "var(--font)" } } })))).toEqual(["ref.literal-var typography.fontFamily.body"]);
    expect(check(css({ width: { var: "--card-w", fallback: "4px" }, height: { external: "layout.spacing.lg" } }))).toEqual([]);
  });
  it("--_ in a { var } name is the grammar's: name.reserved", () => {
    expect(shape(css({ width: { var: "--_card-root-width" } }))).toEqual(["name.reserved components.box.css.width.var"]);
    expect(shapeOf(css({ width: { var: "--_card-root-width" } }))[0]!.fix).toContain('local("card-root-width")');
    expect(shape(css({ width: { var: "--card-width" } }))).toEqual([]);
  });
  it("the grammar refuses a variable name starting with _ or -, and a custom property key", () => {
    expect(shape(css({}, { components: { box: { css: {}, vars: { _x: "1px" } } } }))).toEqual(["shape.pattern components.box.vars._x"]);
    expect(shape(css({ "--x": "1px" }))).toEqual(["name.custom-property components.box.css.--x"]);
  });
  it("DEFAULT is reserved for a token's child, in the grammar; default and Default too; a domain's own DEFAULT key is no child", () => {
    expect(shape(base({ colors: { accent: { base: "#0a5", DEFAULT: "#0b6" } } }))).toEqual(["name.reserved colors.accent.DEFAULT"]);
    expect(shape(base({ colors: { accent: { base: "#0a5", default: "#0b6" } } }))).toEqual(["name.reserved colors.accent.default"]);
    expect(shape(base({ colors: { accent: { base: "#0a5", Default: "#0b6" } } }))).toEqual(["name.reserved colors.accent.Default"]);
    expect(shapeOf(base({ colors: { accent: { base: "#0a5", DEFAULT: "#0b6" } } }))[0]!.problem).toContain('"DEFAULT" is reserved');
    // `colors.DEFAULT` is a token of the domain, not a token that is also a parent: nothing is shadowed
    expect(shape(base({ colors: { DEFAULT: "#222222" } }))).toEqual([]);
    expect(check(base({ colors: { DEFAULT: "#222222" } }))).toEqual([]);
  });
});

describe("3. two names with one kebab form, in every kind of name", () => {
  const pair = (a: string, b: string) => [a, b];
  // every kind is the shape check's now (kebabUnique), except a written mode's values (the registry's) and a state alias (one-spelling)
  const kinds: [string, R, string, string][] = [
    ["token", { colors: { iconBrand: "#111111", "icon-brand": "#222222" } }, "name.clash colors.icon-brand", "colors.iconBrand"],
    ["component", { components: { iconButton: COMP, "icon-button": COMP } }, "name.clash components.icon-button", "components.iconButton"],
    ["part", { components: { a: { parts: { fooBar: COMP, "foo-bar": COMP } } } }, "name.clash components.a.parts.foo-bar", "components.a.parts.fooBar"],
    ["axis", { components: { a: { css: {}, axes: { sizeX: pair("a", "b"), "size-x": pair("a", "b") } } } }, "name.clash components.a.axes.size-x", "components.a.axes.sizeX"],
    ["axis value (a list)", { components: { a: { css: {}, axes: { size: pair("aB", "a-b") } } } }, "name.clash components.a.axes.size[1]", "components.a.axes.size[0]"],
    ["axis value (a long form's values)", { components: { a: { css: {}, axes: { size: { values: pair("aB", "a-b") } } } } }, "name.clash components.a.axes.size.values[1]", "components.a.axes.size.values[0]"],
    ["axis value (a value map)", { components: { a: { css: {}, axes: { size: { aB: COMP, "a-b": COMP } } } } }, "name.clash components.a.axes.size.a-b", "components.a.axes.size.aB"],
    ["component variable", { components: { a: { css: {}, vars: { gapX: "1px", "gap-x": "2px" } } } }, "name.clash components.a.vars.gap-x", "components.a.vars.gapX"],
    ["component mixin", { components: { mixins: { grp: { xY: COMP, "x-y": COMP } } } }, "name.clash components.mixins.grp.x-y", "components.mixins.grp.xY"],
    ["domain mixin (a domain with no token of its own)", { effects: { mixins: { aB: COMP, "a-b": COMP } } }, "name.clash effects.mixins.a-b", "effects.mixins.aB"],
    ["mode", { modes: { toneX: pair("a", "b"), "tone-x": pair("a", "b") } }, "name.clash modes.tone-x", "modes.toneX"],
    ["mode (a token's table)", { colors: { a: { base: "#111111", modes: { toneX: { a: "#222222" }, "tone-x": { b: "#333333" } } } } }, "name.clash colors.a.modes.tone-x", "colors.a.modes.toneX"],
    ["mode value (a token's table)", { colors: { a: { base: "#111111", modes: { tone: { aB: "#222222", "a-b": "#333333" } } } } }, "name.clash colors.a.modes.tone.a-b", "colors.a.modes.tone.aB"],
    ["breakpoint", { breakpoints: { mdX: 700, "md-x": 800 } }, "name.clash breakpoints.md-x", "breakpoints.mdX"],
    ["container", { containers: { cardX: {}, "card-x": {} } }, "name.clash containers.card-x", "containers.cardX"],
    ["container size (shared)", { containers: { $sizes: { sizeA: 300, "size-a": 400 } } }, 'name.clash containers["$sizes"].size-a', 'containers["$sizes"].sizeA'],
    ["container size (own)", { containers: { card: { sizes: { sizeA: 300, "size-a": 400 } } } }, "name.clash containers.card.sizes.size-a", "containers.card.sizes.sizeA"],
    ["brand", { brands: { aB: { colors: { a: "#111111" } }, "a-b": { colors: { a: "#111111" } } } }, "name.clash brands.a-b", "brands.aB"],
  ];
  for (const [kind, theme, says, first] of kinds)
    it(`${kind}: one name.clash at the later name, the earlier one named in sources`, () => {
      const m = shapeOf(theme);
      expect(summary(m)).toEqual([says]);
      expect(m[0]!.sources).toEqual([{ path: first }]);
      expect(m[0]!.problem).toMatch(/^"[^"]+" and "[^"]+" print the same name \([^)]+\)$/);
    });
  it("a state alias says condition.one-spelling (its own code)", () => {
    expect(shape({ states: { busyX: [{ aria: "busy" }], "busy-x": [{ aria: "busy2" }] } })).toEqual(["condition.one-spelling states.busy-x"]);
  });
  it("a mode's written values: the registry says the same clash, with the earlier value in sources", () => {
    const raw = { format: 2, modes: { tone: pair("aB", "a-b") } } as never;
    expect(shape({ modes: { tone: pair("aB", "a-b") } })).toEqual([]);
    const m = buildRegistry(raw, { grammar: RawTheme }).messages;
    expect(summary(m)).toEqual(["name.clash modes.tone.values[1]"]);
    expect(m[0]!.problem).toBe('"a-b" and "aB" print the same name (a-b)');
    expect(m[0]!.sources).toEqual([{ path: "modes.tone.values[0]" }]);
  });
  it("a value listed twice says so, not a clash of names", () => {
    const m = shapeOf({ components: { a: { css: {}, axes: { size: ["sm", "sm"], n: [2, "2"] } } } });
    expect(m.map((x) => x.problem)).toEqual(['"sm" is written twice', '"2" is written twice']);
  });
  it("names that differ beyond case-folding are no clash: a_b and a-b, md and Md-x", () => {
    expect(shape({ breakpoints: { a_b: 700, "a-b": 900 }, components: { a: { ...COMP, axes: { size: ["sm", "md"] } } } })).toEqual([]);
  });
  it("this pass has no clash of its own: a theme of clashes gives it nothing", () => {
    expect(check({ breakpoints: { md: 700, lg: 900 }, components: { a: { ...COMP, axes: { size: ["sm", "md"] } } } })).toEqual([]);
  });
});

// ---- the reference examples

const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
const folders = existsSync(EXAMPLES) ? readdirSync(EXAMPLES, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "check" && d.name !== "node_modules").map((d) => d.name).sort() : [];
const found = folders.flatMap((d) => readdirSync(path.join(EXAMPLES, d)).filter((f) => f.endsWith(".ts") && !f.startsWith("_")).sort().map((f) => `${d}/${f}`));

/** The themes a file exports: the default, and each named export that extends a parent, with the parent merged in. */
async function themesOf(file: string): Promise<[string, R][]> {
  const mod = (await import(/* @vite-ignore */ path.join(EXAMPLES, file))) as R;
  const out: [string, R][] = [];
  for (const [name, v] of Object.entries(mod)) {
    if (name !== "default" && !(v && typeof v === "object" && "extends" in v)) continue;
    out.push([name, v && typeof v === "object" && "extends" in v ? (await resolveExtends(v, { grammar: RawTheme, load: () => ({}) })).theme : (v as R)]);
  }
  return out;
}
const at = (root: any, p: (string | number)[]) => p.slice(0, -1).reduce((n, s) => n[s], root); // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!existsSync(EXAMPLES))("the reference examples (acceptance 4)", () => {
  it("finds the example folders", () => {
    expect(folders.length).toBeGreaterThanOrEqual(15);
    expect(found.length).toBeGreaterThan(200);
  });
  // Each theme is mutated three ways at its first literal that takes the change: a token path, a var(, a path inside braces. A literal "takes" it when the
  // registry and the tokens still build with no error (a length slot refuses a path as text: the shape check owns that, so the next literal is tried).
  // The files with no literal that takes it are counted, with the reason, and the count is asserted: it can only grow by a decision.
  const noLiteral: string[] = []; // the theme writes no value string at all
  const refused: string[] = []; // every value string sits in a typed slot that refuses the text
  let mutated = 0;
  let themeCount = 0;
  for (const file of found) {
    it(file, async () => {
      const themes = await themesOf(file);
      themeCount += themes.length;
      expect(themes.length, `${file} exports a theme`).toBeGreaterThan(0);
      for (const [name, raw] of themes) {
        const baseline = run(raw);
        expect(baseline.upstream, `${file} [${name}] builds clean`).toEqual([]);
        expect(baseline.out, `${file} [${name}]: ${JSON.stringify(baseline.out)}`).toEqual([]);
        const reg = buildRegistry({ format: 2, ...raw } as never, { grammar: RawTheme });
        const tokens = buildTokens({ format: 2, ...raw } as never, reg.context, { grammar: RawTheme, units: {} }).tokens;
        const target = tokens[tokens.length - 1]?.path;
        const places = valuesOf(raw, RawTheme).filter((v) => v.kind === "literal" && !v.escaped);
        if (places.length === 0 || target === undefined) {
          noLiteral.push(`${file} [${name}]`);
          continue;
        }
        const to: [string, (p: string) => string, (m: Message[], at: string) => void][] = [
          ["a token path", () => target, (m, at) => expect(summary(m), "a path").toEqual([`ref.literal-path ${at}`])],
          ["var(", () => "var(--zzqq)", (m, at) => expect(summary(m), "var(").toEqual([`ref.literal-var ${at}`])],
          ["a path in braces", () => `1px {${target}}`, (m, at) => expect(summary(m), "braced").toEqual([`ref.literal-braced ${at}`])],
        ];
        let any = false;
        for (const [, make, expectOne] of to) {
          for (const place of places.slice(0, 80)) {
            const copy = structuredClone(raw);
            at(copy, place.path)[place.path[place.path.length - 1]!] = make(place.text);
            const bad = run(copy);
            if (bad.upstream.length > 0) continue;
            expectOne(bad.out, formatPath(place.path));
            expect(bad.out.every((m) => m.edit === undefined || CODES[m.code as keyof typeof CODES].fixable === true)).toBe(true);
            any = true;
            mutated++;
            break;
          }
          if (!any) break;
        }
        if (!any) refused.push(`${file} [${name}]`);
      }
    });
  }
  it("the mutation ran on nearly every file, and the rest are named", () => {
    expect(mutated, "mutations that ran: three for each theme with a literal").toBe(3 * (themeCount - noLiteral.length));
    // no value string at all: the theme is only registry, names or keys
    expect(noLiteral.length, `no literal: ${noLiteral.join(", ")}`).toBe(NO_LITERAL);
    // a value string in a typed slot only (a length, an easing): the shape check owns the refusal
    expect(refused, "no theme has literals that all refuse the change").toEqual([]);
  });

  // In JSON a whole alias string is a reference: set to a path it gives no message of this pass, where the same text in TS is an error.
  it("a JSON alias string is a reference, never a literal (one example, both grammars)", async () => {
    const raw = structuredClone((await themesOf(found.find((f) => f.startsWith("components/"))!))[0]![1]);
    const place = valuesOf(raw, RawTheme).find((v) => v.kind === "literal" && !v.escaped && run(raw).upstream.length === 0)!;
    const copy = structuredClone(raw);
    at(copy, place.path)[place.path[place.path.length - 1]!] = "{colors.ink}";
    const out = run(copy, { json: true }).out;
    expect(out.filter((m) => m.code.startsWith("ref.literal"))).toEqual([]);
  });

  // An example whose comment shows one of the errors on purpose: the comment is quoted (`says`, checked to be in the file), and the error is made from the example.
  it("child-themes/08: a literal string that contains var( is an error", async () => {
    const file = "child-themes/08-external-tokens.ts";
    const says = "A literal string that contains `var(` is an error";
    expect(readFileSync(path.join(EXAMPLES, file), "utf8").includes(says), `${file} says: ${says}`).toBe(true);
    const raw = structuredClone((await themesOf(file))[0]![1]);
    raw["components"] = { ...raw["components"], probe: { css: { width: "var(--mat-sys-surface)" } } };
    const r = run(raw);
    expect(r.upstream).toEqual([]);
    expect(summary(r.out)).toEqual(["ref.literal-var components.probe.css.width"]);
    expect(r.out[0]!.edit).toEqual({ path: ["components", "probe", "css", "width"], value: { var: "--mat-sys-surface" } });
  });
});
// the 45 themes whose values are numbers, references, lists and generators only (a token scale, a mode table of numbers): nothing to mutate, and their baseline still passes
const NO_LITERAL = 45;
