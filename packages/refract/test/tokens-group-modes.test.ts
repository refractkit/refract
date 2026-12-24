// Step 253a (Q1379, Q1381 items 4 and 6): a group of named steps (no `base`) takes a mode table naming its children; the model is the one each child's own `modes` table makes.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const run = (theme: R) => build({ format: 2, ...theme } as never, NONE);
const errors = async (theme: R) => (await run(theme)).messages.filter((m) => m.level === "error").map((m) => ({ code: m.code, path: m.path, problem: m.problem, fix: m.fix }));
/** The tokens of a build as data, with the places the cells were written (which differ by form) removed. */
const tokens = async (theme: R) => {
  const r = await run(theme);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return JSON.parse(JSON.stringify(r.model!.tokens, (k, v) => (k === "source" || k === "rawPath" ? undefined : v)));
};
const STEPS = { xs: 4, sm: 8, md: 16 };

describe("the group table and each child's own table make one model", () => {
  it("layout.spacing over named steps (the personas T7 form)", async () => {
    const group = { layout: { spacing: { ...STEPS, modes: { density: { compact: { xs: 2, sm: 4, md: 8 } } } } } };
    const each = { layout: { spacing: { xs: { base: 4, modes: { density: { compact: 2 } } }, sm: { base: 8, modes: { density: { compact: 4 } } }, md: { base: 16, modes: { density: { compact: 8 } } } } } };
    const a = await tokens(group);
    expect(a).toEqual(await tokens(each));
    expect(a.filter((t: R) => t.path.startsWith("layout.spacing.")).map((t: R) => [t.path, t.overrides.length])).toEqual([["layout.spacing.xs", 1], ["layout.spacing.sm", 1], ["layout.spacing.md", 1]]);
  });
  it("a table may name some of the children, in any order", async () => {
    const group = { layout: { spacing: { ...STEPS, modes: { density: { compact: { md: 8, xs: 2 } } } } } };
    const each = { layout: { spacing: { xs: { base: 4, modes: { density: { compact: 2 } } }, sm: 8, md: { base: 16, modes: { density: { compact: 8 } } } } } };
    expect(await tokens(group)).toEqual(await tokens(each));
  });
  it("every token group, not spacing alone: colours with the theme mode", async () => {
    const group = { colors: { surface: { page: "#ffffff", card: "#f4f4f4", modes: { theme: { dark: { page: "#000000", card: "#111111" } } } } } };
    const each = { colors: { surface: { page: { base: "#ffffff", modes: { theme: { dark: "#000000" } } }, card: { base: "#f4f4f4", modes: { theme: { dark: "#111111" } } } } } };
    expect(await tokens(group)).toEqual(await tokens(each));
  });
  it("a child's cell may be its own value form: a width, and a nested table of its own", async () => {
    const nested = { layout: { spacing: { xs: 4, sm: 8, modes: { density: { compact: { xs: { base: 2, modes: { theme: { dark: 3 } } } } } } } } };
    const own = { layout: { spacing: { xs: { base: 4, modes: { density: { compact: { base: 2, modes: { theme: { dark: 3 } } } } } }, sm: 8 } } };
    expect(await tokens(nested)).toEqual(await tokens(own));
    const group = { layout: { spacing: { xs: 4, sm: 8, modes: { density: { compact: { xs: { base: 2, at: { md: 3 } } } } } } }, breakpoints: { md: 768 } };
    const each = { layout: { spacing: { xs: { base: 4, modes: { density: { compact: { base: 2, at: { md: 3 } } } } }, sm: 8 } }, breakpoints: { md: 768 } };
    expect(await tokens(group)).toEqual(await tokens(each));
  });
  it("the modes it implies are the ones the children's tables imply (density: default, compact)", async () => {
    const r = await run({ layout: { spacing: { ...STEPS, modes: { density: { compact: { xs: 2 } } } } } });
    expect(r.model!.context.modes["density"]).toMatchObject({ values: ["default", "compact"] });
  });
});

