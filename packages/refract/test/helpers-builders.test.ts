import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { add, adjust, alpha, and, aria, at, axis, contrast, env, has, mode, multiply, pow, ref, round, shift, state, tokens, within } from "../src/index";
import type { RawThemeInput } from "../src/index";
import { KEY_ORDER } from "../src/core/helpers/conditions";
import { CONDITION_KEYS } from "../src/core/grammar/conditions";
import { checkShape } from "../src/core/schema/index";
import { RawTheme } from "../src/subsystems/index";

const hover = state("hover");
const focus = state("focus");
const active = state("active");
const pressed = state("pressed");

describe("lists match the grammar", () => {
  it("key order is CONDITION_KEYS", () => expect([...KEY_ORDER]).toEqual([...CONDITION_KEYS]));
});

describe("data", () => {
  it("conditions", () => {
    expect(state("busy")).toEqual({ state: "busy" });
    expect(aria({ current: "page" })).toEqual({ aria: { current: "page" } });
    expect(axis({ kind: "solid" })).toEqual({ axis: { kind: "solid" } });
    expect(mode({ tone: "danger" })).toEqual({ mode: { tone: "danger" } });
    expect(at("md")).toEqual({ at: "md" });
    expect(at({ min: "sm", max: "lg" })).toEqual({ at: { min: "sm", max: "lg" } });
    expect(env("reduced-motion")).toEqual({ env: "reduced-motion" });
    expect(has(hover)).toEqual({ has: { state: "hover" } });
    expect(has("icon", { state: "hover" })).toEqual({ has: { part: "icon", state: "hover" } });
    expect(within("root", hover)).toEqual({ within: { part: "root", state: "hover" } });
    expect(within("root", hover, { depth: 2, disabled: true })).toEqual({ within: { part: "root", state: "hover", depth: 2, disabled: true } });
  });
  it("has with a part alone", () => expect(has("icon")).toEqual({ has: { part: "icon" } }));
  it("derivations", () => {
    expect(alpha(shift("colors.brand", -10), 0.5)).toEqual({ ref: "colors.brand", modifiers: [{ shift: -10 }, { alpha: 0.5 }] });
    expect(contrast("colors.surface", [ref("colors.white"), ref("colors.neutral.900")])).toEqual({
      ref: "colors.surface",
      modifiers: [{ contrast: [{ ref: "colors.white" }, { ref: "colors.neutral.900" }] }],
    });
    expect(adjust("colors.brand", { l: 40 })).toEqual({ ref: "colors.brand", modifiers: [{ adjust: { l: 40 } }] });
    expect(round(multiply("layout.spacing.md", 1.5), 1)).toEqual({ ref: "layout.spacing.md", modifiers: [{ multiply: 1.5 }, { round: 1 }] });
    expect(add("a.b", "2px").modifiers).toEqual([{ add: "2px" }]);
    expect(pow("a.b", 2).modifiers).toEqual([{ pow: 2 }]);
  });
  it("a derivation never mutates its source", () => {
    const src = alpha("a.b", 0.5);
    const copy = JSON.stringify(src);
    shift(src, 1);
    expect(JSON.stringify(src)).toBe(copy);
  });
});

