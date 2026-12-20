// M1.T5.S16 (step 158): the component warnings the examples recorded: a value that inherits a state's paint, a base-band entry hover overrides,
// the own-container read (exists since S14: `cascade.own-container`, covered in at-container.test.ts, one case here) and the state typo suggestion.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const BASE: R = { format: 2, breakpoints: { sm: 640, md: 768 } };
const run = async (component: R, extra: R = {}) => (await build({ ...BASE, ...extra, components: { b: component } } as never, NONE)).messages;
const only = async (code: string, component: R, extra: R = {}) => (await run(component, extra)).filter((m) => m.code === code);

describe("cascade.value-state-paint (Q287, F4)", () => {
  const C = (value: R, hover: R = { background: "fill-hover" }) => ({
    css: { background: "#fff" },
    states: { hover: { css: hover } },
    axes: { kind: { solid: {}, outline: value } },
  });
  it("outline sets background, base and hover set it, outline has no hover entry", async () => {
    const m = await only("cascade.value-state-paint", C({ css: { background: "transparent" } }));
    expect(m).toHaveLength(1);
    expect(m[0]!.level).toBe("warning");
    expect(m[0]!.path).toBe("components.b.axes.kind.outline");
    expect(m[0]!.problem).toContain("kind=outline");
    expect(m[0]!.problem).toContain("hover");
    expect(m[0]!.problem).toContain("background");
    expect(m[0]!.fix).toBe("give kind=outline its own hover entry for background, or accept the part's hover paint");
  });
  it.each([
    ["the value has its own hover entry", C({ css: { background: "transparent" }, states: { hover: { css: { background: "#eee" } } } })],
    ["the value sets nothing for the property", C({ css: { color: "red" } })],
    ["a shorthand under hover covers it", C({ css: { background: "transparent" }, states: { hover: { css: { backgroundColor: "#eee" } } } })],
  ])("no warning: %s", async (_n, c) => {
    expect(await only("cascade.value-state-paint", c)).toEqual([]);
  });
  it("a hover entry written with any counts as the value's own (M2); an unrelated one does not", async () => {
    const own = { when: [{ if: { axis: { kind: "outline" }, state: { any: ["hover", "focusVisible"] } }, css: { background: "#eee" } }] };
    expect(await only("cascade.value-state-paint", { ...C({ css: { background: "transparent" } }), ...own })).toEqual([]);
  });
  it("a selected-band state counts (Q930); disabled does not", async () => {
    const c = (state: string) => ({ css: { background: "#fff" }, states: { [state]: { css: { background: "#eee" } } }, axes: { kind: { solid: {}, outline: { css: { background: "transparent" } } } } });
    expect(await only("cascade.value-state-paint", c("pressed"))).toHaveLength(1);
    expect(await only("cascade.value-state-paint", c("disabled"))).toEqual([]);
  });
  it("one warning per (value, state), listing the properties (Q929)", async () => {
    const c = { css: { background: "#fff", color: "#000" }, states: { hover: { css: { background: "#eee", color: "#111" } }, active: { css: { background: "#ddd" } } }, axes: { kind: { solid: {}, outline: { css: { background: "transparent", color: "red" } } } } };
    const m = await only("cascade.value-state-paint", c);
    expect(m.map((x) => x.fix).sort()).toEqual([
      "give kind=outline its own active entry for background, or accept the part's active paint",
      "give kind=outline its own hover entry for background, color, or accept the part's hover paint",
    ]);
    expect(m).toHaveLength(2);
  });
  it("the value's declaration equal to the base's is the base's look (L1)", async () => {
    expect(await only("cascade.value-state-paint", C({ css: { background: "#fff" } }))).toEqual([]);
  });
  it("a global element: the same check (Q931)", async () => {
    const r = await build({ ...BASE, globals: { elements: { section: { name: "sect", css: { background: "#fff" }, states: { hover: { css: { background: "#eee" } } }, axes: { kind: { solid: {}, outline: { css: { background: "transparent" } } } } } } } } as never, NONE);
    expect(r.messages.filter((x) => x.code === "cascade.value-state-paint")).toHaveLength(1);
  });
  it("no warning when the base does not set the property (the value's look is the base's)", async () => {
    const c = { states: { hover: { css: { background: "x" } } }, axes: { kind: { solid: {}, outline: { css: { background: "transparent" } } } } };
    expect(await only("cascade.value-state-paint", c)).toEqual([]);
  });
});

