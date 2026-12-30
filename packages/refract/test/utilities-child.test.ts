// A child theme's `utilities` over its parent's, `true` included; and a component's or a part's class that is also a utility's.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import { STARTER_SET } from "../src/core/names/utility";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const red = { css: { color: "red" } };
const BASE: R = {
  format: 2,
  colors: { ink: "#0e1117", muted: "#666666", mixins: { control: red } },
  layout: { spacing: { md: 16, lg: 24 } },
  borders: { radius: { md: 6 } },
};
const run = async (theme: R) => {
  const r = await build(structuredClone(theme) as never, { adapters: [], prefix: "x" } as never);
  const names = new Set((r.model?.rules ?? []).flatMap((x) => (x.owner.kind === "utility" ? [x.owner.name!] : [])));
  return { r, names, said: r.messages.filter((m) => m.level !== "note").map((m) => [m.code, m.path]) };
};
/** The classes of `own` over a parent with `utilities`, `levels` themes up. */
const over = async (utilities: unknown, own: unknown, levels: number): Promise<Set<string>> => {
  let parent: R = { ...BASE, utilities };
  for (let i = 1; i < levels; i++) parent = { format: 2, extends: parent, colors: { ink: `#00000${i}` } };
  const { said, names } = await run({ format: 2, extends: parent, ...(own !== undefined && { utilities: own }) });
  expect(said).toEqual([]);
  return names;
};
const alone = async (utilities: unknown): Promise<Set<string>> => (await run({ ...BASE, ...(utilities !== undefined && { utilities }) })).names;
const colors = STARTER_SET["colors"] as R;

describe("a child's utilities", () => {
  it.each([1, 2])("an object merges over true as over the starter set written out, %i level(s) up", async (levels) => {
    for (const parent of [true, STARTER_SET]) {
      const say = (own: unknown) => over(parent, own, levels);
      expect(await say(undefined)).toEqual(await alone(true));
      expect(await say({ keep: ["p-lg"] })).toEqual(await alone(true));
      expect(await say({ mixins: ["colors.mixins.control"] })).toEqual(new Set([...(await alone(true)), "x-colors-control"]));
      expect(await say({ radii: true })).toEqual(await alone({ ...STARTER_SET, radii: true }));
      expect(await say({ spacing: null })).toEqual(await alone({ colors }));
      expect(await say({ spacing: null, colors: null })).toEqual(new Set());
      expect(await say({ colors: { exclude: ["muted"] } })).toEqual(await alone({ spacing: true, colors: { ...colors, exclude: ["muted"] } }));
      expect(await say({ colors: { states: ["active"] } })).toEqual(await alone({ spacing: true, colors: { ...colors, states: ["active"] } }));
      expect(await say(null)).toEqual(new Set());
    }
  });
  it("an include as a list is its tokens: over the parent's properties, those stay", async () => {
    const narrow = { spacing: true, colors: { ...colors, include: { ...colors["include"], tokens: ["ink"] } } };
    expect(await over(true, { colors: { include: ["ink"] } }, 1)).toEqual(await alone(narrow));
    expect(await over(true, { colors: { include: ["ink"] } }, 1)).toEqual(await over(true, { colors: { include: { tokens: ["ink"] } } }, 1));
    expect(await over({ colors: { include: ["ink"] } }, { colors: { include: { properties: ["bg"] } } }, 1)).toEqual(await alone({ colors: { include: { properties: ["bg"], tokens: ["ink"] } } }));
    expect(await over({ colors: { include: ["ink"] } }, { colors: { include: ["muted"] } }, 1)).toEqual(await alone({ colors: { include: ["muted"] } }));
    expect(await over(true, { colors: { include: null } }, 1)).toEqual(await alone({ spacing: true, colors: { states: ["hover", "focusVisible"] } }));
  });
  it("true starts over, as it does for a family", async () => {
    expect(await over({ spacing: { states: ["hover"] }, radii: true }, true, 1)).toEqual(await alone(true));
    expect(await over({ colors: { states: ["hover"] } }, { colors: true }, 1)).toEqual(await alone({ colors: true }));
  });
});

