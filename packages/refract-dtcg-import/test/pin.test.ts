// M1.T7.S5 part b (step 211b): an edit the import does not apply is pinned into the raw theme (ADR 0009 decision 3): a ladder step by `ladder.at`, any other cell as a literal, one `pins` line each.
// A pin is kept only when it is verified (Q1164): the pinned theme builds, and only the edited cells and the tokens that read them differ in the model. These tests build every theme they check.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";
import { edited } from "../src/tolerance.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const exported = async (theme: R, options: R = {}): Promise<Record<string, string>> => {
  const r = await build(theme, { prefix: "df", adapters: [{ use: "dtcg", profile: true }] } as never, { adapters: { dtcg }, ...options } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return Object.fromEntries(Object.entries(r.outputs["dtcg"] as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
};
/** Each token of the built model by path, with everything it shows: its value, every override and every cell (nothing filtered). A theme that does not build fails the test. */
const modelOf = async (theme: R, options: R = {}): Promise<Map<string, string>> => {
  const r = await build(theme, { prefix: "df", adapters: [] } as never, options as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`)).toEqual([]);
  return new Map((r.model as R).tokens.map((x: R) => [x.path as string, JSON.stringify([x.computed, x.overrides.map((o: R) => [o.condition, o.computed]), x.cells ?? null])]));
};
/** The paths whose model differs between two builds. */
const changed = (a: Map<string, string>, b: Map<string, string>): string[] => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).sort();
const h2 = (c: number): string => Math.round(c * 255).toString(16).padStart(2, "0");
const colour = (components: number[]): R => ({ colorSpace: "srgb", components, alpha: 1, hex: `#${components.map(h2).join("")}` });
const at = (doc: R, path: string): R => path.split(".").reduce<R>((o, k) => o[k] as R, doc);
const importEdited = async (files: Record<string, string>, edit: (doc: (name: string) => R) => void, options: R = {}) => {
  const docs = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v) as R]));
  edit((name) => docs[name]!);
  return await fromDTCG({ files: Object.fromEntries(Object.entries(docs).map(([k, v]) => [k, JSON.stringify(v)])) }, options);
};
/** Does what a pin's `unpin` sentence says (one or more `; `-joined operations), on a copy of the raw theme (a `delete` of something already gone is nothing to do). */
const undo = (raw: R, unpin: string): R => {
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
const MODES = { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } };
const brand = (extra: R = {}): R => ({ format: 2, modes: MODES, colors: { brand: { ladder: "#6d28d9", modes: { theme: { dark: "#a78bfa" } } }, link: { ref: "colors.brand.600" }, ...extra } });
const GREY = [0.2, 0.2, 0.2];
/** Two computed colours within one 8-bit step (a colour a pin writes back is the hex the profile wrote). */
const near = (a: R, b: R): boolean => !edited("color", { colorSpace: "oklch", components: [a["value"].l, a["value"].c, a["value"].h], alpha: 1 }, { colorSpace: "oklch", components: [b["value"].l, b["value"].c, b["value"].h], alpha: 1 });
/** An edit's two codes (taken: a note; not taken: a warning) and a pin's two (kept; kept over something the author wrote): a test that asks for one gets both, and checks the level. */
const PAIR: Record<string, string> = { "import.edited": "import.edit-unapplied", "import.pinned": "import.pin-replaced" };
const level = (r: Awaited<ReturnType<typeof fromDTCG>>, code: string) => r.messages.filter((m) => m.code === code || m.code === PAIR[code]);
/**
 * Every `unpin` is independent (Q1168): in list order and reversed, each sentence restores the model and the export of the import without the pins; each alone, in any place of the order
 * (first, then the others), too; and one alone undoes only its own cell (the model changes there and the other pins stay).
 */
const unpinsRestore = async (files: Record<string, string>, r: Awaited<ReturnType<typeof fromDTCG>>, { byteEqual = true, options = {} }: { byteEqual?: boolean; options?: R } = {}) => {
  const plain = (await fromDTCG({ files }, options)).raw as R;
  const was = await modelOf(plain, options);
  const pins = r.pins!;
  const all = async (order: number[]): Promise<void> => {
    let raw = r.raw as R;
    for (const i of order) raw = undo(raw, pins[i]!.unpin);
    expect(changed(was, await modelOf(raw, options))).toEqual([]);
    // two pins that share a bare seed leave it an entry (`{ base, ladder: { at: {} } }`) whichever is undone last: the same model, another export
    if (byteEqual) expect(await exported(raw, options)).toEqual(files);
  };
  const idx = pins.map((_, i) => i);
  await all(idx);
  await all([...idx].reverse());
  const pinned = await modelOf(r.raw as R, options);
  for (const i of idx) {
    await all([i, ...idx.filter((j) => j !== i)]); // this one first, then the others
    const one = await modelOf(undo(r.raw as R, pins[i]!.unpin), options);
    const moved = changed(pinned, one);
    if (changed(was, pinned).length > 0) {
      expect(moved.length).toBeGreaterThan(0); // it undid something
      expect(moved.every((p) => changed(was, pinned).includes(p))).toBe(true); // and only what the pins had changed
    } else expect(JSON.stringify(undo(r.raw as R, pins[i]!.unpin))).not.toBe(JSON.stringify(r.raw)); // a token the model does not hold (a mixin): the raw theme changed
  }
};