describe("cascade.hover-loses (Q445, Q447)", () => {
  const C = (extra: R) => ({ css: { background: "#fff" }, states: { hover: { css: { background: "#eee" } } }, ...extra });
  const AS = 'declare it as a state alias with `as` (`states: { loading: { members: [{ data: "loading" }], as: "active" } }`) and read it with `state`';
  it("a data condition setting a property hover sets", async () => {
    const m = await only("cascade.hover-loses", C({ when: [{ if: { data: "loading" }, css: { background: "#ccc" } }] }));
    expect(m).toHaveLength(1);
    expect(m[0]!.level).toBe("warning");
    expect(m[0]!.path).toBe("components.b.when[0]");
    expect(m[0]!.problem).toContain("background");
    expect(m[0]!.fix).toBe(AS);
  });
  it("an aria condition, and a base-band alias", async () => {
    const a = await only("cascade.hover-loses", C({ when: [{ if: { aria: "busy" }, css: { background: "#ccc" } }] }));
    expect(a).toHaveLength(1);
    expect(a[0]!.fix).toContain('members: [{ aria: "busy" }]');
    const m = await only("cascade.hover-loses", C({ states: { hover: { css: { background: "#eee" } }, busy: { css: { background: "#ccc" } } } }), { states: { busy: [{ data: "busy" }] } });
    expect(m).toHaveLength(1);
    expect(m[0]!.fix).toContain('give the state busy `as: "active"`');
    expect(m[0]!.fix).not.toContain('"hover"');
  });
  it("one warning per entry, listing the properties; the hover's own property is named (L3)", async () => {
    const c = { css: { background: "#fff", color: "#000" }, states: { hover: { css: { backgroundColor: "#eee", color: "#111" } } }, when: [{ if: { data: "loading" }, css: { background: "#ccc", color: "#222" } }] };
    const m = await only("cascade.hover-loses", c);
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("background (hover sets backgroundColor), color");
  });
  it("hover written as an any-list, hover inside an axis value, hover under at: all count (M2, M5)", async () => {
    const d = { if: { data: "loading" }, css: { background: "#ccc" } };
    expect(await only("cascade.hover-loses", { css: { background: "#fff" }, when: [{ if: { state: { any: ["hover", "focusVisible"] } }, css: { background: "#eee" } }, d] })).toHaveLength(1);
    expect(await only("cascade.hover-loses", { css: { background: "#fff" }, axes: { kind: { a: { states: { hover: { css: { background: "#eee" } } } }, b: {} } }, when: [d] })).toHaveLength(1);
    expect(await only("cascade.hover-loses", { css: { background: "#fff" }, states: { hover: { at: { md: { css: { background: "#eee" } } } } }, when: [d] })).toHaveLength(1);
  });
  it.each([
    ["a different property", { when: [{ if: { data: "loading" }, css: { color: "red" } }] }],
    ["the same value as hover (L6)", { when: [{ if: { data: "loading" }, css: { background: "#eee" } }] }],
    ["the combination with hover is written", { when: [{ if: { data: "loading" }, css: { background: "#ccc" } }, { if: { data: "loading", state: "hover" }, css: { background: "#ccc" } }] }],
    ["only a hover+focusVisible combination is written (L2)", { when: [{ if: { data: "loading" }, css: { background: "#ccc" } }, { if: { data: "loading", state: ["hover", "focusVisible"] }, css: { background: "#bbb" } }] }],
    ["a core base-band state", { states: { hover: { css: { background: "#eee" } }, first: { css: { background: "#ccc" } } } }],
  ])("%s", async (n, extra) => {
    const m = await only("cascade.hover-loses", C(extra as R));
    // the hover+focusVisible combination is not the one that silences (L2)
    expect(m).toHaveLength(String(n).startsWith("only a hover+focus") ? 1 : 0);
  });
  it("a hover that cannot hold with the entry (another data value) does not count", async () => {
    const c = { css: { background: "#fff" }, when: [{ if: { data: { k: "a" } }, css: { background: "#ccc" } }, { if: { data: { k: "b" }, state: "hover" }, css: { background: "#bbb" } }] };
    expect(await only("cascade.hover-loses", c)).toEqual([]);
  });
  it("an alias given `as` after hover does not warn", async () => {
    expect(await only("cascade.hover-loses", { states: { hover: { css: { background: "#eee" } }, busy: { css: { background: "#ccc" } } } }, { states: { busy: { members: [{ data: "busy" }], as: "active" } } })).toEqual([]);
  });
  it("a state name the theme does not declare (a skipped preset's) is not read (M1)", async () => {
    expect(await only("cascade.hover-loses", { css: { background: "#fff" }, states: { hover: { css: { background: "#eee" } }, highlighted: { css: { background: "#ccc" } } } })).toEqual([]);
  });
  it("a global element: the same check, the element's wording (Q931)", async () => {
    const r = await build({ ...BASE, globals: { elements: { section: { css: { background: "#fff" }, states: { hover: { css: { background: "#eee" } } }, when: [{ if: { data: "x" }, css: { background: "#ccc" } }] } } } } as never, NONE);
    const m = r.messages.filter((x) => x.code === "cascade.hover-loses");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("element section");
  });
});