describe("and()", () => {
  const hoverFocus = { state: ["hover", "focus"] };
  it("orders keys by the grammar and gives equal data in both orders", () => {
    const a = and(at("md"), hover, axis({ kind: "solid" }));
    const b = and(axis({ kind: "solid" }), hover, at("md"));
    expect(a).toEqual(b);
    expect(Object.keys(a)).toEqual(["state", "axis", "at"]);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  it("state: names and lists make one list, duplicates dropped", () => {
    expect(and(hover, focus)).toEqual(hoverFocus);
    expect(and(state(["hover", "focus"]), focus)).toEqual(hoverFocus);
    expect(and(hover, hover)).toEqual({ state: "hover" });
    expect(and(state("hover"), state("hover"))).toEqual({ state: "hover" });
    expect(() => and(state({ any: ["hover", "focus"] }), active)).toThrow(/and\(\): .*; /);
  });
  it("aria and data", () => {
    expect(and(aria("busy"), aria(["current"]))).toEqual({ aria: ["busy", "current"] });
    expect(and(aria({ current: "page" }), aria({ expanded: "true" }))).toEqual({ aria: { current: "page", expanded: "true" } });
    expect(() => and(aria("busy"), aria({ current: "page" }))).toThrow(/and\(\)/);
  });
  it("env", () => expect(and(env("print"), env({ dir: "rtl" }), env(["print"]))).toEqual({ env: ["print", { dir: "rtl" }] }));
  it("axis, mode: merge; a conflict throws", () => {
    expect(and(axis({ kind: "solid" }), axis({ size: "sm" }))).toEqual({ axis: { kind: "solid", size: "sm" } });
    expect(and(mode({ tone: "danger" }), mode({ tone: "danger" }))).toEqual({ mode: { tone: "danger" } });
    expect(() => and(axis({ kind: "solid" }), axis({ kind: "soft" }))).toThrow(/can never both hold/);
    expect(() => and(mode({ tone: "a" }), mode({ tone: "b" }))).toThrow(/and\(\)/);
  });
  it("at, has, within twice throw", () => {
    expect(() => and(at("md"), at("lg"))).toThrow("and(): two at conditions; write one range ({ min, max })");
    expect(() => and(has(hover), has(focus))).toThrow(/two has/);
    expect(() => and(within("root", hover), within("icon", hover))).toThrow(/two within/);
  });
});

// Loaded by path: the stand-in is the fixtures package's file, outside this package's tsconfig rootDir.
type Fn = (...a: never[]) => unknown;
let standIn: Record<string, Fn> & Record<"hover" | "active" | "focusVisible" | "pressed" | "disabled", unknown>;
beforeAll(async () => {
  standIn = (await import(/* @vite-ignore */ fileURLToPath(new URL("../../theme-fixtures/golden/types/builders.ts", import.meta.url)))) as typeof standIn;
});
const call = (name: string, ...args: unknown[]): unknown => (standIn[name] as unknown as (...a: unknown[]) => unknown)(...args);

describe("same as the golden stand-in", () => {
  it("builders", () => {
    expect({ if: hover, css: { a: 1 } }).toEqual(call("when", { state: "hover" }, { css: { a: 1 } }));
    for (const s of ["hover", "active", "focusVisible", "pressed", "disabled"] as const) expect(state(s)).toEqual(standIn[s]);
    expect(aria({ current: "page" })).toEqual(call("aria", { current: "page" }));
    expect(aria("busy")).toEqual(call("aria", "busy"));
    expect(axis({ kind: "solid" })).toEqual(call("axis", { kind: "solid" }));
    expect(mode({ tone: "danger" })).toEqual(call("mode", { tone: "danger" }));
    expect(at("md")).toEqual(call("at", "md"));
    expect(env("reduced-motion")).toEqual(call("env", "reduced-motion"));
    expect(within("root", hover)).toEqual(call("within", "root", standIn.hover));
    expect(alpha("colors.ink", 0.1)).toEqual(call("alpha", "colors.ink", 0.1));
    expect(alpha(shift("a.b", 1), 0.1)).toEqual(call("alpha", { ref: "a.b", modifiers: [{ shift: 1 }] }, 0.1));
    expect(contrast("colors.accent", [ref("colors.white")])).toEqual(call("contrast", "colors.accent", [{ ref: "colors.white" }]));
    expect(and(hover, at("md"))).toEqual(call("and", standIn.hover, call("at", "md")));
  });
});

describe("a theme written with the builders", () => {
  const built = ({
    format: 2,
    colors: { brand: "#06f", ink: "#111", white: "#fff", shade: { base: alpha("colors.ink", 0.1) }, on: { base: contrast("colors.brand", [ref("colors.white"), ref("colors.ink")]) } },
    layout: { spacing: { gutter: { base: 8, when: [{ if: at("md"), value: 12 }] } } },
    components: {
      button: {
        parts: {
          root: {
            css: { color: ref("colors.brand") },
            when: [
              { if: hover, css: { color: ref("colors.ink") } },
              { if: pressed, css: { color: ref("colors.ink") } },
              { if: axis({ kind: "solid" }), css: { color: ref("colors.white") } },
            ],
          },
          icon: { css: { opacity: 1 }, when: [{ if: within("root", hover), css: { opacity: 0.5 } }] },
        },
      },
    },
  } satisfies RawThemeInput);
  const byHand = {
    format: 2,
    colors: {
      brand: "#06f", ink: "#111", white: "#fff",
      shade: { base: { ref: "colors.ink", modifiers: [{ alpha: 0.1 }] } },
      on: { base: { ref: "colors.brand", modifiers: [{ contrast: [{ ref: "colors.white" }, { ref: "colors.ink" }] }] } },
    },
    layout: { spacing: { gutter: { base: 8, when: [{ if: { at: "md" }, value: 12 }] } } },
    components: {
      button: {
        parts: {
          root: {
            css: { color: { ref: "colors.brand" } },
            when: [
              { if: { state: "hover" }, css: { color: { ref: "colors.ink" } } },
              { if: { state: "pressed" }, css: { color: { ref: "colors.ink" } } },
              { if: { axis: { kind: "solid" } }, css: { color: { ref: "colors.white" } } },
            ],
          },
          icon: { css: { opacity: 1 }, when: [{ if: { within: { part: "root", state: "hover" } }, css: { opacity: 0.5 } }] },
        },
      },
    },
  };
  it("passes the shape check", () => expect(checkShape(RawTheme, built).map((m) => m.problem ?? m)).toEqual([]));
  it("equals the JSON form", () => expect(JSON.parse(JSON.stringify(built))).toEqual(byHand));
  it("tokens still builds a join", () => expect(tokens`a${ref("x.y")}`).toEqual({ join: ["a", { ref: "x.y" }] }));
});
