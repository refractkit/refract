// Step 93 (M1.T2.S11): the child-theme and brand rules the merge left as seams: `$replace` acts, additions are listed, a hidden base and
// a re-seed warn, a scale merges into the parent's full form, container sizes belong to a white-label child, brands merge like a child.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { CODES } from "../src/core/messages/codes";
import type { Message } from "../src/core/messages/index";
import { buildMerged, checkMerged, mergeBrands as mergeBrandsOf, mergeTheme, resolveExtends } from "../src/core/model/merge";
import type { BrandMerge, BuiltResult, MergeResult, ResolveResult } from "../src/core/model/merge";
import { RawTheme } from "../src/subsystems/index";

// The reference examples import their helpers from the package's published name: here that is this package's source.
vi.mock("@refractkit/core", async () => await import("../src/index"));

const grammar = RawTheme;
type D = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const theme = (o: object): D => ({ format: 2, ...o });
/** The results with their themes typed loosely, so a test reads `r.theme["colors"].brand`. */
type Loose<R extends { theme: unknown }> = Omit<R, "theme"> & { theme: D };
type LooseBrands = { brands: (Omit<BrandMerge, "theme"> & { theme: D })[]; messages: Message[] };
const merge = (parent: object, child: object, more: object = {}) => mergeTheme(parent, child, { grammar, ...more }) as Loose<MergeResult>;
const mergeBrands = (theme: object, more: object = {}) => mergeBrandsOf(theme, { grammar, ...more }) as LooseBrands;
const errors = (r: { messages: Message[] }) => r.messages.filter((m) => m.level === "error");
const codes = (r: { messages: Message[] }) => r.messages.map((m) => m.code);
const only = (r: { messages: Message[] }, code: string) => r.messages.filter((m) => m.code === code);

describe("93a: $replace replaces the parent's node whole (Q464)", () => {
  const parent = theme({
    colors: { brand: { ladder: "#6d28d9" }, white: "#ffffff", danger: { base: "#dc2626", hover: "#b91c1c" } },
    components: {
      button: {
        axes: { tone: { plain: { css: { background: { ref: "colors.white" } } }, brand: { css: { background: { ref: "colors.brand.700" } } } } },
        parts: { root: { css: { background: { ref: "colors.brand.700" }, borderRadius: 6 } }, icon: { css: { marginInlineEnd: 4 } } },
      },
      panel: { css: { outlineColor: { ref: "colors.danger.hover" } } },
    },
  });
  it("a component is replaced with its parts and axes: the part and the axis the child does not write are gone", () => {
    const r = merge(parent, theme({ components: { button: { $replace: true, parts: { root: { css: { borderRadius: 999 } } } } } }));
    expect(r.theme["components"].button).toEqual({ parts: { root: { css: { borderRadius: 999 } } } });
    expect(r.messages).toEqual([]);
    expect(r.markers).toEqual([{ path: "components.button", mark: "$replace" }]);
    expect(checkMerged(r.theme, grammar)).toEqual([]);
  });
  it("without the mark the child merges: the icon part and the tone axis stay", () => {
    const r = merge(parent, theme({ components: { button: { parts: { root: { css: { borderRadius: 999 } } } } } }));
    expect(Object.keys(r.theme["components"].button.parts)).toEqual(["root", "icon"]);
    expect(Object.keys(r.theme["components"].button.axes)).toEqual(["tone"]);
  });
  it("a token is replaced with its children; replacing it with the child it keeps reads nothing dangling", () => {
    const r = merge(parent, theme({ colors: { danger: { $replace: true, base: "#be123c", hover: "#9f1239" } } }));
    expect(r.theme["colors"].danger).toEqual({ base: "#be123c", hover: "#9f1239" });
    expect(r.messages).toEqual([]);
  });
  it("a replacement that drops what another declaration reads is an error naming the reader (Q467)", () => {
    const r = merge(parent, theme({ colors: { danger: { $replace: true, base: "#be123c" } } }));
    expect(r.theme["colors"].danger).toEqual({ base: "#be123c" });
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toMatchObject({ code: "merge.removed-read", level: "error", path: "colors.danger.hover", sources: [{ path: "components.panel.css.outlineColor.ref" }] });
    expect(r.messages[0]!.problem).toContain("the token colors.danger.hover is removed, but components.panel.css.outlineColor.ref (reads colors.danger.hover) still reads it");
  });
  it("a `null` inside a replaced node has nothing to warn of", () => {
    const p = theme({ components: { button: { parts: { root: { css: { color: "red", gap: 1 } }, icon: { css: { gap: 2 } } } } } });
    const r = merge(p, theme({ components: { button: { $replace: true, parts: { root: { css: { color: "blue", gap: null } } } } } }));
    expect(r.messages).toEqual([]);
    expect(r.theme["components"].button).toEqual({ parts: { root: { css: { color: "blue" } } } });
    // the same `null` outside a replacement still warns where the parent lacks the key
    expect(codes(merge(p, theme({ components: { button: { parts: { root: { css: { margin: null } } } } } })))).toEqual(["merge.null-missing"]);
  });
  it("`$replace` on a node the parent lacks says there is nothing to replace, and still adds it", () => {
    const r = merge(parent, theme({ colors: { sky: { $replace: true, base: "#38bdf8" } } }));
    expect(r.theme["colors"].sky).toEqual({ base: "#38bdf8" });
    expect(r.messages.filter((m) => m.code === "merge.replace-nothing").map((m) => [m.level, m.path, m.fix])).toEqual([["note", "colors.sky", "remove $replace, or mark the addition $new: true"]]);
  });
  it("a part a replaced component adds counts as an addition (the parent's part is a change); a typo fails `additions: \"error\"`", () => {
    const p = theme({ components: { button: { parts: { root: { css: { color: "red" } }, icon: { css: { gap: 1 } } } } } });
    const c = theme({ components: { button: { $replace: true, parts: { root: { css: { color: "blue" } }, iocn: { css: { gap: 2 } } } } } });
    expect(only(merge(p, c), "merge.additions")[0]!.sources).toEqual([{ path: "components.button.parts.iocn" }]);
    const r = merge(p, c, { additions: "error" });
    expect(r.messages.map((m) => [m.code, m.level, m.path, m.problem])).toEqual([["merge.addition", "error", "components.button.parts.iocn", "adds components.button.parts.iocn; the parent has components.button.parts.icon"]]);
  });
  it("the pending note is gone from the registry", () => {
    expect(Object.keys(CODES)).not.toContain("merge.replace-pending");
  });
});

