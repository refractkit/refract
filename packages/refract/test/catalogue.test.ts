// M1.T3.S9: the catalogue (spec 72 section 5): each subsystem's rows, core's base, the merged and checked catalogue, the override resolver (109a); a `css` value read against its
// property's kind, the number rule, lists, and the shadow reader checks of P18 (109b).
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { catalogueOf, defineSubsystem, mergeCatalogue, resolveOverride, token, UNITLESS, CSS_ANGLE } from "../src/core/index";
import { CORE_SUBSYSTEM } from "../src/core/registry";
import { CSS_LIST } from "../src/core/grammar/index";
import { ref } from "../src/index";
import { catalogueData } from "../src/core/catalogue-data";
import { utilityNames } from "../src/core/names/utility";
import { unitDefaults } from "../src/core/subsystem";
import { SUBSYSTEMS } from "../src/subsystems/index";
import type { Subsystem } from "../src/core/index";

const NONE = { adapters: [] } as unknown as RefractConfig;
const cat = catalogueOf(SUBSYSTEMS);
const e = (p: string) => cat.entries[p]!;
/** A toy subsystem `k` with one length slot `a`, and the catalogue given. */
const toy = (k: string, catalogue: Record<string, unknown>, extra: Record<string, unknown> = {}): Subsystem => defineSubsystem({ key: k, schema: { a: token("length"), b: token("length") }, catalogue, ...extra } as never) as Subsystem;

describe("109a. the rows", () => {
  it("each subsystem lists the properties it is about (P16), core the rest", () => {
    const owners = new Map<string, string[]>();
    for (const x of Object.values(cat.entries)) owners.set(x.owner, [...(owners.get(x.owner) ?? []), x.property]);
    expect([...owners.keys()].sort()).toEqual(["animation", "borders", "colors", "core", "effects", "layout", "typography"]);
    expect(e("zIndex")).toMatchObject({ owner: "effects", kind: "integer" });
    expect(e("borderColor")).toMatchObject({ owner: "borders", kind: "colour", domains: ["colors"] });
    expect(e("textDecorationColor").owner).toBe("typography");
    expect(e("display").owner).toBe("core");
    expect(Object.keys(cat.entries).length).toBeGreaterThan(150);
  });
  it("a short names its domains, family and keywords", () => {
    expect(e("padding").shorts).toEqual([{ short: "p", properties: ["padding"], domains: ["layout.spacing"], family: "spacing" }]);
    expect(e("margin").keywords).toEqual({ auto: "auto" });
    expect(e("width").domains).toEqual(["layout.sizes", "layout.spacing"]);
    expect(e("width").keywords).toMatchObject({ full: "100%", screen: "100vw", "1-2": "50%", fit: "fit-content" });
    expect(e("height").keywords).toMatchObject({ screen: "100vh" });
    expect(e("aspectRatio").keywords).toEqual({ auto: "auto", square: "1/1", video: "16/9" });
    expect(e("flex").keywords).toMatchObject({ "flex-1": "1 1 0%", "flex-none": "none" });
    expect(e("justifyContent").keywords).toMatchObject({ "justify-between": "space-between" });
  });
  it("a short that sets two properties names them (F5): size, rounded-t", () => {
    expect(e("width").shorts.find((s) => s.short === "size")!.properties).toEqual(["width", "height"]);
    expect(e("borderTopLeftRadius").shorts.find((s) => s.short === "rounded-t")!.properties).toEqual(["borderTopLeftRadius", "borderTopRightRadius"]);
    expect(e("borderBottomLeftRadius").shorts.find((s) => s.short === "rounded-b")!.properties).toEqual(["borderBottomLeftRadius", "borderBottomRightRadius"]);
  });
  it("a property with several utilities lists each short with its own wrap and domain (filter)", () => {
    expect(e("filter").shorts).toEqual([
      { short: "drop-shadow", properties: ["filter"], wrap: "drop-shadow", domains: ["effects.shadow"], family: "shadows" },
      { short: "blur", properties: ["filter"], wrap: "blur", domains: ["effects.blur"], family: "filters" },
    ]);
    expect(e("backdropFilter").shorts[0]).toMatchObject({ short: "backdrop-blur", wrap: "blur" });
  });
  it("all three shadow shorts read effects.shadow (F4)", () => {
    expect([e("boxShadow"), e("textShadow")].map((x) => x.domains)).toEqual([["effects.shadow"], ["effects.shadow"]]);
    expect(e("filter").shorts[0]!.domains).toEqual(["effects.shadow"]);
  });
  it("rows with no short are atoms by full path; core's kind-only rows have no domain", () => {
    for (const p of ["animationDuration", "animationDelay", "animationTimingFunction", "animationName", "backgroundImage", "transitionProperty"]) expect(e(p).shorts, p).toEqual([]);
    expect(e("backgroundImage")).toMatchObject({ kind: "gradient", list: true, domains: ["effects.gradient"] });
    for (const p of ["blockSize", "inlineSize", "columnWidth"]) {
      expect(e(p), p).toMatchObject({ owner: "core", kind: "length", shorts: [] });
      expect(e(p).domains).toBeUndefined();
    }
    expect(["flexBasis", "marginBlockStart", "borderStartStartRadius", "textIndent"].map((p) => e(p).owner)).toEqual(["layout", "layout", "borders", "typography"]);
    expect(["flexGrow", "flexShrink", "order"].map((p) => e(p).kind)).toEqual(["number", "number", "number"]);
  });
  it("the list set is P15's, and the number rule's sets agree with the kinds (Q560, Q629)", () => {
    expect(Object.values(cat.entries).filter((x) => x.list).map((x) => x.property).sort()).toEqual([...CSS_LIST].sort());
    for (const x of Object.values(cat.entries)) {
      if (["opacity", "integer", "number", "fontWeight", "lineHeight", "ratio"].includes(x.kind ?? "")) expect(UNITLESS.has(x.property), x.property).toBe(true);
      if (x.kind === "length") expect(UNITLESS.has(x.property), x.property).toBe(false);
    }
    for (const p of Object.keys(CSS_ANGLE)) expect(cat.entries[p]).toBeUndefined();
    // the unit by property is read from the catalogue's kind (time: ms) and the slot's default (css-number-units.test.ts), not from a list of names
    expect(unitDefaults(SUBSYSTEMS)).toMatchObject({ "typography.letterSpacing": "em", "typography.fontSize": "rem" });
  });
});

