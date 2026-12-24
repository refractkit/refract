// Step 238a (Q1345): `shape.mode-pair`, a colour group whose only children are one mode's values builds as two tokens, not one token with a mode value.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R) => {
  const adapter = defineAdapter({ name: "probe", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: () => [] });
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: adapter }] } as never);
  return r.messages.filter((m) => m.code === "shape.mode-pair");
};

describe("shape.mode-pair (Q1345)", () => {
  it("warns on { light, dark } with no theme mode declared, naming the pair form", async () => {
    const m = await run({ colors: { text: { light: "#111111", dark: "#eeeeee" } } });
    expect(m).toHaveLength(1);
    expect(m[0]!.level).toBe("warning");
    expect(m[0]!.path).toBe("colors.text");
    expect(m[0]!.problem).toContain("colors.text: its children light, dark are the theme mode's values");
    expect(m[0]!.fix).toContain("text: [<light>, <dark>]");
  });
  it("warns on a declared mode's values, with the modes form", async () => {
    const m = await run({ modes: { tone: { values: ["calm", "loud"], default: "calm" } }, colors: { accent: { calm: "#336699", loud: "#ff3300" } } });
    expect(m).toHaveLength(1);
    expect(m[0]!.fix).toContain("accent: { base: <calm>, modes: { tone: { loud: <loud> } } }");
  });
  it("targets the scheme mode when it has another name", async () => {
    const m = await run({ modes: { appearance: { values: ["day", "night"], default: "day", scheme: { day: "light", night: "dark" } } }, colors: { text: { day: "#111111", night: "#eeeeee" }, ink: { light: "#000000", dark: "#ffffff" } } });
    expect(m.map((x) => x.path)).toEqual(["colors.text"]);
    expect(m[0]!.fix).toContain("text: [<day>, <night>]");
  });
  it("does not warn on a pair, three children, a group read by path in any spelling, or numbered shades", async () => {
    expect(await run({ colors: { text: ["#111111", "#eeeeee"] } })).toHaveLength(0);
    expect(await run({ colors: { text: { light: "#111111", dark: "#eeeeee", muted: "#777777" } } })).toHaveLength(0);
    expect(await run({ colors: { text: { light: "#111111", dark: "#eeeeee" }, ink: { ref: "colors.text.dark" } } })).toHaveLength(0);
    expect(await run({ colors: { text: { light: "#111111", dark: "#eeeeee" }, ink: "ref(colors.text.light)" } })).toHaveLength(0);
    expect(await run({ colors: { text: { light: "#111111", dark: "#eeeeee" } }, components: { card: { parts: { root: { css: { color: 'ref("colors.text.dark")' } } } } } })).toHaveLength(0);
    const shades = Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n, i) => [String(n), `#${(0x111111 * ((i % 14) + 1)).toString(16).padStart(6, "0").slice(0, 6)}`]));
    expect(await run({ colors: { gray: shades } })).toHaveLength(0);
  });
});

const clashes = async (theme: R) => {
  const adapter = defineAdapter({ name: "probe", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: () => [] });
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: adapter }] } as never);
  return r.messages.filter((m) => m.code === "name.clash");
};
const LAYOUT = { columns: 12, stacks: { a: { direction: "row" } }, grids: { a: { templateColumns: "1fr 1fr" } }, container: { base: "fixed", maxWidth: "60rem" } };
const comp = { parts: { root: { css: { color: "red" } } } };

describe("a component named as a structure anchor (238a, ADR 0005 decision 8)", () => {
  it.each(["row", "col", "container", "stack-a", "grid-a", "stackA"])("%s clashes", async (name) => {
    const m = await clashes({ layout: LAYOUT, components: { [name]: comp } });
    expect(m).toHaveLength(1);
    expect(m[0]!.level).toBe("error");
    expect(m[0]!.path).toBe(`components.${name}`);
  });
  it.each(["stackBarX", "stack-bar-x", "gridMyGrid"])("a camelCase structure name clashes as printed: %s", async (name) => {
    const m = await clashes({ layout: { stacks: { barX: { direction: "row" } }, grids: { myGrid: { templateColumns: "1fr" } } }, components: { [name]: comp } });
    expect(m).toHaveLength(1);
  });
  it("names the structure as written", async () => {
    expect((await clashes({ layout: LAYOUT, components: { row: comp } }))[0]!.problem).toContain("layout.columns");
    expect((await clashes({ layout: LAYOUT, components: { "stack-a": comp } }))[0]!.problem).toContain("layout.stacks.a");
  });
  it("stack-a clashes only when stacks.a exists", async () => {
    expect(await clashes({ layout: { stacks: { b: { direction: "row" } } }, components: { "stack-a": comp } })).toHaveLength(0);
    expect(await clashes({ layout: LAYOUT, components: { button: comp } })).toHaveLength(0);
  });
});