describe("93a: additions are visible (Q463, Q500, Q469)", () => {
  const parent = theme({
    colors: { brand: { ladder: "#6d28d9" }, white: "#ffffff" },
    components: { button: { parts: { root: { css: { color: { ref: "colors.white" } } } } } },
  });
  it("one summary note per unscoped child: the count, a few paths, every path in sources", () => {
    const child = theme({ colors: { accent: "#0ea5e9", sky: "#38bdf8", teal: "#14b8a6", rose: "#f43f5e" }, components: { badge: { css: { color: "red" } } } });
    const r = merge(parent, child);
    expect(r.messages).toHaveLength(1);
    const m = r.messages[0]!;
    expect(m).toMatchObject({ code: "merge.additions", level: "note", path: "" });
    expect(m.problem).toBe("adds 5 paths over its parent (colors.accent, colors.sky, colors.teal, …)");
    expect(m.sources).toEqual(["colors.accent", "colors.sky", "colors.teal", "colors.rose", "components.badge"].map((p) => ({ path: p })));
    expect(m.fix).toBeUndefined();
  });
  it("a change is not an addition, and a path added inside a part the parent has is one", () => {
    const r = merge(parent, theme({ colors: { white: "#fafafa" }, components: { button: { parts: { footer: { css: { color: "red" } } } } } }));
    expect(only(r, "merge.additions")[0]!.sources).toEqual([{ path: "components.button.parts.footer" }]);
    expect(only(r, "merge.additions")[0]!.problem).toBe("adds 1 path over its parent (components.button.parts.footer)");
  });
  it("a path that adds a whole domain counts its tokens (the highest node a `$new` can mark), not the domain", () => {
    const r = merge(theme({ colors: { white: "#ffffff" } }), theme({ layout: { spacing: { base: 4 } } }));
    expect(only(r, "merge.additions")[0]!.sources).toEqual([{ path: "layout.spacing" }]);
  });
  it("`$new: true` marks a path: it is listed in the markers and not counted, and nothing is said", () => {
    const r = merge(parent, theme({ colors: { sky: { base: "#38bdf8", $new: true } }, components: { badge: { $new: true, css: { color: "red" } } } }));
    expect(r.messages).toEqual([]);
    expect(r.markers.map((m) => [m.path, m.mark])).toEqual([["colors.sky", "$new"], ["components.badge", "$new"]]);
  });
  it("a breakpoint is not an addition (nothing could mark it); a state, a mode or a container the parent lacks is (ADR 0002 lines 703-706), counted in the summary and unmarkable", () => {
    expect(merge(theme({ breakpoints: { md: 768 } }), theme({ breakpoints: { lg: 1024 } })).messages).toEqual([]);
    const r = merge(theme({ states: { busy: [{ aria: "busy" }] } }), theme({ states: { open: [{ data: "open" }] } }));
    expect(r.messages.map((m) => [m.code, m.level])).toEqual([["merge.additions", "note"]]);
    expect(r.messages[0]!.problem).toContain("states.open");
  });
  it("a near name gets its own note, naming the parent's name; the summary still counts it", () => {
    const r = merge(parent, theme({ colors: { barnd: "#166534", accent: "#0ea5e9" } }));
    const near = only(r, "merge.addition");
    expect(near).toHaveLength(1);
    expect(near[0]).toMatchObject({ level: "note", path: "colors.barnd", problem: "adds colors.barnd; the parent has colors.brand" });
    expect(near[0]!.fix).toBe("fix the name (did you mean colors.brand?), or mark it $new: true");
    expect(only(r, "merge.additions")[0]!.problem).toContain("adds 2 paths");
  });
  it("a name equal ignoring case and - or _ is near", () => {
    const r = merge(theme({ colors: { "brand-dark": "#111111" } }), theme({ colors: { brand_dark: "#222222", brandDark: "#333333" } }));
    expect(only(r, "merge.addition").map((m) => m.path)).toEqual(["colors.brand_dark", "colors.brandDark"]);
  });
  it('`additions: "error"` makes every unmarked addition an error, and prints no summary', () => {
    const r = merge(parent, theme({ colors: { barnd: "#166534", accent: "#0ea5e9", sky: { base: "#38bdf8", $new: true } } }), { additions: "error" });
    expect(r.messages.map((m) => [m.code, m.level, m.path])).toEqual([["merge.addition", "error", "colors.barnd"], ["merge.addition", "error", "colors.accent"]]);
    expect(r.messages[1]!.problem).toBe("adds colors.accent, which the parent does not have");
    expect(r.messages[1]!.fix).toBe("mark it $new: true if it is meant, or check the name");
  });
  it("a scoped child gets no addition notes (its structure limits are a later step's)", () => {
    const r = merge(parent, theme({ colors: { accent: "#0ea5e9" } }), { route: "island" });
    expect(r.messages).toEqual([]);
  });
  it("only the theme's own layer reports additions: a chain's parents are other themes", async () => {
    const root = theme({ colors: { white: "#ffffff" } });
    const mid = { extends: root, colors: { sky: "#38bdf8" } };
    const last = { extends: mid, colors: { teal: "#14b8a6" } };
    const r = (await resolveExtends(last, { grammar, load: () => ({}), file: "/t/last.json" })) as Loose<ResolveResult>;
    expect(only(r, "merge.additions").map((m) => m.problem)).toEqual(["adds 1 path over its parent (colors.teal)"]);
  });
});