/**
 * The catalogue's conformance checks (Q691: a suite over the registered subsystems, not start-up; the build ships only `mergeCatalogue`). Returns the faults, each naming both owners:
 * a short of one name sets one property set (compared as a set) and reads domains that do not overlap (`colors` overlaps `colors.brand`), a keyword class has one owner and is no short,
 * every kind and every domain exists.
 */
function checkCatalogue(subsystems: readonly Subsystem[]): string[] {
  const all = [CORE_SUBSYSTEM, ...subsystems];
  const kinds = new Set(all.flatMap((x) => Object.keys(x.kinds ?? {})));
  const slots = new Map(all.map((x) => [x.key, x.schema]));
  const out: string[] = [];
  const cat = mergeCatalogue(all);
  const who = (e: { property: string; owner: string }) => `${e.property} (${e.owner})`;
  const overlap = (a: string, b: string) => a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);
  const uses: [string, (typeof cat.entries)[string], (typeof cat.entries)[string]["shorts"][number]][] = [];
  const classes = new Map<string, (typeof cat.entries)[string]>();
  for (const e of Object.values(cat.entries)) {
    if (e.kind !== undefined && !kinds.has(e.kind)) out.push(`${who(e)} has the kind "${e.kind}", which no subsystem or core declares`);
    for (const d of new Set([...(e.domains ?? []), ...e.shorts.flatMap((x) => x.domains)])) {
      const [head, slot] = d.split(".");
      const schema = slots.get(head!);
      if (schema === undefined || (slot !== undefined && schema[slot] === undefined && schema["*"] === undefined)) out.push(`${who(e)} reads the domain "${d}", which is not a token slot`);
    }
    for (const x of e.shorts) uses.push([x.short, e, x]);
    const names = e.shorts.length === 0 ? Object.keys(e.keywords ?? {}) : e.shorts.flatMap((x) => Object.keys(x.keywords ?? {}).map((k) => `${x.short}-${k}`));
    for (const c of names) {
      const o = classes.get(c);
      if (o !== undefined && o !== e) out.push(`the class "${c}" is made by both ${who(o)} and ${who(e)}`);
      classes.set(c, e);
    }
  }
  for (const [i, [short, a, x]] of uses.entries())
    for (const [short2, b, y] of uses.slice(i + 1)) {
      if (short !== short2) continue;
      if ([...x.properties].sort().join() === [...y.properties].sort().join()) out.push(`the short "${short}" is listed twice for ${x.properties.join(", ")}: by ${who(a)} and by ${who(b)}`);
      // one pair is let through: `decoration-2` is a thickness, a number no token names, and `decoration-ink` a colour; the colour's domain has nothing to meet
      else if (!(short === "decoration" && a.property === "textDecorationThickness" && b.property === "textDecorationColor" && x.domains.length === 0 && a.bare) && (x.domains.length === 0 || y.domains.length === 0 || x.domains.some((d) => y.domains.some((f) => overlap(d, f)))))
        out.push(`the short "${short}" is the short of both ${who(a)} and ${who(b)}, and they read the same domain`);
    }
  for (const [short, e] of uses.map(([n, e]) => [n, e] as const)) {
    const o = classes.get(short);
    if (o !== undefined) out.push(`the short "${short}" of ${who(e)} is also a keyword class of ${who(o)}`);
  }
  return out;
}