describe("a ladder step is pinned with ladder.at", () => {
  it("edited in every cell, to one colour: the base's ladder.at; the model changes there and in what reads it", async () => {
    const t = brand();
    const files = await exported(t);
    const r = await importEdited(files, (doc) => {
      at(doc("base.tokens.json"), "colors.brand.600")["$value"] = colour(GREY);
      at(doc("theme.dark.tokens.json"), "colors.brand.600")["$value"] = colour(GREY);
    });
    // the seed `ladder: "#…"` became `{ base, ladder }` with the first pin, and each unpin is a sentence of its own that undoes the whole of it (both cells are one colour, so one write)
    const unpin = 'restore `colors.brand.ladder` to "#6d28d9"; delete `colors.brand.base`';
    expect(r.pins).toEqual([
      { path: "colors.brand.600", cell: "default", old: expect.stringMatching(/^#/), new: "#333333", unpin },
      { path: "colors.brand.600", cell: "theme=dark", old: expect.stringMatching(/^#/), new: "#333333", unpin },
    ]);
    expect((r.raw as R)["colors"]["brand"]).toEqual({ base: "#6d28d9", ladder: { at: { 600: "#333333" } }, modes: { theme: { dark: "#a78bfa" } } });
    const before = await modelOf(t);
    const after = await modelOf(r.raw as R);
    expect(changed(before, after)).toEqual(["colors.brand.600", "colors.link"]); // the pinned step, and the token that reads it
    expect(after).toEqual(await modelOf({ ...t, colors: { ...t["colors"], brand: { base: "#6d28d9", ladder: { at: { 600: "#333333" } }, modes: { theme: { dark: "#a78bfa" } } } } }));
    await unpinsRestore(files, r);
  });

  it("edited only in theme=dark: ladder.at inside the dark entry; the light cell keeps following the seed", async () => {
    const t = brand();
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("theme.dark.tokens.json"), "colors.brand.600")["$value"] = colour(GREY)));
    expect(r.pins).toMatchObject([{ path: "colors.brand.600", cell: "theme=dark", new: "#333333", unpin: 'restore `colors.brand.ladder` to "#6d28d9"; restore `colors.brand.modes.theme.dark` to "#a78bfa"; delete `colors.brand.base`' }]);
    expect((r.raw as R)["colors"]["brand"]["modes"]["theme"]["dark"]).toEqual({ base: "#a78bfa", ladder: { at: { 600: "#333333" } } });
    expect(changed(await modelOf(t), await modelOf(r.raw as R))).toEqual(["colors.brand.600"]); // `colors.link` reads the light cell
    expect(level(r, "import.pinned")[0]!.problem).not.toContain("no longer reach"); // only `at` is written in the cell: it merges with the base ladder, nothing is copied
    await unpinsRestore(files, r);
  });

  it("edited at default while a dark cell exists: pinned in the base, and the dark cell is pinned back to its old colour", async () => {
    const t = brand();
    const files = await exported(t);
    const was = await modelOf(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.brand.600")["$value"] = colour(GREY)));
    const brandRaw = (r.raw as R)["colors"]["brand"];
    expect(brandRaw["ladder"]["at"]["600"]).toBe("#333333");
    expect(brandRaw["modes"]["theme"]["dark"]["ladder"]["at"]["600"]).toMatch(/^#/); // the dark cell keeps the colour it had
    const after = await modelOf(r.raw as R);
    expect(changed(was, after)).toEqual(["colors.brand.600", "colors.link"]);
    const x = JSON.parse(after.get("colors.brand.600")!) as R;
    const y = JSON.parse(was.get("colors.brand.600")!) as R;
    expect(x[1]).toHaveLength(y[1].length);
    expect(near(x[1][0][1], y[1][0][1])).toBe(true); // the dark override is as it was (to the colour the profile wrote)
    expect(x[0]).not.toEqual(y[0]); // the default cell is the pin
    await unpinsRestore(files, r);
  });

  it("a default edit is every context without a cell of its own (the files resolve them to the base)", async () => {
    const t: R = { format: 2, modes: { palette: ["plain", "pastel", "neon"] }, colors: { brand: { ladder: "#6d28d9", modes: { palette: { pastel: "#e9a8d0" } } } } };
    const files = await exported(t);
    const was = await modelOf(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.brand.600")["$value"] = colour(GREY)));
    expect(r.pins).toHaveLength(1);
    const cells = (m: Map<string, string>) => (JSON.parse(m.get("colors.brand.600")!) as R[])[2] as R[];
    const after = cells(await modelOf(r.raw as R));
    const before = cells(was);
    const by = (c: R[], ctx: string) => JSON.stringify(c.find((x) => x.modes.palette === ctx)?.computed);
    expect(by(after, "plain")).not.toBe(by(before, "plain"));
    expect(by(after, "neon")).not.toBe(by(before, "neon")); // follows the edited base
    expect(by(after, "neon")).toBe(by(after, "plain"));
    expect(near(JSON.parse(by(after, "pastel")), JSON.parse(by(before, "pastel")))).toBe(true); // has its own cell: unchanged (to the colour the profile wrote)
    await unpinsRestore(files, r);
  });

  it("a step the author had already placed with `at` is replaced, and unpin puts the author's value back", async () => {
    const t: R = { format: 2, colors: { neutral: { base: "oklch(52% 0.012 280)", ladder: { at: { 50: { l: 98, c: 0.5 }, 300: { l: 80, c: 0.5 } } } } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.neutral.300")["$value"] = colour(GREY)));
    expect((r.raw as R)["colors"]["neutral"]["ladder"]["at"]).toEqual({ 50: { l: 98, c: 0.5 }, 300: "#333333" });
    expect(r.pins).toMatchObject([{ unpin: 'restore `colors.neutral.ladder.at.300` to {"l":80,"c":0.5}' }]);
    expect(level(r, "import.pinned")[0]).toMatchObject({ code: "import.pin-replaced", level: "warning" }); // it replaced something the author wrote
    await unpinsRestore(files, r);
  });

  it("the seed of a bare `ladder: \"#…\"` is a literal in its place, not a step", async () => {
    const t: R = { format: 2, colors: { blue: { ladder: "oklch(62% 0.18 245)" } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.blue.$root")["$value"] = colour(GREY)));
    expect((r.raw as R)["colors"]["blue"]).toEqual({ ladder: "#333333" });
    expect(r.pins).toMatchObject([{ path: "colors.blue", unpin: 'restore `colors.blue.ladder` to "oklch(62% 0.18 245)"' }]);
    await modelOf(r.raw as R);
    await unpinsRestore(files, r);
  });

  it("a bare ladder seed with a step edited becomes { base, ladder: { at } }, and unpin restores the entry", async () => {
    const t: R = { format: 2, colors: { blue: { ladder: "oklch(62% 0.18 245)" } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.blue.200")["$value"] = colour(GREY)));
    expect((r.raw as R)["colors"]["blue"]).toEqual({ base: "oklch(62% 0.18 245)", ladder: { at: { 200: "#333333" } } });
    expect(r.pins).toMatchObject([{ unpin: 'restore `colors.blue.ladder` to "oklch(62% 0.18 245)"; delete `colors.blue.base`' }]);
    expect(level(r, "import.pinned")[0]!.problem).toContain("is now `{ base, ladder: { at } }`");
    await unpinsRestore(files, r);
  });
});

describe("any other made or raw cell becomes a literal", () => {
  const derived = (): R => brand({ tint: { base: { ref: "colors.brand.500", modifiers: [{ alpha: 0.5 }] }, modes: { theme: { dark: { ref: "colors.brand.300", modifiers: [{ alpha: 0.5 }] } } } } });

  it("a derived colour edited at default gets the literal in its base, and in one mode, that cell", async () => {
    const t = derived();
    const files = await exported(t);
    const d = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.tint")["$value"] = colour([0.1, 0.2, 0.3])));
    expect(d.pins).toMatchObject([{ path: "colors.tint", cell: "default", new: "#1a334d" }]);
    expect((d.raw as R)["colors"]["tint"]["base"]).toBe("#1a334d");
    expect((d.raw as R)["colors"]["tint"]["modes"]).toEqual(t["colors"]["tint"]["modes"]);
    expect(changed(await modelOf(t), await modelOf(d.raw as R))).toEqual(["colors.tint"]);
    expect(level(d, "import.pinned")[0]).toMatchObject({ level: "warning" }); // a derivation was replaced
    await unpinsRestore(files, d);
    const m = await importEdited(files, (doc) => (at(doc("theme.dark.tokens.json"), "colors.tint")["$value"] = colour([0.1, 0.2, 0.3])));
    expect(m.pins).toMatchObject([{ path: "colors.tint", cell: "theme=dark", new: "#1a334d" }]);
    expect((m.raw as R)["colors"]["tint"]["modes"]["theme"]["dark"]).toBe("#1a334d");
    expect((m.raw as R)["colors"]["tint"]["base"]).toEqual(t["colors"]["tint"]["base"]);
    expect(changed(await modelOf(t), await modelOf(m.raw as R))).toEqual(["colors.tint"]);
    await unpinsRestore(files, m);
  });

  it("an alias cell edited becomes a literal there, and the line says so", async () => {
    const t = brand();
    t["colors"]["edge"] = { base: { ref: "colors.brand.500" }, modes: { theme: { dark: { ref: "colors.brand.300" } } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("theme.dark.tokens.json"), "colors.edge")["$value"] = colour([0.1, 0.2, 0.3])));
    expect(r.pins).toMatchObject([{ cell: "theme=dark", old: "{colors.brand.300}", unpin: `restore \`colors.edge.modes.theme.dark\` to {"ref":"colors.brand.300"}` }]);
    expect(level(r, "import.pinned")[0]!.problem).toContain("it was the alias {colors.brand.300}, now a literal");
    await unpinsRestore(files, r);
  });

  it("an edit to another alias is kept as the alias", async () => {
    const t = brand();
    t["colors"]["edge"] = { base: { ref: "colors.brand.500" }, modes: { theme: { dark: { ref: "colors.brand.300" } } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("theme.dark.tokens.json"), "colors.edge")["$value"] = "{colors.brand.700}"));
    expect((r.raw as R)["colors"]["edge"]["modes"]["theme"]["dark"]).toEqual({ ref: "colors.brand.700" });
    expect(level(r, "import.pinned")[0]!.problem).toContain("kept as the alias {colors.brand.700}");
    await unpinsRestore(files, r);
  });

  it("an oklch literal edited becomes a hex literal; a \"12px\" edited to 14px becomes 14", async () => {
    const t: R = { format: 2, colors: { pop: "oklch(60% 0.2 30)" }, layout: { sizes: { pad: "12px" } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => {
      at(doc("base.tokens.json"), "colors.pop")["$value"] = colour([0.1, 0.9, 0.1]);
      at(doc("base.tokens.json"), "layout.sizes.pad")["$value"] = { value: 14, unit: "px" };
    });
    expect((r.raw as R)["colors"]["pop"]).toBe("#1ae61a");
    expect((r.raw as R)["layout"]["sizes"]["pad"]).toBe(14);
    expect(r.pins).toEqual([
      { path: "colors.pop", cell: "default", old: expect.stringMatching(/^#/), new: "#1ae61a", unpin: 'restore `colors.pop` to "oklch(60% 0.2 30)"' },
      { path: "layout.sizes.pad", cell: "default", old: "12px", new: "14px", unpin: 'restore `layout.sizes.pad` to "12px"' },
    ]);
    expect(level(r, "import.pinned").map((m) => m.level)).toEqual(["warning", "warning"]); // each replaced a value the author wrote there (a seed, a length)
    expect(changed(await modelOf(t), await modelOf(r.raw as R))).toEqual(["colors.pop", "layout.sizes.pad"]);
    await unpinsRestore(files, r);
  });

  it("a { base, modes } token edited at default sets its base and keeps its mode cells; a mode cell replaces that cell", async () => {
    const t: R = { format: 2, modes: { size: ["md", "sm", "lg"] }, layout: { sizes: { hi: 40, lo: 32, control: { base: { ref: "layout.sizes.hi" }, modes: { size: { sm: { ref: "layout.sizes.lo" } } } } } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.sizes.control")["$value"] = { value: 77, unit: "px" }));
    expect((r.raw as R)["layout"]["sizes"]["control"]).toEqual({ base: 77, modes: { size: { sm: { ref: "layout.sizes.lo" } } } });
    expect(r.pins).toMatchObject([{ unpin: 'restore `layout.sizes.control.base` to {"ref":"layout.sizes.hi"}' }]);
    const after = await modelOf(r.raw as R);
    expect(changed(await modelOf(t), after)).toEqual(["layout.sizes.control"]);
    await unpinsRestore(files, r);
    const m = await importEdited(files, (doc) => (at(doc("size.sm.tokens.json"), "layout.sizes.control")["$value"] = { value: 30, unit: "px" }));
    expect((m.raw as R)["layout"]["sizes"]["control"]).toEqual({ base: { ref: "layout.sizes.hi" }, modes: { size: { sm: 30 } } });
    await unpinsRestore(files, m);
  });

  it("a cell held in a group's mode-first table is written there, not in a table of the token", async () => {
    const t: R = { format: 2, modes: MODES, colors: { ground: "#222222", accent: { base: "#2563eb", hover: { ref: "colors.ground" }, modes: { theme: { dark: { hover: "#93c5fd" } } } } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("theme.dark.tokens.json"), "colors.accent.hover")["$value"] = colour(GREY)));
    expect((r.raw as R)["colors"]["accent"]["modes"]["theme"]["dark"]["hover"]).toBe("#333333");
    expect((r.raw as R)["colors"]["accent"]["hover"]).toEqual(t["colors"]["accent"]["hover"]);
    expect(changed(await modelOf(t), await modelOf(r.raw as R))).toEqual(["colors.accent.hover"]);
    await unpinsRestore(files, r);
  });

  it("a composite line names the changed member", async () => {
    const t = JSON.parse(JSON.stringify((await import(pathToFileURL(golden("theme", "theme.ts")).href)).default)) as R;
    const files = await exported(t);
    const was = JSON.parse(files["base.tokens.json"]!) as R;
    const focus = JSON.parse(JSON.stringify(at(was, "effects.shadow.focus")["$value"])) as R[];
    focus[0]!["blur"] = { value: 9, unit: "px" };
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "effects.shadow.focus")["$value"] = focus));
    const line = level(r, "import.pinned")[0]!;
    expect(line.problem).toMatch(/^effects\.shadow\.focus \(default\): \[0\]\.blur: 0px → 9px, /);
    expect(r.pins![0]).toMatchObject({ old: "[0].blur: 0px", new: "[0].blur: 9px" });
    expect(changed(await modelOf(t), await modelOf(r.raw as R))).toEqual(["effects.shadow.focus"]);
    await unpinsRestore(files, r);
  });

  it("a mixin pin adds no member the raw theme did not have (the worked example's typography mixin)", async () => {
    const t = JSON.parse(JSON.stringify((await import(pathToFileURL(golden("theme", "theme.ts")).href)).default)) as R;
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "typography.mixins.control")["$value"] = { fontFamily: "{typography.fontFamily.$root}", fontSize: { value: 33, unit: "px" }, fontWeight: "{typography.fontWeight.medium}", lineHeight: "{typography.lineHeight.snug}", letterSpacing: { value: 0, unit: "px" } }));
    expect(r.pins).toHaveLength(1);
    expect(Object.keys((r.raw as R)["typography"]["mixins"]["control"]["css"])).toEqual(Object.keys(t["typography"]["mixins"]["control"]["css"]));
    expect((r.raw as R)["typography"]["mixins"]["control"]["css"]["fontSize"]).toBe(33);
    await unpinsRestore(files, r);
  });
});

describe("the check: a pin is kept only when it builds and moves nothing else", () => {
  it("the ladder's own step (the anchor) would re-anchor the ladder: not kept, and the warning says why", async () => {
    const t: R = { format: 2, colors: { blue: { ladder: "oklch(62% 0.18 245)" } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.blue.500")["$value"] = colour(GREY)));
    expect(r.pins).toBeUndefined();
    expect(JSON.stringify(r.raw)).toBe(JSON.stringify(t));
    const w = level(r, "import.edited");
    expect(w).toHaveLength(1);
    expect(w[0]!.level).toBe("warning");
    expect(w[0]!.fix).toContain("re-anchors the ladder");
    expect(w[0]!.fix).toContain("by hand");
  });

  it("a scale step is pinned in the scale's `at`: a factor map becomes the object form, and the unpin deletes the leaf", async () => {
    const t: R = { format: 2, layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 8 } } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.spacing.md")["$value"] = { value: 99, unit: "px" }));
    expect(r.edits).toMatchObject([{ path: "layout.spacing.md", raw: "layout.spacing.scale", applied: false, readable: true }]);
    expect(r.raw).toEqual({ format: 2, layout: { spacing: { base: 4, scale: { factors: { sm: 2, md: 4, lg: 8 }, at: { md: 99 } } } } });
    expect(r.pins).toHaveLength(1);
    expect(r.pins![0]!.unpin).toBe('restore `layout.spacing.scale` to {"sm":2,"md":4,"lg":8}'); // the one pin that made the object form puts the map back whole
    expect(undo(r.raw as R, r.pins![0]!.unpin)).toEqual(t);
    expect(level(r, "import.edited")).toEqual([]);
    expect(level(r, "import.pinned")).toHaveLength(1);
  });

  it("a ratio shorthand becomes { ratio, at }; an edit in one mode is that cell's scale.at", async () => {
    const t: R = { format: 2, modes: { density: { values: ["roomy", "compact"], flip: false } }, layout: { spacing: { base: 4, scale: 1.5 } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.spacing.lg")["$value"] = { value: 30, unit: "px" }));
    expect(r.raw).toEqual({ format: 2, modes: t["modes"], layout: { spacing: { base: 4, scale: { ratio: 1.5, at: { lg: 30 } } } } });
    expect(r.pins![0]!.unpin).toBe("restore `layout.spacing.scale` to 1.5");
    expect(undo(r.raw as R, r.pins![0]!.unpin)).toEqual(t);
  });

  it("a theme with scale.at round-trips through the export and the import: the same raw theme and model", async () => {
    const t: R = { format: 2, modes: { density: { values: ["roomy", "compact"], flip: false } }, layout: { spacing: { base: 4, scale: { ratio: 1.5, at: { lg: 20 } }, modes: { density: { compact: { scale: { at: { lg: 22, sm: 3 } } } } } } } };
    const files = await exported(t);
    const r = await fromDTCG({ files }, {});
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(r.raw).toEqual(t);
    expect(await modelOf(r.raw as R)).toEqual(await modelOf(t));
  });

  it("a rem edit of a scale step stays rem whatever the root size, and re-exports as the same rem (rootSize 10)", async () => {
    const t: R = { format: 2, rootSize: 10, layout: { spacing: { base: 4, scale: { ratio: 1.5 } } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.spacing.lg")["$value"] = { value: 2, unit: "rem" }));
    expect((r.raw as R)["layout"]["spacing"]["scale"]).toEqual({ ratio: 1.5, at: { lg: "2rem" } });
    expect(level(r, "import.edited")).toEqual([]);
    expect(at(filesOf(await exported(r.raw as R))["base.tokens.json"]!, "layout.spacing.lg")["$value"]).toEqual({ value: 2, unit: "rem" });
    // a px edit is a number, and a time a number of ms
    const p = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.spacing.lg")["$value"] = { value: 30, unit: "px" }));
    expect((p.raw as R)["layout"]["spacing"]["scale"]).toEqual({ ratio: 1.5, at: { lg: 30 } });
  });

  it("a mode cell edit over a base { factors }: the cell is written so it builds, with the factors merged in", async () => {
    const t: R = { format: 2, modes: { density: { values: ["roomy", "compact"], flip: false } }, layout: { spacing: { base: 4, scale: { factors: { sm: 2, md: 4, lg: 8 } }, modes: { density: { compact: { base: 3, scale: { md: 5 } } } } } } };
    const files = await exported(t);
    const file = Object.keys(files).find((k) => /compact/.test(k))!;
    const r = await importEdited(files, (doc) => (at(doc(file), "layout.spacing.lg")["$value"] = { value: 31, unit: "px" }));
    expect(r.pins).toHaveLength(1);
    expect(level(r, "import.edited")).toEqual([]);
    expect((r.raw as R)["layout"]["spacing"]["modes"]["density"]["compact"]["scale"]).toEqual({ factors: { sm: 2, md: 5, lg: 8 }, at: { lg: 31 } });
    expect(r.pins![0]!.unpin).toBe('restore `layout.spacing.modes.density.compact.scale` to {"md":5}'); // the cell's own bare map comes back whole
    const after = await modelOf(r.raw as R);
    expect(JSON.parse(after.get("layout.spacing.lg")!)[1]).toEqual([[{ mode: { density: "compact" } }, { kind: "length", value: 31, unit: "px" }]]);
  });

  it("a child's pin over a parent's bare factor map is { at } and builds", async () => {
    const parent: R = { format: 2, layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 8 } } } };
    const child: R = { extends: "@acme/base" };
    const options = { load: async (t: { name: string }) => (t.name === "@acme/base" ? parent : undefined) };
    const files = await exported(child, options);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.spacing.md")["$value"] = { value: 99, unit: "px" }), options);
    expect(r.pins).toHaveLength(1);
    expect(level(r, "import.edited")).toEqual([]);
    expect((r.raw as R)["layout"]["spacing"]["scale"]).toEqual({ at: { md: 99 } });
    expect(r.pins![0]!.unpin).toBe("delete `layout.spacing.scale.at.md`");
    const built = await modelOf(r.raw as R, options);
    expect(JSON.parse(built.get("layout.spacing.md")!)[0]).toEqual({ kind: "length", value: 99, unit: "px" });
    expect(JSON.parse(built.get("layout.spacing.sm")!)[0]).toEqual({ kind: "length", value: 8, unit: "px" });
  });

  it("the pin-back line says value for a length, an alias edit of a scale step has its own sentence", async () => {
    const t: R = { format: 2, modes: { density: { values: ["roomy", "compact"], flip: false } }, layout: { spacing: { base: 4, scale: { ratio: 1.5 }, modes: { density: { compact: { base: 3 } } } } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.spacing.lg")["$value"] = { value: 30, unit: "px" }));
    const line = level(r, "import.pinned")[0]!.problem;
    expect(line).toContain("keeps the value it had");
    expect(line).not.toContain("colour");
    const alias = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.spacing.lg")["$value"] = "{layout.spacing.md}"));
    expect(alias.pins).toBeUndefined();
    const w = level(alias, "import.edited")[0]!;
    expect(w.fix).toContain("a scale step's `at` takes a number of px or a px/rem/em length, not an alias");
    expect(w.fix).not.toContain("ladder");
  });

  it("a mode cell's scale pin is undone by its unpin (the entry keeps its other keys), and the model is the import's", async () => {
    const t: R = { format: 2, modes: { density: { values: ["roomy", "compact"], flip: false } }, layout: { spacing: { base: 4, scale: { ratio: 1.5, at: { sm: 3 } }, modes: { density: { compact: { base: 3 } } } } } };
    const files = await exported(t);
    const file = Object.keys(files).find((k) => /compact/.test(k))!;
    const r = await importEdited(files, (doc) => (at(doc(file), "layout.spacing.lg")["$value"] = { value: 31, unit: "px" }));
    const undone = undo(r.raw as R, r.pins![0]!.unpin);
    expect(await modelOf(undone)).toEqual(await modelOf(await fromDTCG({ files }, {}).then((x) => x.raw as R)));
    expect((undone["layout"] as R)["spacing"]["modes"]["density"]["compact"]["base"]).toBe(3);
  });

  it("a scale that is already the object form: the unpin names the leaf", async () => {
    const t: R = { format: 2, layout: { spacing: { base: 4, scale: { ratio: 1.5 } } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.spacing.lg")["$value"] = { value: 30, unit: "px" }));
    expect((r.raw as R)["layout"]["spacing"]["scale"]).toEqual({ ratio: 1.5, at: { lg: 30 } });
    expect(r.pins![0]!.unpin).toBe("delete `layout.spacing.scale.at.lg`");
  });

  it("a scale step edited in one mode only: that cell's scale.at, the other cells keep following the seed", async () => {
    const t: R = { format: 2, modes: { density: { values: ["roomy", "compact"], flip: false } }, layout: { spacing: { base: 4, scale: { ratio: 1.5, at: { sm: 3 } }, modes: { density: { compact: { base: 3 } } } } } };
    const files = await exported(t);
    const file = Object.keys(files).find((k) => /compact/.test(k))!;
    const r = await importEdited(files, (doc) => (at(doc(file), "layout.spacing.lg")["$value"] = { value: 31, unit: "px" }));
    expect(r.pins).toHaveLength(1);
    expect(r.pins![0]!.unpin).toBe("delete `layout.spacing.modes.density.compact.scale.at.lg`");
    expect((r.raw as R)["layout"]["spacing"]["modes"]["density"]["compact"]).toEqual({ base: 3, scale: { at: { lg: 31 } } });
    expect((r.raw as R)["layout"]["spacing"]["scale"]).toEqual({ ratio: 1.5, at: { sm: 3 } });
    expect(level(r, "import.edited")).toEqual([]);
  });

  it("a ladder step edited to an alias has no `at` form: not pinned", async () => {
    const files = await exported(brand({ other: "#102030" }));
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.brand.600")["$value"] = "{colors.other}"));
    expect(r.pins).toBeUndefined();
    expect(level(r, "import.edited")[0]!.fix).toContain("not an alias");
  });

  it("a colour literal where the shape holds a reference does not build: not kept, the good pins of the same import are", async () => {
    const t = JSON.parse(JSON.stringify((await import(pathToFileURL(golden("theme", "theme.ts")).href)).default)) as R;
    const files = await exported(t);
    const sm = JSON.parse(JSON.stringify(at(JSON.parse(files["base.tokens.json"]!) as R, "effects.shadow.sm")["$value"])) as R[];
    sm[0]!["color"] = colour([1, 0, 0]);
    const r = await importEdited(files, (doc) => {
      at(doc("base.tokens.json"), "effects.shadow.sm")["$value"] = sm;
      at(doc("base.tokens.json"), "colors.violet.600")["$value"] = colour(GREY);
    });
    expect(r.pins?.map((p) => p.path)).toEqual(["colors.violet.600"]);
    const w = level(r, "import.edited");
    expect(w.map((m) => m.path)).toEqual(["effects.shadow.sm"]);
    expect(w[0]!.fix).toContain("it does not build");
    await modelOf(r.raw as R); // what is kept builds
  });

  it("is deterministic", async () => {
    const files = await exported(brand());
    const edit = (doc: (n: string) => R) => {
      at(doc("base.tokens.json"), "colors.brand.600")["$value"] = colour(GREY);
      at(doc("theme.dark.tokens.json"), "colors.brand.300")["$value"] = colour([0.4, 0.4, 0.4]);
    };
    const a = await importEdited(files, edit);
    const b = await importEdited(files, edit);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe("the report", () => {
  it("each pin is one import.pinned in place of that cell's import.edited, the summary counts them, and an unreadable edit stays a warning", async () => {
    const files = await exported(brand());
    const r = await importEdited(files, (doc) => {
      at(doc("base.tokens.json"), "colors.brand.600")["$value"] = colour(GREY);
      at(doc("base.tokens.json"), "colors.brand.200")["$value"] = "banana";
    });
    expect(level(r, "import.pinned")).toHaveLength(1);
    expect(level(r, "import.edited").map((m) => [m.level, m.path])).toEqual([["warning", "colors.brand.ladder"]]);
    expect(level(r, "import.edited")[0]!.code).toBe("import.edit-unapplied");
    expect(level(r, "import.edits")[0]!.problem).toBe("2 edits found: 0 applied, 1 pinned, 1 not kept");
    expect(r.pins).toHaveLength(1);
    const line = level(r, "import.pinned")[0]!;
    expect(line).toMatchObject({ level: "note", path: "colors.brand.ladder.at.600" });
    expect(line.problem).toMatch(/^colors\.brand\.600 \(default\): #[0-9a-f]{6} → #333333, /);
    expect(line.fix).toMatch(/^(delete|restore) `/);
    expect(line.fix).toBe(r.pins![0]!.unpin);
  });
  it("a plain token's edit is applied, not pinned, and not listed (it has no `written`, Q1374); one that a file written before then lists is applied and listed", async () => {
    const files = await exported({ format: 2, layout: { sizes: { pad: 12 } } });
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "layout.sizes.pad")["$value"] = { value: 14, unit: "px" }));
    expect(r.pins).toBeUndefined();
    expect(r.edits).toBeUndefined();
    expect(level(r, "import.edited")).toEqual([]);
    expect((r.raw as R)["layout"]["sizes"]["pad"]).toBe(14);
    // a file with `written` on a plain token (an export before step 251) still lists it
    const old = await importEdited(files, (doc) => {
      const pad = at(doc("base.tokens.json"), "layout.sizes.pad");
      pad["$value"] = { value: 14, unit: "px" };
      pad["$extensions"] = { "com.refractkit.profile": { source: "layout.sizes.pad", written: { default: { value: 12, unit: "px" } } } };
    });
    expect(old.edits).toMatchObject([{ applied: true }]);
    expect((old.raw as R)["layout"]["sizes"]["pad"]).toBe(14);
  });
  it("no edit, no pins", async () => {
    expect((await fromDTCG({ files: await exported(brand()) })).pins).toBeUndefined();
  });
});

describe("a child theme", () => {
  const parent: R = { format: 2, colors: { neutral: { base: "oklch(52% 0.012 280)", ladder: { at: { 50: { l: 98, c: 0.5 } } } }, red: { ladder: "#dc2626" } }, layout: { sizes: { "control-md": 40 } } };
  const child: R = { extends: "@acme/system/raw", colors: { neutral: { base: "oklch(50% 0.02 250)" } } };
  const options = { load: async (t: { name: string }) => (t.name === "@acme/system/raw" ? parent : undefined) };

  it("an edited token is pinned into the child's own, so it stays a delta on the parent, and the child builds", async () => {
    const files = await exported(child, options);
    const edit = (doc: (n: string) => R) => {
      at(doc("base.tokens.json"), "colors.neutral.200")["$value"] = colour(GREY); // a ladder step
      at(doc("base.tokens.json"), "layout.sizes.control-md")["$value"] = { value: 44, unit: "px" }; // a token of the parent
    };
    const r = await importEdited(files, edit, options);
    expect(r.pins?.map((p) => [p.path, p.unpin])).toEqual([
      ["colors.neutral.200", "delete `colors.neutral.ladder`"],
      ["layout.sizes.control-md", "delete `layout`"],
    ]);
    expect(r.raw).toEqual({ extends: "@acme/system/raw", colors: { neutral: { base: "oklch(50% 0.02 250)", ladder: { at: { 200: "#333333" } } } }, layout: { sizes: { "control-md": 44 } } });
    const was = await modelOf(child, options);
    const after = await modelOf(r.raw as R, options);
    expect(changed(was, after)).toEqual(["colors.neutral.200", "layout.sizes.control-md"]); // no other step of the ladder moved
    let raw = r.raw as R;
    for (const p of r.pins!) raw = undo(raw, p.unpin);
    expect(changed(was, await modelOf(raw, options))).toEqual([]);
  });

  it("a parent form that cannot take the pin (a bare `ladder: \"#…\"` seed) is a warning with the reason", async () => {
    const files = await exported({ extends: "@acme/system/raw", colors: { neutral: { base: "oklch(50% 0.02 250)" } } }, options);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.red.600")["$value"] = colour(GREY)), options);
    expect(r.pins).toBeUndefined();
    expect(level(r, "import.edited")[0]!.fix).toContain("bare ladder");
    expect(level(r, "import.edited")[0]!.fix).toContain('{"base":"#dc2626","ladder":{"at":{"600":"#333333"}}}'); // the form to write in the child
    expect(r.raw).toEqual({ extends: "@acme/system/raw", colors: { neutral: { base: "oklch(50% 0.02 250)" } } });
  });

  it("without a way to read the parent the pin cannot be checked: not kept, and the warning says so", async () => {
    const files = await exported(child, options);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.neutral.200")["$value"] = colour(GREY)));
    expect(r.pins).toBeUndefined();
    expect(level(r, "import.edited")[0]!.fix).toContain("options.load");
    expect(level(r, "import.edited")[0]!.fix).toContain("base.tokens.json");
  });
});

// The inputs of the second blind review (docs/reviews/2026-12-22-211b-pin-r2.md), each as a test.
const worked = async (): Promise<R> => JSON.parse(JSON.stringify((await import(pathToFileURL(golden("theme", "theme.ts")).href)).default)) as R;
const hexOf = (doc: R, path: string): string => (at(doc, path)["$value"] as R)["hex"] as string;
const filesOf = (out: Record<string, string>): Record<string, R> => Object.fromEntries(Object.entries(out).map(([k, v]) => [k, JSON.parse(v) as R]));

describe("a pin shows its edit, and no pin overwrites another", () => {
  it("a seed and a step of one bare ladder edited together: both are in the raw theme, and each unpin is a sentence of its own", async () => {
    const t = brand();
    const files = await exported(t);
    const r = await importEdited(files, (doc) => {
      at(doc("base.tokens.json"), "colors.brand.$root")["$value"] = colour([0.2, 0.4, 0.8]);
      at(doc("base.tokens.json"), "colors.brand.600")["$value"] = colour([0.8, 0.2, 0.4]);
    });
    expect(r.pins?.map((p) => p.path).sort()).toEqual(["colors.brand", "colors.brand.600"]);
    expect((r.raw as R)["colors"]["brand"]["base"]).toBe("#3366cc"); // the seed edit is the base the step pin made
    expect((r.raw as R)["colors"]["brand"]["ladder"]["at"]["600"]).toBe("#cc3366");
    const re = filesOf(await exported(r.raw as R));
    expect(hexOf(re["base.tokens.json"]!, "colors.brand.600")).toBe("#cc3366");
    expect(r.pins!.map((p) => p.unpin)).toEqual(["delete `colors.brand.ladder.at.600`; delete `colors.brand.modes.theme.dark.ladder.at.600`", 'restore `colors.brand.base` to "#6d28d9"']);
    await unpinsRestore(files, r, { byteEqual: false });
  });

  it("two steps of one bare ladder: unpinning either alone leaves the other, in any order", async () => {
    const t: R = { format: 2, colors: { blue: { ladder: "oklch(62% 0.18 245)" } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => {
      at(doc("base.tokens.json"), "colors.blue.50")["$value"] = colour([0.8, 0.2, 0.4]);
      at(doc("base.tokens.json"), "colors.blue.200")["$value"] = colour([0.2, 0.4, 0.8]);
    });
    expect(r.pins!.map((p) => p.unpin)).toEqual(["delete `colors.blue.ladder.at.50`", "delete `colors.blue.ladder.at.200`"]); // the leaf each made, not the entry they share
    await unpinsRestore(files, r, { byteEqual: false });
  });

  it("a dark seed and a dark step: the step's unpin is its leaf, the seed's puts the old seed back", async () => {
    const files = await exported(brand());
    const r = await importEdited(files, (doc) => {
      at(doc("theme.dark.tokens.json"), "colors.brand.$root")["$value"] = colour([0.2, 0.4, 0.8]);
      at(doc("theme.dark.tokens.json"), "colors.brand.600")["$value"] = colour([0.8, 0.2, 0.4]);
    });
    expect(r.pins).toHaveLength(2);
    expect(r.pins!.map((p) => p.unpin)).toEqual(["delete `colors.brand.modes.theme.dark.ladder.at.600`", 'restore `colors.brand.modes.theme.dark.base` to "#a78bfa"']);
    await unpinsRestore(files, r, { byteEqual: false });
  });

  it("a linear ladder with a dark seed: a default edit of a step pins the dark cell back, and is not refused", async () => {
    const t: R = { format: 2, modes: MODES, colors: { neutral: { base: "oklch(52% 0.012 280)", ladder: { curve: "linear" }, modes: { theme: { dark: "oklch(60% 0.02 295)" } } } } };
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.neutral.300")["$value"] = colour(GREY)));
    expect(r.pins).toHaveLength(1);
    const dark = (r.raw as R)["colors"]["neutral"]["modes"]["theme"]["dark"];
    expect(dark["ladder"]["at"]["300"]).toMatch(/^#/); // the colour the dark cell had
    await unpinsRestore(files, r);
  });

  it("a mode cell's `ladder: { at }` alone gives the model the full copy of the ladder gives, with and without a seed in the cell", async () => {
    const forms: (R | true)[] = [{ curve: "linear", labels: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900], at: { 50: { l: 96, c: 0.9 } } }, { curve: "linear", labels: [100, 300, 500] }, true, { labels: [100, 300, 500], at: { 100: { l: 90 } } }];
    for (const ladder of forms) {
      for (const seed of [undefined, "#a78bfa"]) {
        const label = ladder === true || !Array.isArray(ladder["labels"]) ? 500 : (ladder["labels"] as number[])[1]!;
        const cell = (inner: R): R => ({ format: 2, modes: MODES, colors: { n: { base: "oklch(52% 0.012 280)", ladder, modes: { theme: { dark: { ...(seed === undefined ? {} : { base: seed }), ladder: inner } } } } } });
        const full = ladder === true ? { at: { [label]: "#336699" } } : { ...(ladder as R), at: { ...((ladder as R)["at"] ?? {}), [label]: "#336699" } };
        expect(changed(await modelOf(cell(full)), await modelOf(cell({ at: { [label]: "#336699" } })))).toEqual([]);
      }
    }
  });

  it("a mode-cell pin writes only `ladder.at` in the cell: no copy of the curve, labels or other steps", async () => {
    const t = await worked();
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("theme.dark.tokens.json"), "colors")["neutral"] = { 400: { $type: "color", $value: colour(GREY) } })); // a step the dark file adds
    expect(r.pins).toHaveLength(1);
    const dark = (r.raw as R)["colors"]["neutral"]["modes"]["theme"]["dark"];
    expect(dark["ladder"]).toEqual({ at: { 400: "#333333" } });
    expect(level(r, "import.pinned")[0]!.problem).not.toContain("no longer reach");
  });

  it("a child's pin on a parent's bare seed ladder stays a warning, and the fix names the form to write in the child", async () => {
    const parent = await worked();
    const child: R = { extends: "@acme/base", colors: { accent: { palette: "blue" } } };
    const options = { load: async (t: { name: string }) => (t.name === "@acme/base" ? parent : undefined) };
    const files = await exported(child, options);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.blue.50")["$value"] = colour(GREY)), options);
    expect(r.pins).toBeUndefined();
    expect(level(r, "import.edited")[0]!.fix).toMatch(/write `\{"base":"#[0-9a-f]{6}","ladder":\{"at":\{"50":"#333333"\}\}\}` at `colors\.blue` in the child's raw theme/);
  });

  it("a child over a parent's bare ladder: a seed and a step edited together are both pinned, the child's palette stays, and every pin shows its edit", async () => {
    const parent = await worked();
    const child: R = { extends: "@acme/base", colors: { accent: { palette: "blue" } } };
    const options = { load: async (t: { name: string }) => (t.name === "@acme/base" ? parent : undefined) };
    const files = await exported(child, options);
    const r = await importEdited(
      files,
      (doc) => {
        at(doc("base.tokens.json"), "colors.blue.$root")["$value"] = colour([0.2, 0.4, 0.8]);
        at(doc("base.tokens.json"), "colors.blue.50")["$value"] = colour([0.8, 0.2, 0.4]);
      },
      options,
    );
    expect(r.pins?.map((p) => p.path).sort()).toEqual(["colors.blue", "colors.blue.50"]);
    expect((r.raw as R)["colors"]["accent"]).toEqual({ palette: "blue" });
    expect((r.raw as R)["colors"]["blue"]).toEqual({ base: "#3366cc", ladder: { at: { 50: "#cc3366" } } });
    const re = filesOf(await exported(r.raw as R, options));
    expect(hexOf(re["base.tokens.json"]!, "colors.blue.50")).toBe("#cc3366");
    expect(hexOf(re["base.tokens.json"]!, "colors.blue.$root")).toBe("#3366cc");
    // each unpin alone builds (the seed's puts the colour the profile wrote, the parent's own text is only in the parent's raw theme)
    for (const p of r.pins!) expect(changed(await modelOf(undo(r.raw as R, p.unpin), options), await modelOf(r.raw as R, options)).length).toBeGreaterThan(0);
  });

  it("a child's default edit of a group that names a palette sets its base and leaves the palette", async () => {
    const parent = await worked();
    const child: R = { extends: "@acme/base", colors: { accent: { palette: "blue" } } };
    const options = { load: async (t: { name: string }) => (t.name === "@acme/base" ? parent : undefined) };
    const files = await exported(child, options);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.accent.$root")["$value"] = colour(GREY)), options);
    expect(r.pins).toHaveLength(1);
    expect((r.raw as R)["colors"]["accent"]).toEqual({ palette: "blue", base: "#333333" });
    expect(level(r, "import.pinned")[0]!.problem).toContain("a literal in the base"); // the group has a base now
    // a child's cell that is no base says no base: `colors.accent.hover` is a child token of the group
    const h = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "colors.accent.hover")["$value"] = colour(GREY)), options);
    expect(h.pins).toHaveLength(1);
    expect(level(h, "import.pinned")[0]!.problem).toMatch(/kept as a literal \(it was the alias/);
    expect(level(h, "import.pinned")[0]!.problem).not.toContain("in the base");
  });
});

describe("the number a cell held, the levels, and what the line says", () => {
  it("a rem edit of a number-based scale base is pinned as the number of px, at 16 px per rem, and the line says so", async () => {
    const t = await worked();
    const files = await exported(t);
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "typography.fontSize.$root")["$value"] = { value: 1.125, unit: "rem" }));
    expect(r.pins).toHaveLength(1);
    expect((r.raw as R)["typography"]["fontSize"]["base"]).toBe(18);
    expect(level(r, "import.pinned")[0]!.problem).toContain("the number 18 (1.125rem at 16 px per rem)");
    await unpinsRestore(files, r);
  });

  it("the level is a warning when the pin replaces what the author wrote and a note when it adds a place; a seed pin says how many tokens follow", async () => {
    const files = await exported(brand());
    const r = await importEdited(files, (doc) => {
      at(doc("base.tokens.json"), "colors.brand.600")["$value"] = colour(GREY); // adds `at.600`
      at(doc("base.tokens.json"), "colors.brand.$root")["$value"] = colour([0.2, 0.4, 0.8]); // replaces the seed
    });
    const lines = level(r, "import.pinned");
    expect(lines.map((m) => m.level)).toEqual(["note", "warning"]);
    expect(lines[1]!.problem).toMatch(/\d+ tokens follow it/);
    expect(lines[0]!.problem).not.toContain("tokens follow");
  });

  it("a cell a context file added to a plain token is read by the import, with or without a profile `source` (no source is its path, step 251): the raw theme has it, and no edit is listed", async () => {
    const t = await worked();
    const files = await exported(t);
    for (const withProfile of [false, true]) {
      const docs = filesOf(files);
      at(docs["theme.dark.tokens.json"]!, "colors")["white"] = { $type: "color", $value: colour([0.0667, 0.1333, 0.2]), ...(withProfile && { $extensions: { "com.refractkit.profile": { source: "colors.white" } } }) };
      const r = await fromDTCG({ files: Object.fromEntries(Object.entries(docs).map(([k, v]) => [k, JSON.stringify(v)])) });
      expect((r.raw as R)["colors"]["white"]["modes"]["theme"]["dark"]).toBe("#112233");
      expect(r.edits, String(withProfile)).toBeUndefined();
      expect(level(r, "import.edited"), String(withProfile)).toEqual([]);
    }
  });
});

describe("an applied edit that does not build is undone", () => {
  it("a plain edit that makes the theme unbuildable cannot be undone (no `written`): it is an `import.unbuildable` warning with the build error, and the other pins are still verified and kept", async () => {
    const t = await worked();
    const files = await exported(t);
    const r = await importEdited(files, (doc) => {
      at(doc("base.tokens.json"), "effects.opacity.$root")["$value"] = 1.3;
      at(doc("base.tokens.json"), "colors.neutral.400")["$value"] = colour(GREY);
    });
    expect(r.pins?.map((p) => p.path)).toEqual(["colors.neutral.400"]);
    const w = level(r, "import.unbuildable");
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ level: "warning", path: "effects.opacity" });
    expect(w[0]!.problem).toContain("out-of-range");
    expect(level(r, "import.edited").filter((m) => m.level === "warning")).toEqual([]);
    expect((r.raw as R)["effects"]["opacity"]).not.toEqual(t["effects"]["opacity"]); // the raw theme holds the value as the file has it
  });
  it("an unbuildable plain value with no other edit is the same warning (the theme is built even when no edit was found)", async () => {
    const files = await exported({ format: 2, effects: { opacity: { muted: 0.5, soft: 0.2 } }, colors: { flat: "#336699" } });
    const r = await importEdited(files, (doc) => (at(doc("base.tokens.json"), "effects.opacity.muted")["$value"] = 1.3));
    expect(r.edits).toBeUndefined();
    const w = level(r, "import.unbuildable");
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ level: "warning", path: "effects.opacity.muted" });
    expect(w[0]!.problem).toContain("out-of-range");
    expect(level(r, "import.unbuildable").length).toBe(1);
    const fine = await importEdited(files, () => undefined);
    expect(level(fine, "import.unbuildable")).toEqual([]);
  });
  it("a plain edit that makes the theme unbuildable is undone with the profile's value and named when a file written before step 251 gives the token `written`; the pins are then verified as usual", async () => {
    const t = await worked();
    const files = await exported(t);
    const r = await importEdited(files, (doc) => {
      const opacity = at(doc("base.tokens.json"), "effects.opacity.$root");
      opacity["$extensions"] = { "com.refractkit.profile": { source: "effects.opacity", written: { default: opacity["$value"] } } };
      opacity["$value"] = 1.3;
      at(doc("base.tokens.json"), "colors.neutral.400")["$value"] = colour(GREY);
    });
    expect(r.pins?.map((p) => p.path)).toEqual(["colors.neutral.400"]);
    const w = level(r, "import.edited").filter((m) => m.level === "warning");
    expect(w).toHaveLength(1);
    expect(w[0]!.path).toContain("effects.opacity");
    expect(w[0]!.fix).toContain("outside 0–1");
    expect(w[0]!.fix).toContain("does not build");
    expect(r.edits?.find((e) => e.path === "effects.opacity")?.applied).toBe(false);
    expect((r.raw as R)["effects"]["opacity"]).toEqual(t["effects"]["opacity"]);
    expect(level(r, "import.edits")[0]!.problem).toMatch(/0 applied, 1 pinned, 1 not kept/);
  });
});