describe("93a: a base the parent holds more under warns (Q378, Q465)", () => {
  const parent = theme({
    colors: { surface: ["#ffffff", "#0e1117"], danger: { base: "#dc2626", hover: "#b91c1c" }, ink: "#111111", fill: { base: "#475569", modes: { tone: { danger: "#dc2626" } } } },
    modes: { tone: ["neutral", "danger"] },
    layout: { gutters: { base: 16, at: { md: 24 }, when: [{ if: { at: "lg" }, value: 32 }] } },
    components: { panel: { css: { padding: { ref: "layout.gutters" }, color: { ref: "colors.danger.hover" } } } },
  });
  it("a width the child does not write is named, with where the parent writes it", () => {
    const r = merge(parent, theme({ layout: { gutters: { base: 12 } } }));
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toMatchObject({ code: "merge.hidden-base", level: "warning", path: "layout.gutters", problem: "layout.gutters writes a base the parent hides at md, lg", fix: "write the entry in the child too, or move the steps the token reads", sources: [{ path: "layout.gutters.at.md" }, { path: "layout.gutters.when[0]" }] });
  });
  it("writing the entries, in either spelling, hides nothing", () => {
    expect(merge(parent, theme({ layout: { gutters: { base: 12, at: { md: 20, lg: 28 } } } })).messages).toEqual([]);
    expect(merge(parent, theme({ layout: { gutters: { base: 12, at: { md: 20 }, when: [{ if: { at: "lg" }, value: 28 }] } } })).messages).toEqual([]);
  });
  it("a bare colour over a pair hides the dark value; the pair itself does not", () => {
    const r = merge(parent, theme({ colors: { surface: "#f8fafc" } }));
    expect(r.messages[0]).toMatchObject({ code: "merge.hidden-base", path: "colors.surface", problem: "colors.surface writes a base the parent hides at theme.dark" });
    expect(r.theme["colors"].surface).toEqual(["#f8fafc", "#0e1117"]);
    expect(merge(parent, theme({ colors: { surface: ["#f8fafc", "#0b1220"] } })).messages).toEqual([]);
    expect(merge(parent, theme({ colors: { surface: { base: ["#f8fafc", "#0b1220"] } } })).messages).toEqual([]);
  });
  it("a mode cell the child does not write is named; writing only a cell hides nothing (no base is written)", () => {
    const r = merge(parent, theme({ colors: { fill: "#334155" } }));
    expect(r.messages[0]).toMatchObject({ path: "colors.fill", problem: "colors.fill writes a base the parent hides at tone.danger", sources: [{ path: "colors.fill.modes.tone.danger" }] });
    expect(merge(parent, theme({ colors: { fill: { modes: { tone: { danger: "#be123c" } } } } })).messages).toEqual([]);
    expect(merge(parent, theme({ colors: { fill: { base: "#334155", modes: { tone: { danger: "#be123c" } } } } })).messages).toEqual([]);
  });
  it("a literal child the base does not move is named (the re-seed trap), and writing it clears the warning", () => {
    const r = merge(parent, theme({ colors: { danger: "#be123c" } }));
    expect(r.theme["colors"].danger).toEqual({ base: "#be123c", hover: "#b91c1c" });
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toMatchObject({ code: "merge.hidden-base", path: "colors.danger", problem: "colors.danger writes a base and keeps the parent's hover, a literal the new base does not move", fix: "write hover in the child as well", sources: [{ path: "colors.danger.hover" }] });
    expect(merge(parent, theme({ colors: { danger: { base: "#be123c", hover: "#9f1239" } } })).messages).toEqual([]);
    expect(merge(parent, theme({ colors: { danger: { hover: "#9f1239" } } })).messages).toEqual([]); // no base written
  });
  it("a hidden width and a kept child come in one message, one per written base", () => {
    const p = theme({ colors: { accent: { base: "#0ea5e9", at: { md: "#0284c7" }, hover: "#0369a1" } } });
    const r = merge(p, theme({ colors: { accent: "#38bdf8" } }));
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]!.problem).toBe("colors.accent writes a base the parent hides at md, and keeps the parent's hover, a literal the new base does not move");
    expect(r.messages[0]!.fix).toBe("write the entry in the child too, or move the steps the token reads; write hover in the child as well");
  });
  it("a child that is a derivation follows the new base, so it is not named; a token with nothing under it has nothing to warn", () => {
    const p = theme({ colors: { ink: "#111111", edge: { base: "#222222", soft: { ref: "colors.ink" } } } });
    expect(merge(p, theme({ colors: { edge: "#333333", ink: "#000000" } })).messages).toEqual([]);
  });
  it("a slot with no seed names no kept child: a radius or a font size with children is not a re-seeded token", () => {
    const p = theme({ borders: { radius: { base: 4, pill: 999 } }, typography: { fontSize: { base: 16, scale: 1.25 } } });
    expect(merge(p, theme({ borders: { radius: 6 } })).messages).toEqual([]);
  });
  it("the pair's fix says how to write it", () => {
    const r = merge(parent, theme({ colors: { surface: "#f8fafc" } }));
    expect(r.messages[0]!.fix).toBe("write the pair [light, dark] in the child");
  });
  it("a bare parent value has nothing to hide", () => {
    expect(merge(parent, theme({ colors: { ink: "#222222" } })).messages).toEqual([]);
  });
});

describe("93a/93b: a re-seed keeps the parent's first seed for the generator (Q317, Q601)", () => {
  const parent = theme({ colors: { brand: { ladder: "#6d28d9" } } });
  const brand = (r: { theme: D }) => r.theme["colors"].brand;
  it("a bare colour over a seed in `ladder`: the new seed is the base, and the settings object holds the parent's seed", () => {
    const r = merge(parent, theme({ colors: { brand: "#166534" } }));
    expect(r.messages).toEqual([]);
    expect(brand(r)).toEqual({ base: "#166534", ladder: { anchor: 700, anchorFrom: "#6d28d9" } });
    expect(checkMerged(r.theme, grammar)).toEqual([]);
  });
  it("the same through `{ ladder }`, and the ladder's own settings and children stay", () => {
    const p = theme({ colors: { brand: { ladder: "#6d28d9", on: "#ffffff" } } });
    expect(brand(merge(p, theme({ colors: { brand: { ladder: "#facc15" } } })))).toEqual({ base: "#facc15", ladder: { anchor: 700, anchorFrom: "#6d28d9" }, on: "#ffffff" });
  });
  it("a palette written as `base` with `ladder: true` or a settings object keeps its seed too", () => {
    expect(brand(merge(theme({ colors: { brand: { base: "#6d28d9", ladder: true } } }), theme({ colors: { brand: "#166534" } })))).toEqual({ base: "#166534", ladder: { anchor: 700, anchorFrom: "#6d28d9" } });
    expect(brand(merge(theme({ colors: { brand: { base: "#6d28d9", ladder: { curve: "linear" } } } }), theme({ colors: { brand: "#166534" } })))).toEqual({ base: "#166534", ladder: { curve: "linear", anchorFrom: "#6d28d9" } });
  });
  it("a chain keeps the root's seed, not the first child's", async () => {
    const mid = { extends: parent, colors: { brand: "#facc15" } };
    const last = { extends: mid, colors: { brand: "#166534" } };
    const r = await resolveExtends(last, { grammar, load: () => ({}), file: "/t/last.json" });
    expect(r.theme["colors"]).toEqual({ brand: { base: "#166534", ladder: { anchor: 700, anchorFrom: "#6d28d9" } } });
  });
  it("a written `ladder.anchor` (the parent's or the child's) is the anchor: nothing is kept beside it", () => {
    const p = theme({ colors: { brand: { base: "#6d28d9", ladder: { anchor: 500 } } } });
    expect(brand(merge(p, theme({ colors: { brand: "#166534" } })))).toEqual({ base: "#166534", ladder: { anchor: 500 } });
    expect(brand(merge(parent, theme({ colors: { brand: { base: "#facc15", ladder: { anchor: 200 } } } })))).toEqual({ base: "#facc15", ladder: { anchor: 200 } });
  });
  it("the same seed written again keeps nothing; a palette with no seed in `ladder` keeps nothing", () => {
    expect(brand(merge(parent, theme({ colors: { brand: "#6d28d9" } })))).toEqual({ ladder: "#6d28d9" });
    expect(brand(merge(theme({ colors: { brand: "#6d28d9" } }), theme({ colors: { brand: "#facc15" } })))).toBe("#facc15");
  });
  it("`$replace` on a palette starts a new palette: no kept seed", () => {
    const r = merge(parent, theme({ colors: { brand: { $replace: true, ladder: "#facc15" } } }));
    expect(brand(r)).toEqual({ ladder: "#facc15" });
  });
  it("a brand keeps the theme's seed too", () => {
    const r = mergeBrands(theme({ ...parent, brands: { sunrise: { colors: { brand: "#facc15" } } } }));
    expect(r.messages).toEqual([]);
    expect(r.brands[0]!.theme["colors"].brand).toEqual({ base: "#facc15", ladder: { anchor: 700, anchorFrom: "#6d28d9" } });
  });
  it("core says nothing of colours: the merge reads no seed and warns of none (the far-seed warning is the ladder generator's, M1.T3.S14)", () => {
    const r = merge(theme({ colors: { brand: { ladder: "#6d28d9" } } }), theme({ colors: { brand: { ladder: "#fffbe0" } } }));
    expect(r.messages).toEqual([]);
  });
});