describe("109a. the conformance checks over the registered subsystems (Q691)", () => {
  const sh = (property: string, short: string, domains: string[], extra: Record<string, unknown> = {}) => ({ [property]: { shorts: [short], domains, ...extra } });
  it("the shipped catalogue is clean, and a short is shared across domains on purpose", () => {
    expect(checkCatalogue(SUBSYSTEMS)).toEqual([]);
    expect(checkCatalogue([toy("a", sh("gap", "text", ["a.a"])), toy("b", sh("inset", "text", ["b.a"]))])).toEqual([]);
  });
  it("two shorts of one name that read one domain clash, and the error names both", () => {
    expect(checkCatalogue([toy("a", sh("gap", "g", ["a.a"])), toy("b", sh("inset", "g", ["a.a"]))])).toEqual(['the short "g" is the short of both gap (a) and inset (b), and they read the same domain']);
  });
  it("domains overlap by prefix: a domain and one under it", () => {
    expect(checkCatalogue([toy("a", sh("gap", "g", ["a"])), toy("b", sh("inset", "g", ["a.b"]))])).toHaveLength(1);
  });
  it("a short with no domain clashes with any other of its name", () => {
    expect(checkCatalogue([toy("a", { gap: { shorts: ["g"] } }), toy("b", sh("inset", "g", ["b.a"]))])).toHaveLength(1);
  });
  it("one short listed twice for one property set, in any order", () => {
    const two = (props: string[]) => toy("b", { x: { shorts: [{ short: "g", properties: props }], domains: ["b.a"] } });
    expect(checkCatalogue([toy("a", { x2: { shorts: [{ short: "g", properties: ["p", "q"] }], domains: ["a.a"] } }), two(["q", "p"])])).toEqual(['the short "g" is listed twice for p, q: by x2 (a) and by x (b)']);
  });
  it("a subsystem may say since which release a name is there, on the property or on the short, or leave it out", () => {
    const data = catalogueData([
      toy("a", { gap: { shorts: ["g", { short: "gg", since: "0.10.0" }], domains: ["a.a"], family: "layout", since: "0.9.0" } }),
      toy("b", { inset: { shorts: ["g", "gg"], domains: ["b.a"], family: "layout" }, top: { shorts: ["gg"], domains: ["c.a"], family: "layout", since: "0.9.0" } }),
    ] as Subsystem[]);
    expect(data.properties["gap"]).toMatchObject({ since: "0.9.0", shorts: [{ short: "g" }, { short: "gg", since: "0.10.0" }] });
    expect(data.properties["gap"]!.shorts[0]).not.toHaveProperty("since");
    const of = (tokens: string[]) => utilityNames({ layout: true }, data, tokens).names.filter((n) => /^gg?-/.test(n.value)).map((n) => `${n.value} ${n.property}`);
    // the one that says nothing is of the first release; 0.9.0 is before 0.10.0
    expect(of(["a.a.x", "b.a.x"])).toEqual(["g-x inset", "gg-x inset"]);
    expect(of(["a.a.x", "c.a.x"]).sort()).toEqual(["g-x gap", "gg-x top"]);
  });
  it("two keyword classes of one name clash", () => {
    expect(checkCatalogue([toy("a", { gap: { keywords: { "x-y": "1" } } }), toy("b", sh("inset", "x", ["b.a"], { keywords: { y: "1" } }))])).toEqual(['the class "x-y" is made by both gap (a) and inset (b)']);
    expect(checkCatalogue([toy("a", { gap: { keywords: { block: "1" } } })])).toEqual(['the class "block" is made by both display (core) and gap (a)']);
  });
  it("a short that is a keyword class of another property", () => {
    expect(checkCatalogue([toy("a", { gap: { keywords: { hidden: "1" } } }), toy("b", sh("inset", "hidden", ["b.a"]))]).join()).toContain('the short "hidden" of inset (b) is also a keyword class of');
  });
  it("a kind or a domain that does not exist", () => {
    expect(checkCatalogue([toy("a", { gap: { kind: "lenght" } })])).toEqual(['gap (a) has the kind "lenght", which no subsystem or core declares']);
    expect(checkCatalogue([toy("a", sh("gap", "g", ["a.zz"]))])).toEqual(['gap (a) reads the domain "a.zz", which is not a token slot']);
    expect(checkCatalogue([toy("a", { gap: { domains: ["nope.x"] } })])).toHaveLength(1);
  });
  it("merging is pure and unchecked: a property listed by two owners keeps the first", () => {
    expect(mergeCatalogue([toy("a", { gap: { family: "one" } }), toy("b", { gap: { family: "two" } })]).entries["gap"]).toMatchObject({ owner: "a", family: "one" });
  });
  it("the whole class list, short-keyword pairs and bare classes, as written (a wrong class shows here)", () => {
    const classes = Object.values(cat.entries).flatMap((x) => (x.shorts.length === 0 ? Object.keys(x.keywords ?? {}) : x.shorts.flatMap((s) => Object.keys(s.keywords ?? {}).map((k) => `${s.short}-${k}`)))).sort();
    expect(classes).toMatchSnapshot();
    expect(classes).toEqual(expect.arrayContaining(["whitespace-nowrap", "whitespace-pre-wrap", "max-w-none", "max-h-none", "w-auto", "min-w-auto", "size-full", "w-screen", "text-current", "border-solid", "grow", "shrink-0"]));
    for (const bad of ["nowrap", "pre", "size-screen", "max-w-auto", "max-h-auto", "size-1-2"]) expect(classes, bad).not.toContain(bad);
  });
});