describe("cascade.own-container (exists since S14; Q432)", () => {
  it("a part querying the container it establishes warns", async () => {
    const m = await only("cascade.own-container", { container: "card", css: { color: "red" }, at: { "@card/md": { css: { color: "blue" } } } }, { containers: { $sizes: { sm: 320, md: 480 }, card: {} } });
    expect(m).toHaveLength(1);
    expect(m[0]!.level).toBe("warning");
  });
});

describe("a state typo near a core name (Q447)", () => {
  const typo = (name: string) => run({ css: { color: "red" }, when: [{ if: { state: name }, css: { color: "blue" } }] });
  it.each([
    ["hovr", "hover"],
    ["Hover", "hover"],
    ["focusvisible", "focusVisible"],
    ["focus-visible", "focusVisible"],
    ["focuVisible", "focusVisible"],
    ["readonly", "readOnly"],
  ])("%s suggests %s", async (name, want) => {
    const m = await typo(name);
    const e = m.filter((x) => x.level === "error");
    expect(e.length).toBeGreaterThan(0);
    expect(e.map((x) => `${x.problem} ${x.fix}`).join(" ")).toContain(want);
  });
  it("a part's states key", async () => {
    const m = await run({ css: { color: "red" }, states: { focusvisible: { css: { color: "blue" } } } });
    expect(m.filter((x) => x.level === "error").map((x) => `${x.code} ${x.problem} ${x.fix}`).join(" ")).toContain("focusVisible");
  });
});

describe("the examples: the S16 warnings over every example folder", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url))].find((c) => c !== undefined && existsSync(join(c, "components")));
  const suite = dir ? describe : describe.skip;
  const files = dir ? readdirSync(dir).filter((d) => statSync(join(dir, d)).isDirectory() && d !== "node_modules").flatMap((d) => readdirSync(join(dir, d)).filter((f) => /^\d\d-.*\.ts$/.test(f)).map((f) => `${d}/${f}`)) : [];
  // true F4 cases, to be fixed in the examples after S16 merges: child-themes/07's card `tone=brand` sets background beside the root's base and hover background;
  // globals/08 and 16's link element `kind=subtle` sets color, the element's hover sets it too (Q931 made elements part of the check)
  const expected: Record<string, number> = {};
  suite("built for real", () => {
    it.each(files)("%s", async (rel) => {
      const mod = (await import(/* @vite-ignore */ pathToFileURL(join(dir!, rel)).href)) as R;
      const theme = mod["default"];
      if (theme === undefined || typeof theme !== "object") return;
      const names = rel.startsWith("child-themes/07") ? ["default", "rebuilt"] : ["default"];
      let count = 0;
      for (const n of names) {
        const r = await build(structuredClone(n === "default" ? theme : mod[n]), NONE);
        count += r.messages.filter((m) => ["cascade.value-state-paint", "cascade.hover-loses"].includes(m.code)).length;
      }
      expect(count).toBe(rel in expected ? expected[rel]! * names.length : 0);
    });
  });
});
