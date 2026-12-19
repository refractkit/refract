// M1.T5.S4 (step 143): `cascade.disabled-paint`, the warning for a disabled entry that sets paint beside a selected entry that sets other paint.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const BASE: R = { format: 2, breakpoints: { sm: 640, md: 768 } };
const warns = async (component: R, extra: R = {}) => {
  const r = await build({ ...BASE, ...extra, components: { b: component } } as never, NONE);
  return r.messages.filter((m) => m.code === "cascade.disabled-paint");
};

describe("cascade.disabled-paint", () => {
  it("P1's button: disabled sets background, pressed sets color", async () => {
    const m = await warns({ states: { disabled: { css: { background: "#eee" } }, pressed: { css: { color: "red" } } } });
    expect(m).toHaveLength(1);
    expect(m[0]!.level).toBe("warning");
    expect(m[0]!.path).toBe("components.b.states.pressed");
    expect(m[0]!.problem).toContain("background");
    expect(m[0]!.problem).toContain("pressed");
    expect(m[0]!.problem).toContain("color");
    expect(m[0]!.fix).toContain("add color to disabled");
    expect(m[0]!.fix).toBe("add color to disabled, or the entry pressed:disabled setting color");
  });
  it.each([
    ["only opacity and cursor", { states: { disabled: { css: { opacity: 0.5, cursor: "not-allowed" } }, pressed: { css: { color: "red" } } } }],
    ["no disabled entry", { states: { pressed: { css: { color: "red" } } } }],
    ["disabled also sets color", { states: { disabled: { css: { background: "#eee", color: "gray" } }, pressed: { css: { color: "red" } } } }],
    [
      "the combination is present",
      { states: { disabled: { css: { background: "#eee" } }, pressed: { css: { color: "red" } } }, when: [{ if: { state: ["pressed", "disabled"] }, css: { color: "gray" } }] },
    ],
    ["a selected entry setting only opacity", { states: { disabled: { css: { background: "#eee" } }, pressed: { css: { opacity: 0.8 } } } }],
  ])("no warning: %s", async (_n, c) => {
    expect(await warns(c as R)).toEqual([]);
  });
  it("a used mixin's disabled counts", async () => {
    const mixin = (css: R) => ({ colors: { mixins: { m: { states: { disabled: { css } } } } } });
    const b = { use: ["colors.mixins.m"], states: { pressed: { css: { color: "red" } } } };
    expect(await warns(b, mixin({ background: "#eee" }))).toHaveLength(1);
    expect(await warns(b, mixin({ background: "#eee", color: "gray" }))).toEqual([]);
  });
  it.each(["borderInlineStartColor", "borderBlockEndColor", "boxShadow", "fill", "accentColor", "outline", "textDecorationColor"])("catches %s", async (p) => {
    const m = await warns({ states: { disabled: { css: { background: "#eee" } }, pressed: { css: { [p]: "red" } } } });
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain(p);
  });
});

describe("review fixes (step 143, Q882)", () => {
  const D = { disabled: { css: { background: "#eee" } } };
  it("an entry the builder negates (hover with pressed: not disabled) never warns", async () => {
    expect(await warns({ states: { ...D, hover: { css: { color: "blue" } } }, when: [{ if: { state: ["hover", "pressed"] }, css: { color: "red" } }] })).toEqual([]);
  });
  it("an axis entry: the fix names the full combination, and following it clears the warning", async () => {
    const c = { axes: { kind: { soft: { states: { pressed: { css: { color: "red" } } } }, solid: {} } }, states: D };
    const [m] = await warns(c);
    expect(m!.fix).toBe("add color to disabled, or the entry kind=soft:pressed:disabled setting color");
    expect(await warns({ ...c, when: [{ if: { axis: { kind: "soft" }, state: ["pressed", "disabled"] }, css: { color: "gray" } }] })).toEqual([]);
  });
  it("a broader combination clears it (pressed:disabled for kind=soft:pressed)", async () => {
    expect(await warns({ axes: { kind: { soft: { states: { pressed: { css: { color: "red" } } } }, solid: {} } }, states: D, when: [{ if: { state: ["pressed", "disabled"] }, css: { color: "gray" } }] })).toEqual([]);
  });
  it("a disabled entry under an axis counts for that value only", async () => {
    const c = { axes: { kind: { soft: { states: { disabled: { css: { background: "#eee" } }, pressed: { css: { color: "red" } } } }, solid: { states: { pressed: { css: { color: "blue" } } } } } } };
    expect((await warns(c)).map((m) => m.path)).toEqual(["components.b.axes.kind.soft.states.pressed"]);
  });
  it("any and has entries: only 'add to disabled' (the combination would duplicate disabled or read another element)", async () => {
    const m = await warns({ parts: { root: { states: D, when: [{ if: { state: { any: ["pressed", "checked"] } }, css: { color: "red" } }, { if: { has: { part: "label", state: "checked" } }, css: { borderColor: "red" } }] }, label: {} } });
    expect(m.map((x) => x.fix)).toEqual(["add color to disabled", "add borderColor to disabled"]);
  });
  it("shorthands: a disabled shorthand covers its longhands; a selected shorthand warns", async () => {
    expect(await warns({ states: { ...D, pressed: { css: { backgroundColor: "red" } } } })).toEqual([]);
    expect(await warns({ states: { disabled: { css: { border: "1px solid #ccc" } }, pressed: { css: { borderTopColor: "red", outlineColor: "red" } } } }).then((m) => m.map((x) => x.problem.match(/sets (\w+), which/)![1]))).toEqual(["outlineColor"]);
    expect(await warns({ states: { ...D, pressed: { css: { border: "1px solid red" } } } })).toHaveLength(1);
    // border's only paint is its colour, which disabled's borderColor resets
    expect(await warns({ states: { disabled: { css: { borderColor: "#ccc" } }, pressed: { css: { border: "1px solid red" } } } })).toEqual([]);
    expect(await warns({ states: { disabled: { css: { outline: "none" } }, pressed: { css: { outlineColor: "red" } } } })).toEqual([]);
  });
  it("a longhand as the only disabled paint", async () => {
    expect(await warns({ states: { disabled: { css: { borderInlineStartColor: "#ccc" } }, pressed: { css: { color: "red" } } } })).toHaveLength(1);
  });
  it("per box: a root disabled doesn't reach ::before", async () => {
    expect(await warns({ states: D, pseudo: { before: { css: { content: '""' }, states: { pressed: { css: { color: "red" } } } } } })).toEqual([]);
  });
  it("another layer: an env entry is not compared with a plain disabled", async () => {
    expect(await warns({ states: D, when: [{ if: { state: "pressed", env: "forced-colors" }, css: { color: "red" } }] })).toEqual([]);
  });
});

describe("143: the examples build with no disabled-paint warning", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url))].find((c) => c !== undefined && existsSync(join(c, "components")));
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!dir && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const suite = dir ? describe : describe.skip;
  const files = dir ? ["components", "states"].flatMap((d) => readdirSync(join(dir, d)).filter((f) => /^\d\d-.*\.ts$/.test(f)).map((f) => `${d}/${f}`)) : [];
  suite("built for real", () => {
    it.each(files)("%s", async (rel) => {
      const theme = ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, rel)).href)) as R)["default"];
      const r = await build(structuredClone(theme), NONE);
      expect(r.messages.filter((m) => m.code === "cascade.disabled-paint")).toEqual([]);
    });
  });
});