describe("109a. the override-string resolver (Q692)", () => {
  const has = (p: string) => ["layout.spacing.lg", "layout.spacing.a.b", "layout.sizes.card", "colors.brand.500", "layout.spacing.brand.500", "brand.500"].includes(p);
  it("a bare name is a token of the first default domain, else a keyword", () => {
    expect(resolveOverride(cat, "padding", "lg", has)).toEqual({ path: "layout.spacing.lg" });
    expect(resolveOverride(cat, "margin", "auto", has)).toEqual({ keyword: "auto" });
    expect(resolveOverride(cat, "width", "screen", has)).toEqual({ keyword: "100vw" });
    expect(resolveOverride(cat, "width", "wide", has)).toEqual({ error: expect.stringContaining('"wide" is not a token of layout.sizes') });
  });
  it("a dotted name is tried relative to the domain, then as a full path, each checked", () => {
    expect(resolveOverride(cat, "padding", "a.b", has)).toEqual({ path: "layout.spacing.a.b" });
    expect(resolveOverride(cat, "padding", "layout.sizes.card", has)).toEqual({ path: "layout.sizes.card" });
    expect(resolveOverride(cat, "color", "brand.500", (p) => p === "colors.brand.500")).toEqual({ path: "colors.brand.500" });
    expect(resolveOverride(cat, "color", "colors.brand.500", has)).toEqual({ path: "colors.brand.500" });
  });
  it("an unknown full path is an error, not passed through", () => {
    expect(resolveOverride(cat, "padding", "nope.nope", has)).toEqual({ error: expect.stringContaining('"nope.nope" is no token of layout.spacing and no full path of one') });
    expect(resolveOverride(cat, "padding", "1.5", has)).toHaveProperty("error");
  });
  it("both a relative and a full token existing is an error naming both", () => {
    expect(resolveOverride(cat, "padding", "brand.500", has)).toEqual({ error: expect.stringContaining('"brand.500" is both layout.spacing.brand.500 and the full path brand.500') });
  });
  it("an unknown name names the domain it looked in; a property with no domain, or none listed", () => {
    expect(resolveOverride(cat, "padding", "xl", has)).toEqual({ error: expect.stringMatching(/"xl" is not a token of layout\.spacing, the default domain of padding/) });
    expect(resolveOverride(cat, "columnWidth", "lg", has)).toEqual({ error: "columnWidth has no default domain: write the token's full path" });
    expect(resolveOverride(cat, "bogus", "lg", has)).toEqual({ error: '"bogus" is not a CSS property the catalogue lists' });
  });
  it("a property whose shorts read different domains (filter) takes full paths only", () => {
    expect(resolveOverride(cat, "filter", "lg", (p) => p === "effects.shadow.lg")).toEqual({ error: expect.stringContaining("filter reads effects.shadow and effects.blur: write the full path") });
    expect(resolveOverride(cat, "filter", "effects.shadow.lg", (p) => p === "effects.shadow.lg")).toEqual({ path: "effects.shadow.lg" });
    expect(resolveOverride(cat, "filter", "effects.shadow.zz", () => false)).toHaveProperty("error");
  });
});