describe("what stays an error", () => {
  it("a key that is not a child: build.token-mode-adds, and the fix writes the group form with the steps", async () => {
    expect(await errors({ layout: { spacing: { ...STEPS, modes: { density: { compact: { xs: 2, huge: 4 } } } } } })).toEqual([
      {
        code: "build.token-mode-adds",
        path: "layout.spacing.modes.density.compact.huge",
        problem: '"huge" is written under a mode, but layout.spacing has no child "huge": a mode never adds a token',
        fix: "write layout.spacing.huge first, then: modes: { density: { compact: { xs: …, sm: …, md: …, huge: … } } }",
      },
    ]);
  });
  it("the group fix builds as written", async () => {
    expect(await errors({ layout: { spacing: { ...STEPS, huge: 64, modes: { density: { compact: { xs: 2, sm: 4, md: 8, huge: 32 } } } } } })).toEqual([]);
  });
  it("a cell written in the group table and in the child's own table: build.token-cell-twice", async () => {
    expect(await errors({ layout: { spacing: { xs: { base: 4, modes: { density: { compact: 1 } } }, sm: 8, modes: { density: { compact: { xs: 2 } } } } } })).toEqual([
      {
        code: "build.token-cell-twice",
        path: "layout.spacing.modes.density.compact.xs",
        problem: "layout.spacing.xs has two values for density compact",
        fix: "keep one: layout.spacing.xs.modes.density.compact or layout.spacing.modes.density.compact.xs, and remove the other",
      },
    ]);
  });
  it("a value for the group itself under a mode, with no base: build.token-base-missing", async () => {
    expect(await errors({ layout: { spacing: { xs: 4, sm: 8, modes: { density: { compact: 3 } } } } })).toEqual([
      {
        code: "build.token-base-missing",
        path: "layout.spacing.modes.density.compact",
        problem: "layout.spacing has no base: density.compact holds children only",
        fix: "write it in a child's table",
      },
    ]);
  });
  it("a group with no children and no base is still refused by the grammar", async () => {
    const e = await errors({ layout: { spacing: { modes: { density: { compact: { xs: 2 } } } } } });
    expect(e.map((x) => x.code)).toEqual(["shape.wrong-form"]);
    expect(e[0]!.fix).toBe("give the token a base (the group's own value), or write xs's values in its own modes table");
  });
  it("an entry holds children only: at, when and a nested modes written for the group itself are errors, never dropped (B1)", async () => {
    const withBp = (entry: R) => ({ breakpoints: { md: 768 }, modes: { theme: ["light", "dark"] }, layout: { spacing: { ...STEPS, modes: { density: { compact: entry } } } } });
    for (const [key, value] of [["at", { md: 5 }], ["when", [{ if: { at: "md" }, value: 5 }]], ["modes", { theme: { dark: 1 } }], ["base", 3]] as const) {
      expect(await errors(withBp({ xs: 2, [key]: value }))).toEqual([
        {
          code: "build.token-base-missing",
          path: "layout.spacing.modes.density.compact",
          problem: "layout.spacing has no base: density.compact holds children only",
          fix: "write it in a child's table",
        },
      ]);
    }
  });
  it("the child forms they name build: at, when and a nested table in the child's own cell", async () => {
    expect(await errors({ breakpoints: { md: 768 }, modes: { theme: ["light", "dark"] }, layout: { spacing: { ...STEPS, modes: { density: { compact: { xs: { base: 2, at: { md: 5 }, when: [{ if: { at: { max: "md" } }, value: 6 }], modes: { theme: { dark: 1 } } } } } } } } })).toEqual([]);
  });
  it("a group with a base keeps working (the base is the group's own value)", async () => {
    expect(await errors({ layout: { spacing: { base: 4, md: 16, modes: { density: { compact: { base: 3, md: 8 } } } } } })).toEqual([]);
  });
});

describe("a parent with a scale: the steps follow the base (Q1381, 6)", () => {
  const scaled = (table: R) => ({ layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 }, modes: { density: { compact: table } } } } });
  it("steps written by name are told to write the base", async () => {
    const e = await errors(scaled({ xs: 2, sm: 4 }));
    expect(e.map((x) => [x.code, x.path])).toEqual([["build.token-mode-adds", "layout.spacing.modes.density.compact.xs"], ["build.token-mode-adds", "layout.spacing.modes.density.compact.sm"]]);
    expect(e[0]!.fix).toBe("the steps follow the base: write compact: { base: … }");
    expect(e[0]!.problem).toBe('"xs" is written under a mode, but layout.spacing has no child "xs" beside its base: a mode never adds a token');
  });
  it("the form it names builds", async () => {
    expect(await errors(scaled({ base: 2 }))).toEqual([]);
  });
});