describe("a component's class that is a utility's", () => {
  const clashes = async (more: R): Promise<[string, string, string][]> => (await run({ ...BASE, ...more })).r.messages.filter((m) => m.code === "name.clash").map((m) => [m.path, m.problem, m.fix!]);
  it("a component and a part: the error names both and how to rename, over a parent too", async () => {
    const component = ["components.text-muted", 'the class "x-text-muted" would be printed for components.text-muted and for colors.muted (color), a class of utilities.colors', 'rename the component, or leave the token out of its classes: exclude: ["colors.muted"] in utilities.colors'];
    const own = { components: { "text-muted": red } };
    expect(await clashes({ utilities: true, ...own })).toEqual([component]);
    const child = await run({ format: 2, extends: { ...BASE, utilities: true }, ...own });
    expect(child.said).toEqual([["name.clash", "components.text-muted"]]);
    const part = await clashes({ utilities: true, components: { p: { parts: { root: red, md: red } } } });
    expect(part.map((m) => m[0])).toEqual(["components.p.parts.md"]);
    expect(part[0]![2]).toContain("rename the part");
    // a token with children takes them out too, so only a rename is said; a component named as a spacing property is no clash
    const rounded = await clashes({ borders: { radius: { base: 4, md: 6 } }, utilities: { radii: true }, components: { rounded: red } });
    expect(rounded.map((m) => m[2])).toEqual(["rename the component"]);
    expect(await clashes({ layout: { spacing: { base: 4, md: 16 } }, utilities: true, components: { p: red, gap: red, "gap-x": red, m: red } })).toEqual([]);
  });
  it("a keyword's class; none once the token is out, the family is not listed or the names differ", async () => {
    const [m] = await clashes({ utilities: { layout: true }, components: { grid: red } });
    expect([m![0], m![2]]).toEqual(["components.grid", "rename the component, or name the properties you want in utilities.layout.include.properties"]);
    expect(await clashes({ utilities: { colors: { exclude: ["muted"] } }, components: { "text-muted": red } })).toEqual([]);
    expect(await clashes({ utilities: { spacing: true }, components: { "text-muted": red, grid: red } })).toEqual([]);
    expect(await clashes({ components: { "text-muted": red } })).toEqual([]);
  });
});

describe("a part's class that another part, a component or a structure prints", () => {
  const twice = async (more: R): Promise<[string, string, string, string][]> => (await run({ ...BASE, ...more })).r.messages.filter((m) => m.code === "name.class-twice").map((m) => [m.level, m.path, m.problem, m.fix!]);
  const parts = (...names: string[]): R => ({ parts: Object.fromEntries(["root", ...names].map((n) => [n, red])) });
  it("warns, names both and what to rename", async () => {
    const both = "so an element with it takes both styles";
    expect(await twice({ components: { card: parts("title"), "card-title": red } })).toEqual([["warning", "components.card-title", `the class .<prefix>-card-title is printed for components.card.parts.title and for components.card-title, ${both}`, "rename one of the two"]]);
    expect(await twice({ components: { cardTitle: parts("x"), card: parts("title-x") } })).toEqual([["warning", "components.card.parts.title-x", `the class .<prefix>-card-title-x is printed for components.cardTitle.parts.x and for components.card.parts.title-x, ${both}`, "rename one of the two"]]);
    expect(await twice({ layout: { stacks: { sm: { gap: 8 } } }, components: { stack: parts("sm") } })).toEqual([["warning", "components.stack.parts.sm", "the part sm of stack prints the class of the structure layout.stacks.sm", "rename the part"]]);
  });
  it("nothing for names that differ, a root part, or two spellings of one name, which is an error of its own", async () => {
    expect(await twice({ components: { card: parts("title"), cards: parts("title"), title: red } })).toEqual([]);
    expect(await twice({ components: { card: parts("titleX", "title-x") } })).toEqual([]);
    expect(await twice({ components: { "nav-link": red, navLink: red } })).toEqual([]);
  });
});