describe("93a: a scale merges into the parent's full form (Q356)", () => {
  const full = { ratio: 1.25, steps: ["sm", "md", "lg"], anchor: "md" };
  const parent = theme({ typography: { fontSize: { base: 16, scale: full } } });
  const scaleOf = (r: { theme: D }) => r.theme["typography"].fontSize.scale;
  it("a name or a number sets `ratio` only; the steps and the anchor stay", () => {
    expect(scaleOf(merge(parent, theme({ typography: { fontSize: { scale: "perfect-fourth" } } })))).toEqual({ ratio: "perfect-fourth", steps: ["sm", "md", "lg"], anchor: "md" });
    expect(scaleOf(merge(parent, theme({ typography: { fontSize: { scale: 1.5 } } })))).toEqual({ ...full, ratio: 1.5 });
  });
  it("an object sets the fields it names", () => {
    expect(scaleOf(merge(parent, theme({ typography: { fontSize: { scale: { ratio: 1.2 } } } })))).toEqual({ ...full, ratio: 1.2 });
    expect(scaleOf(merge(parent, theme({ typography: { fontSize: { scale: { steps: ["md", "lg"] } } } })))).toEqual({ ...full, steps: ["md", "lg"] }); // `steps` replaced whole
  });
  it("the parent's shorthand is expanded first: an object over `scale: 1.25` keeps the ratio", () => {
    const p = theme({ typography: { fontSize: { base: 16, scale: 1.25 } } });
    expect(scaleOf(merge(p, theme({ typography: { fontSize: { scale: { steps: ["sm", "md"] } } } })))).toEqual({ ratio: 1.25, steps: ["sm", "md"] });
    expect(scaleOf(merge(p, theme({ typography: { fontSize: { scale: "major-third" } } })))).toBe("major-third");
  });
  it("a factor map over a parameter scale replaces it: another curve, not a ratio", () => {
    expect(scaleOf(merge(parent, theme({ typography: { fontSize: { scale: { sm: 2, md: 4 } } } })))).toEqual({ sm: 2, md: 4 });
  });
  it("a scale in a mode entry merges into the parent's cell the same way", () => {
    const p = theme({ modes: { density: ["roomy", "compact"] }, typography: { fontSize: { base: 16, scale: full, modes: { density: { compact: { base: 14, scale: { ratio: "minor-third", steps: ["sm", "md"], anchor: "md" } } } } } } });
    const r = merge(p, theme({ typography: { fontSize: { modes: { density: { compact: { scale: 1.1 } } } } } }));
    expect(r.theme["typography"].fontSize.modes.density.compact).toEqual({ base: 14, scale: { ratio: 1.1, steps: ["sm", "md"], anchor: "md" } });
    expect(checkMerged(r.theme, grammar)).toEqual([]);
  });
  it("the merged themes pass the full grammar", () => {
    expect(checkMerged(merge(parent, theme({ typography: { fontSize: { scale: 1.5 } } })).theme, grammar)).toEqual([]);
  });
  it("a spacing scale likewise, over the length slots' own scale", () => {
    const p = theme({ layout: { spacing: { base: 4, scale: { ratio: 1.5, steps: ["sm", "md"], anchor: "sm" } } } });
    const r = merge(p, theme({ layout: { spacing: { scale: 2 } } }));
    expect(r.theme["layout"].spacing.scale).toEqual({ ratio: 2, steps: ["sm", "md"], anchor: "sm" });
  });
});