// ---- 109b

const shadowOf = (o: Record<string, unknown> = {}) => ({ offsetY: 1, blur: 2, color: ref("colors.ink"), ...o });
const THEME = {
  colors: { ink: "#111111" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } },
  effects: {
    opacity: { half: 0.5 },
    zIndex: { top: 10 },
    shadow: {
      soft: shadowOf(),
      ring: shadowOf({ spread: 3 }),
      zero: shadowOf({ spread: 0 }),
      inner: shadowOf({ inset: true }),
      two: [shadowOf(), shadowOf({ offsetY: 4, blur: 8 })],
    },
  },
  animation: { duration: { base: "200ms" } },
};
const run = async (css: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  (await build({ format: 2, ...THEME, ...extra, components: { box: { css } } } as never, NONE)).messages.filter((m) => m.level === "error").map((m) => ({ code: m.code, path: m.path, problem: m.problem, fix: m.fix }));

describe("109b. a css reference against the property's kind (Q640)", () => {
  it("a token of another kind is an error at the reference", async () => {
    expect(await run({ color: ref("layout.spacing.md") })).toEqual([
      { code: "value.kind-mismatch", path: "components.box.css.color.ref", problem: "color takes a colour value and reads layout.spacing.md, a length token", fix: "read a colour token here (colors.…), or write the value" },
    ]);
  });
  it("the right kinds pass: colours, lengths, opacity, z-index, durations, shadows", async () => {
    expect(
      await run({ color: ref("colors.ink"), backgroundColor: ref("colors.ink"), padding: ref("layout.spacing.md"), gap: ref("layout.spacing.sm"), opacity: ref("effects.opacity.half"), zIndex: ref("effects.zIndex.top"), transitionDuration: ref("animation.duration"), boxShadow: ref("effects.shadow.soft") }),
    ).toEqual([]);
  });
  it("number-likes are directional (Q690): an integer property reads integers only, a number property any number-like, an opacity a plain number", async () => {
    expect((await run({ zIndex: ref("effects.opacity.half") })).map((m) => m.code)).toEqual(["value.kind-mismatch"]);
    expect(await run({ zIndex: ref("effects.zIndex.top") })).toEqual([]);
    expect(await run({ order: ref("effects.zIndex.top"), flexGrow: ref("effects.opacity.half") })).toEqual([]);
    expect((await run({ aspectRatio: ref("effects.opacity.half") })).map((m) => m.code)).toEqual(["value.kind-mismatch"]); // a ratio reads a ratio or a plain number
    expect((await run({ opacity: ref("layout.spacing.md") })).map((m) => m.code)).toEqual(["value.kind-mismatch"]);
    expect((await run({ padding: ref("colors.ink") })).map((m) => m.problem)).toEqual(["padding takes a length value and reads colors.ink, a colour token"]);
  });
  it("the colour longhands of core's base are typed too (no domain)", async () => {
    expect((await run({ borderTopColor: ref("layout.spacing.md") })).map((m) => m.code)).toEqual(["value.kind-mismatch"]);
    expect(await run({ borderTopColor: ref("colors.ink") })).toEqual([]);
  });
  it("a list item is read too, at its own place", async () => {
    const got = await run({ boxShadow: [ref("effects.shadow.soft"), ref("colors.ink")] });
    expect(got.map((m) => [m.code, m.path])).toEqual([["value.kind-mismatch", "components.box.css.boxShadow[1].ref"]]);
  });
  it("a reference inside a join, or a property the catalogue does not list, is not checked", async () => {
    expect(await run({ border: { join: ["1px solid ", ref("colors.ink")] }, padding: { join: [ref("colors.ink"), "px"] }, outline: ref("layout.spacing.md") })).toEqual([]);
  });
  it("a derivation is read by its head", async () => {
    expect(await run({ color: { ref: "layout.spacing.md", modifiers: [{ multiply: 2 }] } })).toHaveLength(1);
    expect(await run({ padding: { ref: "layout.spacing.md", modifiers: [{ multiply: { ref: "colors.ink" } }] } }).then((m) => m.map((x) => x.code))).not.toContain("value.kind-mismatch");
  });
  it("a JSON alias string is a reference", async () => {
    const r = await build({ format: 2, ...THEME, components: { box: { css: { color: "{layout.spacing.md}" } } } } as never, NONE, { json: true });
    expect(r.messages.filter((m) => m.code === "value.kind-mismatch").map((m) => m.path)).toEqual(["components.box.css.color"]);
  });
  it("a mixin's, a variant's and a keyframe step's css are read the same way", async () => {
    const bad = { color: ref("layout.spacing.md") };
    const paths = async (components: unknown, extra: Record<string, unknown> = {}) =>
      (await build({ format: 2, ...THEME, ...extra, components } as never, NONE)).messages.filter((m) => m.code === "value.kind-mismatch").map((m) => m.path);
    expect(await paths({ mixins: { m: { css: bad } } })).toEqual(["components.mixins.m.css.color.ref"]);
    expect(await paths({ box: { axes: { tone: { solid: { css: bad } } } } })).toHaveLength(1);
    expect(await paths({ box: { states: { hover: { css: bad } } } })).toEqual(["components.box.states.hover.css.color.ref"]);
    const kf = await build({ format: 2, ...THEME, animation: { keyframes: { spin: { from: bad, to: { color: ref("colors.ink") } } } } } as never, NONE);
    expect(kf.messages.filter((m) => m.code === "value.kind-mismatch").map((m) => m.path)).toEqual(["animation.keyframes.spin.from.color.ref"]);
  });
});

describe("109b. numbers in css (Q560)", () => {
  it("numbers pass where the kind takes one", async () => {
    expect(await run({ padding: 8, marginTop: -4, zIndex: 3, opacity: 0.5, lineHeight: 1.5, fontSize: 18, letterSpacing: -0.02, transitionDuration: 200, gridRow: 2, order: 1 })).toEqual([]);
  });
  it("an angle property with a bare number is an error that says the unit", async () => {
    expect(await run({ rotate: 45 })).toEqual([{ code: "value.kind-mismatch", path: "components.box.css.rotate", problem: "rotate takes an angle with its unit, not a number", fix: 'write rotate: "45deg"' }]);
    expect((await run({ offsetRotate: 3 })).map((m) => m.fix)).toEqual(['write offsetRotate: "3deg"']);
    expect(await run({ rotate: "45deg" })).toEqual([]);
  });
  it("a function-valued property with a number names the function form, once", async () => {
    const got = await run({ filter: 4 });
    expect(got).toHaveLength(1);
    expect(got[0]!.fix).toContain('filter: "blur(4px)"');
  });
  it("a property that is not a number's takes none, naming the kind", async () => {
    expect(await run({ color: 5 })).toEqual([{ code: "value.kind-mismatch", path: "components.box.css.color", problem: "color takes a colour, not a number", fix: "write color as a string, or read a colour token with ref()" }]);
    expect((await run({ boxShadow: [3] })).map((m) => m.path)).toEqual(["components.box.css.boxShadow[0]"]);
  });
});

describe("109b. lists (P15)", () => {
  it("a list on a list property passes; elsewhere it is an error", async () => {
    expect(await run({ boxShadow: [ref("effects.shadow.soft"), "0 0 1px red"], transition: ["color 1s", "opacity 2s"] })).toEqual([]);
    const got = await run({ transitionProperty: ["color", "opacity"] });
    expect(got).toHaveLength(1);
    expect(got[0]!.fix).toMatch(/"color, opacity"/);
  });
});

describe("109b. a shadow read by textShadow or filter (P18, Q559 A)", () => {
  it("a layer with a spread or inset: true is an error naming the layer", async () => {
    expect(await run({ textShadow: ref("effects.shadow.ring") })).toEqual([
      { code: "value.unprintable", path: "components.box.css.textShadow.ref", problem: "textShadow reads effects.shadow.ring, and its layer has a spread, which textShadow does not print", fix: "read a shadow with no spread and no inset in textShadow, or read it with boxShadow" },
    ]);
    expect((await run({ textShadow: ref("effects.shadow.inner") })).map((m) => m.problem)).toEqual(["textShadow reads effects.shadow.inner, and its layer has inset: true, which textShadow does not print"]);
  });
  it("a literal 0 spread is nothing (P11), and boxShadow takes any layer", async () => {
    expect(await run({ textShadow: ref("effects.shadow.zero") })).toEqual([]);
    expect(await run({ textShadow: ref("effects.shadow.soft") })).toEqual([]);
    expect(await run({ boxShadow: ref("effects.shadow.ring") })).toEqual([]);
  });
  it("a spread that is a reference counts", async () => {
    const r = await run({ textShadow: ref("effects.shadow.glow") }, { effects: { ...THEME.effects, shadow: { glow: shadowOf({ spread: ref("layout.spacing.sm") }) } } });
    expect(r.map((m) => m.code)).toEqual(["value.unprintable"]);
  });
  it("filter reads the shadow inside a drop-shadow() join, and takes one layer", async () => {
    const drop = (p: string) => ({ join: ["drop-shadow(", ref(p), ")"] });
    expect(await run({ filter: drop("effects.shadow.soft") })).toEqual([]);
    expect((await run({ filter: drop("effects.shadow.ring") })).map((m) => m.path)).toEqual(["components.box.css.filter.join[1].ref"]);
    expect((await run({ filter: drop("effects.shadow.two") })).map((m) => m.problem)).toEqual(["filter reads effects.shadow.two, and it is a list of 2 layers, and filter takes one drop-shadow()"]);
  });
  it("a list names the layer that has the fault", async () => {
    const r = await run({ textShadow: ref("effects.shadow.many") }, { effects: { ...THEME.effects, shadow: { many: [shadowOf(), shadowOf({ offsetY: 4, spread: 2 })] } } });
    expect(r.map((m) => m.problem)).toEqual(["textShadow reads effects.shadow.many, and layer 2 has a spread, which textShadow does not print"]);
  });
  it("by value, per mode: a mode's layer is read, and the message names the mode", async () => {
    const shadow = { m: { base: shadowOf(), modes: { theme: { dark: shadowOf({ spread: 2 }) } } } };
    const r = await run({ textShadow: ref("effects.shadow.m") }, { modes: { theme: ["light", "dark"] }, effects: { ...THEME.effects, shadow } });
    expect(r.map((m) => m.problem)).toEqual(["textShadow reads effects.shadow.m, and its layer has a spread, which textShadow does not print under mode theme=dark"]);
  });
  it("a followed alias reads the target's mode cells too", async () => {
    const shadow = { m: { base: shadowOf(), modes: { theme: { dark: shadowOf({ spread: 2 }) } } }, alias: ref("effects.shadow.m") };
    const r = await run({ textShadow: ref("effects.shadow.alias") }, { modes: { theme: ["light", "dark"] }, effects: { ...THEME.effects, shadow } });
    expect(r.map((m) => m.problem)).toEqual(["textShadow reads effects.shadow.alias, and its layer has a spread, which textShadow does not print under mode theme=dark"]);
  });
  it("a shadow that is a reference to another is followed", async () => {
    const r = await run({ textShadow: ref("effects.shadow.alias") }, { effects: { ...THEME.effects, shadow: { ring: shadowOf({ spread: 3 }), alias: ref("effects.shadow.ring") } } });
    expect(r.map((m) => m.code)).toEqual(["value.unprintable"]);
  });
});