describe("93b: containers and sizes are a white-label child's to add, remove and change (Q602; Q456, Q466)", () => {
  const parent = theme({ breakpoints: { md: 768 }, containers: { $sizes: { sm: 280, md: 440 }, card: {} }, colors: { brand: { ladder: "#6d28d9" } } });
  const child = theme({ containers: { $sizes: { md: 480 } } });
  it("a white-label child (no route) changes a size value, with no message", () => {
    const r = merge(parent, child);
    expect(r.theme["containers"]).toEqual({ $sizes: { sm: 280, md: 480 }, card: {} });
    expect(r.messages).toEqual([]);
  });
  it('an island and a `route: "mode"` child get the error, naming the size; the merge still merges', () => {
    for (const [route, who] of [["island", "an island"], ["mode", "a brand-mode child"]] as const) {
      const r = merge(parent, child, { route });
      expect(r.messages).toHaveLength(1);
      expect(r.messages[0]).toMatchObject({ code: "merge.container-size", level: "error", path: "containers[\"$sizes\"].md", fix: "move the change to a white-label child (an unscoped extends with its own sheet)" });
      expect(r.messages[0]!.problem).toBe(`${who} can't change container sizes: a @container threshold can't read a variable, and the parent's rule would still apply between the two widths`);
    }
  });
  it("writing the parent's own value is no change", () => {
    expect(merge(parent, theme({ containers: { $sizes: { md: 440 } } }), { route: "island" }).messages).toEqual([]);
  });
  it("a white-label child may add and remove a container and a size; a reader of a removed size is the removal rule's error", () => {
    const p = theme({ ...parent, components: { tile: { parts: { root: { container: true, at: { "@card/md": { css: { gap: 8 } } } } } } } });
    const added = merge(p, theme({ containers: { $sizes: { lg: 640 }, rail: {} } }));
    expect(added.theme["containers"]).toEqual({ $sizes: { sm: 280, md: 440, lg: 640 }, card: {}, rail: {} });
    expect(added.messages.map((m) => m.code)).toEqual(["merge.additions"]); // the new container is an addition; a size is not
    expect(merge(p, theme({ containers: { $sizes: { sm: null } } })).messages).toEqual([]);
    const removed = merge(p, theme({ containers: { $sizes: { md: null } } }));
    expect(removed.messages.map((m) => [m.code, m.level])).toEqual([["merge.removed-read", "error"]]);
    expect(removed.messages[0]!.problem).toContain("@card/md");
  });
  it('the words say what the child did: adds, removes or changes', () => {
    const say = (c: object) => merge(parent, theme(c), { route: "island" }).messages.map((m) => m.problem.split(" container sizes")[0]);
    expect(say({ containers: { $sizes: { lg: 640 } } })).toEqual(["an island can't add"]);
    expect(say({ containers: { $sizes: { sm: null } } })).toEqual(["an island can't remove"]);
    expect(say({ containers: { $sizes: { md: 480 } } })).toEqual(["an island can't change"]);
  });
  it('sizes are compared as lengths: "440px" is 440', () => {
    expect(merge(parent, theme({ containers: { $sizes: { md: "440px" } } }), { route: "island" }).messages).toEqual([]);
    expect(merge(parent, theme({ containers: { $sizes: { md: "480px" } } }), { route: "island" }).messages).toHaveLength(1);
  });
  it("a brand may not: one error per size it writes, named by the brand", () => {
    const t = theme({ ...parent, brands: { wide: { containers: { $sizes: { md: 480, lg: 640 } } } } });
    const r = mergeBrands(t);
    expect(r.messages.map((m) => [m.code, m.level, m.path])).toEqual([["merge.container-size", "error", "brands.wide.containers[\"$sizes\"].md"], ["merge.container-size", "error", "brands.wide.containers[\"$sizes\"].lg"]]);
    expect(r.messages[0]!.problem).toMatch(/^a brand can't change container sizes/);
  });
});

describe("93b: a scoped child writing brands (Q461)", () => {
  const parent = theme({ colors: { brand: { ladder: "#6d28d9" } }, brands: { ocean: { colors: { brand: "#0369a1" } } } });
  it("is an error for an island and for a brand-mode child, and the merged theme holds none", () => {
    for (const [route, who] of [["island", "an island"], ["mode", "a brand-mode child"]] as const) {
      const r = merge(parent, theme({ brands: { lake: { colors: { brand: "#115e59" } } } }), { route });
      expect(r.messages.map((m) => [m.code, m.level, m.path, m.problem])).toEqual([["merge.scoped-brands", "error", "brands", `${who} can't write brands: only an unscoped child adds or removes a brand`]]);
      expect("brands" in r.theme).toBe(false);
    }
  });
  it("an unscoped child may", () => {
    expect(merge(parent, theme({ brands: { lake: { colors: { brand: "#115e59" } } } })).messages.filter((m) => m.code === "merge.scoped-brands")).toEqual([]);
  });
});

describe("93b: a brand merges into the theme's full form (ADR 0003 decision 7)", () => {
  const parent = theme({
    modes: { tone: ["neutral", "danger"] },
    colors: { brand: { ladder: "#6d28d9", on: "#ffffff" }, surface: ["#ffffff", "#0e1117"], fill: { base: "#475569", modes: { tone: { danger: "#dc2626" } } } },
    typography: { fontSize: { base: 16, scale: { ratio: 1.25, steps: ["sm", "md", "lg"], anchor: "md" } } },
    layout: { gutters: { base: 16, at: { md: 24 } }, spacing: { base: 4 } },
  });
  const withBrands = (brands: object, extra: object = {}) => theme({ ...parent, ...extra, brands });
  it("a brand's values merge by path; the brand's theme has no `brands`", () => {
    const r = mergeBrands(withBrands({ ocean: { colors: { brand: "#0369a1" } } }));
    expect(r.messages).toEqual([]);
    expect(r.brands).toHaveLength(1);
    expect(r.brands[0]).toMatchObject({ name: "ocean", route: "mode" });
    expect(r.brands[0]!.theme["colors"].brand).toEqual({ base: "#0369a1", ladder: { anchor: 700, anchorFrom: "#6d28d9" }, on: "#ffffff" });
    expect(r.brands[0]!.theme["colors"].surface).toEqual(["#ffffff", "#0e1117"]);
    expect("brands" in r.brands[0]!.theme).toBe(false);
  });
  it("a scale in a brand merges into the full form: a ratio only, the steps and the anchor stay", () => {
    const r = mergeBrands(withBrands({ roomy: { typography: { fontSize: { scale: "perfect-fourth" } }, layout: { spacing: { base: 5 } } } }));
    expect(r.brands[0]!.theme["typography"].fontSize.scale).toEqual({ ratio: "perfect-fourth", steps: ["sm", "md", "lg"], anchor: "md" });
    expect(r.brands[0]!.theme["layout"].spacing).toEqual({ base: 5 });
    expect(checkMerged(r.brands[0]!.theme, grammar)).toEqual([]);
  });
  it("a mode entry in a brand merges cell by cell: the cell it writes changes, the parent's base and other cells stay", () => {
    const r = mergeBrands(withBrands({ ocean: { colors: { fill: { modes: { tone: { danger: "#be123c" } } } } } }));
    expect(r.messages).toEqual([]);
    expect(r.brands[0]!.theme["colors"].fill).toEqual({ base: "#475569", modes: { tone: { danger: "#be123c" } } });
  });
  it("a brand's pair is written both ways; a bare colour over the pair is the hidden dark value (Q378)", () => {
    const r = mergeBrands(withBrands({ ocean: { colors: { surface: ["#f0f9ff", "#082f49"] } }, mist: { colors: { surface: "#f0f9ff" } } }));
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toMatchObject({ code: "merge.hidden-base", level: "warning", path: "brands.mist.colors.surface", problem: "colors.surface writes a base the parent hides at theme.dark", fix: "write the pair [light, dark] in the brand", sources: [{ path: "colors.surface" }] });
  });
  it("a hidden width warns, and a brand that writes the entry as well does not", () => {
    const r = mergeBrands(withBrands({ tight: { layout: { gutters: 12 } }, snug: { layout: { gutters: { base: 12, at: { md: 16 } } } } }));
    expect(r.messages.map((m) => [m.path, m.problem])).toEqual([["brands.tight.layout.gutters", "layout.gutters writes a base the parent hides at md"]]);
  });
  it("a brand's route: its own `route: island`, else the `brands` setting, else brand mode", () => {
    const t = withBrands({ ocean: { colors: { brand: "#0369a1" } }, lake: { route: "island", colors: { brand: "#115e59" } } });
    expect(mergeBrands(t).brands.map((b) => [b.name, b.route])).toEqual([["ocean", "mode"], ["lake", "island"]]);
    expect(mergeBrands(t, { brands: "island" }).brands.map((b) => [b.name, b.route])).toEqual([["ocean", "island"], ["lake", "island"]]);
  });
  it("a theme with no brands has none", () => {
    expect(mergeBrands(parent)).toEqual({ brands: [], messages: [] });
  });
});

describe("93b: inherited brands, and an island resets the brand (ADR 0003 decision 7, Q457, Q461)", () => {
  const system = theme({
    colors: { brand: { ladder: "#6d28d9" } },
    layout: { gutters: { base: 16, at: { md: 24 } }, spacing: { base: 4 } },
    brands: { ocean: { colors: { brand: "#0369a1" } }, forest: { colors: { brand: "#047857" }, layout: { spacing: { base: 6 } } }, dune: { colors: { brand: "#9a3412" } } },
  });
  const child = { extends: system, layout: { spacing: { base: 5 } }, brands: { dune: null, lake: { colors: { brand: "#115e59" } } } };
  const build = async (c: object, more: object = {}) => (await buildMerged(c, { grammar, load: () => ({}), file: "/t/child.json", ...more })) as unknown as Omit<BuiltResult, "theme" | "brands"> & { theme: D; brands: (Omit<BrandMerge, "theme"> & { theme: D })[] };
  it("an unscoped child inherits its parent's brands, adds its own and removes one; each is merged over the child's values", async () => {
    const r = await build(child);
    expect(r.messages).toEqual([]);
    expect(r.brands.map((b) => b.name)).toEqual(["ocean", "forest", "lake"]);
    const base = (name: string) => r.brands.find((b) => b.name === name)!.theme["layout"].spacing.base;
    expect([base("ocean"), base("forest"), base("lake")]).toEqual([5, 6, 5]); // ocean re-derived over the child's 5, forest writes its own 6
  });
  it("the root theme's brands are merged too, with no `extends`", async () => {
    const r = await build(system);
    expect(r.brands.map((b) => b.name)).toEqual(["ocean", "forest", "dune"]);
  });
  it("a hidden base is judged against the child's values: the child drops the width a brand hid", async () => {
    const parent = theme({ ...system, brands: { tight: { layout: { gutters: 12 } } } });
    const own = await build(parent);
    expect(only(own, "merge.hidden-base").map((m) => m.path)).toEqual(["brands.tight.layout.gutters"]);
    const flat = await build({ extends: parent, layout: { gutters: { at: { md: null } } } });
    expect(only(flat, "merge.hidden-base")).toEqual([]);
  });
  it("an inherited brand's warning is reported once, named by the layer that wrote the brand; a layer that changes its inputs reports it as its own", async () => {
    const parent = theme({ ...system, brands: { tight: { layout: { gutters: 12 } } } });
    const mid = { extends: parent, colors: { brand: "#166534" } };
    const last = { extends: mid, layout: { spacing: { base: 5 } } };
    const r = await build(last);
    const own = only(r, "merge.hidden-base").filter((m) => m.path.startsWith("brands."));
    expect(own.map((m) => [m.path, m.theme])).toEqual([["brands.tight.layout.gutters", "(imported theme)"]]);
    // the child that writes the hiding entry itself (gutters at md) repairs it: no warning at all
    expect(only(await build({ extends: parent, layout: { gutters: { at: { md: null } } } }), "merge.hidden-base")).toEqual([]);
    // the child that changes the token the brand writes over (a new md entry) is the layer the warning now belongs to
    const changed = await build({ extends: theme({ ...system, brands: { tight: { layout: { gutters: 12 } } }, layout: { gutters: 16 } }), layout: { gutters: { at: { md: 24 } } } });
    expect(only(changed, "merge.hidden-base").map((m) => m.theme)).toEqual(["/t/child.json"]);
  });
  it("the config's `brands` setting reaches each inherited brand's route", async () => {
    const r = await build(child, { brands: "island" });
    expect(r.brands.map((b) => b.route)).toEqual(["island", "island", "island"]);
  });
  it("an island resets the brand: a page brand set outside does not reach it, and the island's own value applies", async () => {
    // outside: the page's brand `ocean` is #0369a1; inside, an island writing its own brand colour, and one writing none
    const own = await build({ extends: system, colors: { brand: "#1d4ed8" } }, { route: "island", name: "blue" });
    expect(own.theme["colors"].brand).toEqual({ base: "#1d4ed8", ladder: { anchor: 700, anchorFrom: "#6d28d9" } });
    const bare = await build({ extends: system, layout: { spacing: { base: 3 } } }, { route: "island", name: "snug" });
    expect(bare.theme["colors"].brand).toEqual({ ladder: "#6d28d9" }); // the theme's own, never ocean's #0369a1
    for (const r of [own, bare]) {
      expect(r.scope).toMatchObject({ route: "island", resetsBrand: true });
      expect("brands" in r.theme).toBe(false);
      expect(r.brands).toEqual([]);
      expect(JSON.stringify(r.theme)).not.toContain("#0369a1");
    }
    expect(mergeBrands(own.theme).brands).toEqual([]);
  });
  it("a brand-mode child file is a value of the brand mode itself: no brands of its own, no reset", async () => {
    const r = await build({ extends: system, colors: { brand: "#9f1239" } }, { route: "mode", name: "acme" });
    expect(r.scope).toEqual({ route: "mode", brand: "acme", resetsBrand: false });
    expect("brands" in r.theme).toBe(false);
  });
  it("an island of an island: the scope is the last layer's", async () => {
    const blue = { extends: system, colors: { brand: "#1d4ed8" } };
    const r = await build({ extends: blue, colors: { brand: "#0369a1" } }, { route: "island", name: "promo" });
    expect(r.scope).toEqual({ route: "island", brand: "promo", resetsBrand: true });
    expect(r.theme["colors"].brand).toEqual({ base: "#0369a1", ladder: { anchor: 700, anchorFrom: "#6d28d9" } });
  });
  it("an unscoped child has no scope", async () => {
    expect((await build(child)).scope).toBeUndefined();
  });
});

// ---- the reference examples

const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
type Msg = { code: string; level: string; path: string; problem: string; fix?: string; sources?: { path: string }[] };
/** What an example says about itself: every text here must be in the file's own comments (`source.includes`). */
interface Says {
  /** The file's text a message must quote. */
  says?: string[];
}
interface Case extends Says {
  /** The export to build (default). */
  export?: string;
  /** Asserted: every message of the build, `[code, path]`. */
  messages: [string, string][];
  /** Asserted in full, in order: `[problem, fix]` of each message. */
  full?: [string, string][];
  fact?: (r: { theme: D; brands: { name: string; route: string; theme: D }[]; markers: unknown[]; scope?: unknown }) => unknown;
  expected?: unknown;
}
const FILES: Record<string, Case[]> = {
  "child-themes/01-one-changed-seed.ts": [{ export: "child", messages: [], fact: (r) => r.theme["colors"].brand, expected: { base: "#166534", ladder: { anchor: 700, anchorFrom: "#6d28d9" } , on: { ref: "colors.brand.700", modifiers: [{ contrast: [{ ref: "colors.white" }, { ref: "colors.ink" }] }] } } }],
  "child-themes/03-removing-things.ts": [
    { export: "child", messages: [] },
    { export: "stale", messages: [["merge.null-missing", "colors.legacy"]] },
  ],
  "child-themes/05-merge-traps.ts": [
    {
      export: "trap",
      messages: [["merge.hidden-base", "colors.surface"], ["merge.hidden-base", "colors.danger"], ["merge.hidden-base", "layout.gutters"]],
      says: ["`theme.dark`", "The warning names `hover`", "the warning names md"],
      full: [
        ["colors.surface writes a base the parent hides at theme.dark", "write the pair [light, dark] in the child"],
        ["colors.danger writes a base and keeps the parent's hover, a literal the new base does not move", "write hover in the child as well"],
        ["layout.gutters writes a base the parent hides at md", "write the entry in the child too, or move the steps the token reads"],
      ],
      fact: (r) => [r.theme["colors"].surface, r.theme["colors"].danger, r.theme["layout"].gutters],
      expected: [["#f8fafc", "#0e1117"], { base: "#be123c", hover: "#b91c1c" }, { base: 12, at: { md: 24 } }],
    },
    { export: "fixed", messages: [], fact: (r) => [r.theme["colors"].surface, r.theme["colors"].danger, r.theme["layout"].gutters], expected: [["#f8fafc", "#0b1220"], { base: "#be123c", hover: "#9f1239" }, { base: 12, at: { md: 20 } }] },
  ],
  "child-themes/06-replacing-a-component-whole.ts": [
    {
      export: "replaced",
      messages: [],
      fact: (r) => [Object.keys(r.theme["components"].button), Object.keys(r.theme["components"].button.parts), r.theme["colors"].danger, r.markers.length],
      expected: [["parts"], ["root"], { base: "#be123c", hover: "#9f1239" }, 2],
    },
  ],
  "child-themes/07-scoped-and-unscoped.ts": [
    { export: "rebuilt", messages: [], fact: (r) => [r.theme["colors"].sky, r.theme["components"].card.parts.footer, r.markers.length], expected: [{ base: "#0ea5e9" }, { css: { paddingBlock: { ref: "layout.spacing.sm" } } }, 3] },
  ],
  "child-themes/09-chains.ts": [{ export: "clearance", messages: [] }],
  "child-themes/11-beast-mode.ts": [
    { export: "default", messages: [], fact: (r) => [Object.keys(r.theme["components"].tag.parts), r.markers.length], expected: [["root"], 2] },
    { export: "wide", messages: [], fact: (r) => r.theme["containers"].$sizes.md, expected: 480 },
  ],
  "brands/01-one-brand-colour.ts": [{ messages: [], fact: (r) => r.brands.map((b) => b.name), expected: ["ocean"] }],
  "brands/02-several-values.ts": [
    {
      messages: [], // the far seed of `sunrise` is warned by the ladder (M1.T3.S14), not by the merge
      fact: (r) => [r.brands.map((b) => b.name), r.brands[2]!.theme["colors"].brand, r.brands[1]!.theme["layout"].spacing.base, r.brands[1]!.theme["typography"].fontSize.scale],
      expected: [["forest", "roomy", "sunrise"], { base: "#facc15", ladder: { anchor: 700, anchorFrom: "#6d28d9" } }, 5, "perfect-fourth"],
    },
  ],
  "brands/04-dark-values-in-a-brand.ts": [
    {
      messages: [["merge.hidden-base", "brands.mist.colors.surface"]],
      says: ["brands.mist: colors.surface writes a base the parent hides at theme.dark"], // the example's fix text is the generic one; a pair says how to write the pair (93b)
      fact: (r) => [r.brands[0]!.theme["colors"].surface, r.brands[0]!.theme["colors"].fill, r.brands[1]!.theme["colors"].surface],
      expected: [["#f0f9ff", "#082f49"], { base: "#475569", modes: { tone: { danger: "#be123c" } } }, ["#f0f9ff", "#0e1117"]],
    },
  ],
  "brands/05-which-route.ts": [
    { messages: [], fact: (r) => r.brands.map((b) => [b.name, b.route]), expected: [["ocean", "mode"], ["lake", "island"]] },
    { export: "blue", messages: [] },
    { export: "client", messages: [["merge.additions", ""]], fact: (r) => r.theme["colors"].tint, expected: "#fef2f2" },
  ],
  "brands/07-what-a-brand-may-hold.ts": [
    {
      messages: [["merge.hidden-base", "brands.tight.layout.gutters"]],
      says: ["brands.tight: layout.gutters writes a base the parent hides at md: write the entry in the brand too, or move the steps the token reads"],
      fact: (r) => [r.brands.find((b) => b.name === "snug")!.theme["layout"].gutters, r.brands.find((b) => b.name === "tight")!.theme["layout"].gutters],
      expected: [{ base: 12, at: { md: 16 } }, { base: 12, at: { md: 24 } }],
    },
    { export: "wide", messages: [["merge.hidden-base", "brands.tight.layout.gutters"]], fact: (r) => r.theme["containers"].$sizes.md, expected: 480 },
  ],
  "brands/09-a-child-theme-over-brands.ts": [
    { export: "child", messages: [], fact: (r) => r.brands.map((b) => [b.name, b.theme["layout"].spacing.base]), expected: [["ocean", 5], ["forest", 6], ["lake", 5]] },
  ],
  "brands/10-beast-mode.ts": [{ messages: [] }, { export: "client", messages: [["merge.additions", ""]] }],
};
const ISLANDS: Record<string, { route: "island" | "mode"; name: string }> = {
  "child-themes/07-scoped-and-unscoped.ts:quiet": { route: "island", name: "quiet" },
  "child-themes/07-scoped-and-unscoped.ts:acme": { route: "mode", name: "acme" },
  "child-themes/11-beast-mode.ts:sale": { route: "island", name: "sale" },
  "child-themes/11-beast-mode.ts:clearance": { route: "island", name: "clearance" },
  "brands/05-which-route.ts:blue": { route: "island", name: "blue" },
  "brands/05-which-route.ts:acme": { route: "mode", name: "acme" },
  "brands/06-a-brand-island.ts:blue": { route: "island", name: "blue" },
  "brands/06-a-brand-island.ts:promo": { route: "island", name: "promo" },
  "brands/06-a-brand-island.ts:green": { route: "island", name: "green" },
  "brands/10-beast-mode.ts:blue": { route: "island", name: "blue" },
  "brands/10-beast-mode.ts:acme": { route: "mode", name: "acme" },
  "brands/10-beast-mode.ts:promo": { route: "island", name: "promo" },
  "child-themes/10-several-themes.ts:blue": { route: "island", name: "blue" },
};

describe.skipIf(!existsSync(EXAMPLES))("the examples: every message the comments promise, and the files that build clean give none of these rules' messages", () => {
  const build = async (file: string, exp: string, more: object = {}) => {
    const mod = (await import(/* @vite-ignore */ path.join(EXAMPLES, file))) as D;
    const theme = mod[exp];
    return theme === undefined ? undefined : await buildMerged(theme, { grammar, load: () => { throw new Error("these examples extend by object"); }, ...more });
  };
  for (const [file, cases] of Object.entries(FILES))
    for (const c of cases)
      it(`${file} ${c.export ?? "default"}`, async () => {
        const r = await build(file, c.export ?? "default");
        expect(r, "the file has this export").toBeDefined();
        if (r === undefined) return;
        expect(errors(r), JSON.stringify(errors(r))).toEqual([]);
        expect(r.messages.map((m) => [m.code, m.path])).toEqual(c.messages);
        if (c.full) expect(r.messages.map((m) => [m.problem, m.fix])).toEqual(c.full);
        if (c.fact) expect(c.fact(r as never)).toEqual(c.expected);
        const source = readFileSync(path.join(EXAMPLES, file), "utf8");
        for (const says of c.says ?? []) expect(source.includes(says), says).toBe(true);
        // a message the comments quote: its path and problem and fix, joined as the comment writes them
        for (const m of r.messages as Msg[]) {
          if (m.code === "merge.hidden-base") {
            const brand = /^brands\.([^.]+)\./.exec(m.path);
            const generic = m.fix === "write the entry in the brand too, or move the steps the token reads";
            const line = `${brand ? `brands.${brand[1]}: ` : ""}${m.problem}${m.code === "merge.hidden-base" && brand && generic ? `: ${m.fix}` : ""}`;
            if (brand) expect(source.includes(line), line).toBe(true);
          }
        }
      });
  it("the scoped children of the examples (islands and brand-mode files) build clean of these rules", async () => {
    for (const [key, own] of Object.entries(ISLANDS)) {
      const [file, exp] = key.split(":") as [string, string];
      const r = await build(file, exp, own);
      expect(r, key).toBeDefined();
      expect(errors(r!), key).toEqual([]);
      expect(r!.messages.map((m) => m.code), key).toEqual([]);
      expect(r!.scope, key).toEqual({ route: own.route, brand: own.name, resetsBrand: own.route === "island" });
      expect(r!.brands, key).toEqual([]);
    }
  });
  it("the container sizes of an example white-label child are written, and an island that wrote one would be an error", async () => {
    const wide = await build("brands/07-what-a-brand-may-hold.ts", "wide");
    expect(wide!.messages.map((m) => m.code)).not.toContain("merge.container-size");
    const asIsland = await build("brands/07-what-a-brand-may-hold.ts", "wide", { route: "island", name: "wide" });
    expect(asIsland!.messages.map((m) => [m.code, m.path])).toEqual([["merge.container-size", "containers[\"$sizes\"].md"]]);
  });
  it("every other export of the child-theme and brand files builds with no message from these rules", async () => {
    const asked = new Set(Object.entries(FILES).flatMap(([f, cs]) => cs.map((c) => `${f}:${c.export ?? "default"}`)));
    const mine = new Set(["merge.additions", "merge.addition", "merge.hidden-base", "merge.container-size"]);
    const { readdirSync } = await import("node:fs");
    for (const dir of ["child-themes", "brands"])
      for (const f of readdirSync(path.join(EXAMPLES, dir)).filter((x) => /^\d\d-/.test(x))) {
        const mod = (await import(/* @vite-ignore */ path.join(EXAMPLES, dir, f))) as D;
        for (const [k, v] of Object.entries<unknown>(mod)) {
          const key = `${dir}/${f}:${k}`;
          if (asked.has(key) || key in ISLANDS || k === "themes" || k === "seeds" || v === null || typeof v !== "object" || Array.isArray(v)) continue;
          const r = await buildMerged(v, { grammar, load: () => { throw new Error("by object"); } });
          expect(r.messages.filter((m) => mine.has(m.code)).map((m) => [m.code, m.path]), key).toEqual([]);
        }
      }
  });
});
