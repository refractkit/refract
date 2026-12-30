// M1.T3.S16 (step 108): the time, easing, gradient, transition, animation and shadow kinds get their model behaviour through the kind hooks (ADR 0008 decision 3, hook 2;
// ADR 0002 decision 9): a `check` the grammar cannot do, values brought into one form (`normalize`: a time in ms, a gradient's type), and a print as a `join` (Q559).
// The examples that state a value are read in place (`notes/scratch/subsystem-examples`, read-only) and run through the build.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { printSettingsOf, unitDefaults } from "../src/core/index";
import type { Expr, KindSpec, Subsystem } from "../src/core/index";
import { buildContext } from "../src/core/model/context";
import { impliedRegistry } from "../src/core/model/registry";
import { buildTokens } from "../src/core/model/tokens";
import type { Token } from "../src/core/model/types";
import { runTokens } from "../src/core/build/hooks";
import { RawTheme, SUBSYSTEMS } from "../src/subsystems/index";
import { animationProblem, normalizeAnimation, normalizeTransition, printAnimation, printTransition, transitionProblem } from "../src/subsystems/animation/shapes";
import { normalizeTime, printTime, readTime, timeProblem } from "../src/subsystems/animation/values";
import { normalizeGradient, printGradient, printShadow, shadowProblem } from "../src/subsystems/effects/shapes";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
const kindsOf = (key: string): Record<string, KindSpec> => SUBSYSTEMS.find((s) => s.key === key)!.kinds as Record<string, KindSpec>;
const time = kindsOf("animation")["time"]!;
const easing = kindsOf("animation")["easing"]!;

function show(e: unknown): string {
  if (typeof e === "string") return e;
  const x = e as Expr;
  switch (x.kind) {
    case "literal": {
      const v = x.value as { text?: string; value?: unknown };
      return v.text ?? String(v.value);
    }
    case "ref": return `{${x.path}}`;
    case "derive": return x.fn === "join" ? x.args.map(show).join("") : `${x.fn}(${x.args.map(show).join(", ")}${x.params ? ` ${JSON.stringify(x.params)}` : ""})`;
    default: return `<${x.kind}>`;
  }
}

/** The tokens of a raw theme through the default walk, the kinds' hooks and the generators, as the build makes them. */
function tokensOf(raw: R): { tokens: Token[]; messages: { code: string; path: string; problem: string }[] } {
  const merged = { format: 2, ...raw } as never;
  const { context, messages } = buildContext(merged, impliedRegistry(merged, { grammar: RawTheme }).implied);
  expect(messages).toEqual([]);
  const units = unitDefaults(SUBSYSTEMS);
  const walked = buildTokens(merged, context, { grammar: RawTheme, units });
  expect(walked.messages, JSON.stringify(walked.messages)).toEqual([]);
  const ran = runTokens(SUBSYSTEMS, merged, { grammar: RawTheme, context, units }, walked.tokens, walked.messages);
  return { tokens: ran.value, messages: ran.messages as never };
}
const tokenOf = (raw: R, p: string): Token => {
  const t = tokensOf(raw).tokens.find((x) => x.path === p);
  expect(t, `${p} is a token`).toBeDefined();
  return t!;
};
const valueOf = (t: Token): unknown => (t.value.kind === "literal" ? t.value.value : t.value);
/** The value of a token printed by its kind, as text. */
function printed(raw: R, tokenPath: string): string {
  const t = tokenOf(raw, tokenPath);
  const [domain, slot] = tokenPath.split(".") as [string, string];
  const sub = SUBSYSTEMS.find((s) => s.key === domain)!;
  const spec = (sub.schema as Record<string, Subsystem["schema"][string]>)[slot]!;
  if (spec.tag !== "token") throw new Error("not a token slot");
  const entry = sub.kinds![spec.kind]!;
  const settings = printSettingsOf(spec, (raw[domain] as R | undefined)?.[slot], { rootSize: 16 });
  expect(entry.check?.(valueOf(t), { ...(spec.min !== undefined && { min: spec.min }) }), `${tokenPath} passes its kind's check`).toBeUndefined();
  return show(entry.print!(valueOf(t), settings));
}
const full = async (theme: R): Promise<{ level: string; code: string; path: string; problem: string; fix?: string }[]> =>
  (await build({ format: 2, ...theme } as never, NONE)).messages.filter((m) => m.level !== "note") as never;
const lit = (value: unknown): Expr => ({ kind: "literal", value } as Expr);
const INK = { ink: "#0e1117", paper: "#ffffff" };

describe("108a-1. time: held in ms (Q677), a duration is never negative, a delay may be", () => {
  it("a number is ms, a string with ms or s is brought to ms", () => {
    expect(normalizeTime(200)).toBe(200);
    expect(normalizeTime("0.2s")).toEqual({ kind: "number", value: 200 });
    expect(normalizeTime({ kind: "string", value: "0.2s" })).toEqual({ kind: "number", value: 200 });
    expect(normalizeTime({ kind: "string", value: "120ms" })).toEqual({ kind: "number", value: 120 });
    expect(normalizeTime({ kind: "string", value: "0.07s" })).toEqual({ kind: "number", value: 70 });
    const n = { kind: "number", value: 300 };
    expect(normalizeTime(n)).toBe(n);
    expect(normalizeTime({ kind: "css", text: "calc(1s * 2)" })).toEqual({ kind: "css", text: "calc(1s * 2)" });
    expect(normalizeTime("bogus")).toBe("bogus");
  });
  it("the token keeps what the theme wrote (Q685); a print converts the literal it reads", () => {
    const raw = {
      animation: {
        duration: { base: "0.2s", slow: { base: "0.5s", modes: { theme: { dark: "0.6s" } } } },
        delay: { late: "1s", early: -50 },
        easing: { base: "ease-out" },
        keyframes: { fade: { from: { opacity: 0 }, to: { opacity: 1 } } },
        transitions: { a: { property: "opacity", duration: "0.3s", delay: "0.1s" } },
        animations: { x: { keyframes: "fade", duration: "0.4s", delay: "0.1s" } },
      },
    };
    const { tokens } = tokensOf(raw);
    const at = (p: string): Token => tokens.find((t) => t.path === p)!;
    expect(valueOf(at("animation.duration"))).toEqual({ kind: "string", value: "0.2s" });
    expect(at("animation.duration.slow").overrides.map((o) => o.value)).toEqual([lit({ kind: "string", value: "0.6s" })]);
    expect(valueOf(at("animation.delay.late"))).toEqual({ kind: "string", value: "1s" });
    expect(printed(raw, "animation.transitions.a")).toBe("opacity 300ms 100ms");
    expect(printed(raw, "animation.animations.x")).toBe("{animation.keyframes.fade} 400ms {animation.easing} 100ms");
  });
  it("the step-7 seam: the kinds' normalize brings a token's times to ms, and the transition's and animation's fields", () => {
    const raw = { animation: { keyframes: { f: { from: { opacity: 0 }, to: { opacity: 1 } } }, duration: 200, transitions: { a: { duration: "0.3s", delay: "0.1s" } }, animations: { x: { keyframes: "f", duration: "0.4s" } } } };
    const t = valueOf(tokenOf(raw, "animation.transitions.a"));
    expect(JSON.stringify(normalizeTransition(t).value)).toContain('"duration":{"kind":"literal","value":{"kind":"number","value":300}}');
    expect(JSON.stringify(normalizeTransition(t).value)).toContain('"delay":{"kind":"literal","value":{"kind":"number","value":100}}');
    expect(JSON.stringify(normalizeAnimation(valueOf(tokenOf(raw, "animation.animations.x"))).value)).toContain('"duration":{"kind":"literal","value":{"kind":"number","value":400}}');
    const n = valueOf(tokenOf(raw, "animation.transitions.a"));
    expect(normalizeTransition("none").value).toBe("none");
    expect(n).toBeDefined();
  });
  it.todo("step 7 (M1.T3.S8) runs the time kind's normalize on seeds, literals and results (a scale of a seed written in seconds, a mode cell in seconds) and reports messages in what was written");
  it("check: a duration below 0 is refused (the slot's floor), a delay may be negative; a time that is no time is refused", () => {
    expect(time.check!(-50, { min: 0 })).toEqual({ problem: "-50 is below 0: a duration cannot be negative", fix: "write 0 or more (a delay may be negative)" });
    expect(time.check!("-0.1s", { min: 0 })!.problem).toBe('"-0.1s" is below 0: a duration cannot be negative');
    expect(time.check!(-50, {})).toBeUndefined();
    expect(time.check!("-0.1s", {})).toBeUndefined();
    expect(time.check!(0, { min: 0 })).toBeUndefined();
    // what is no time is the grammar's to refuse (through the build below)
    expect(time.check!("2fast", { min: 0 })).toBeUndefined();
    expect(time.check!({ kind: "css", text: "calc(1s * 2)" }, { min: 0 })).toBeUndefined();
    expect(time.check!({ literal: "calc(-1s)" }, { min: 0 })).toBeUndefined();
    expect("ms" in readTime("1.5s") && readTime("1.5s")).toEqual({ ms: 1500 });
    expect(timeProblem("1s")).toBeUndefined();
  });
  it("print: ms with the unit, whatever way it was written", () => {
    expect(time.print!(200, {})).toBe("200ms");
    expect(printTime("0.2s")).toBe("200ms");
    expect(printTime({ kind: "number", value: -100 })).toBe("-100ms");
    expect(printTime({ kind: "css", text: "calc(1s * 2)" })).toBe("calc(1s * 2)");
    expect(() => printTime("bogus")).toThrow(/not a time/);
  });
  it("the build: a negative duration is an error at its path, a negative delay is fine", async () => {
    const bad = (await full({ animation: { duration: { fast: -120 } } })).filter((m) => m.level === "error");
    expect(bad).toHaveLength(1);
    expect(bad[0]).toMatchObject({ code: "shape.out-of-range", path: "animation.duration.fast", fix: "write 0 or more (a delay may be negative)" });
    expect((await full({ animation: { delay: { stagger: -100 } } })).filter((m) => m.level === "error")).toEqual([]);
    expect((await full({ animation: { duration: { fast: "0.12s" } } })).filter((m) => m.level === "error")).toEqual([]);
    const written = (await full({ animation: { duration: { fast: "-1s" } } })).filter((m) => m.level === "error");
    expect(written[0]!.problem).toBe('"-1s" is below 0: a duration cannot be negative');
    expect((await full({ animation: { duration: { fast: "2fast" } } })).filter((m) => m.level === "error")[0]!.problem).toContain("is not a time");
  });
});

describe("108a-2. easing: the grammar checks the forms, the kind prints as written", () => {
  const errors = async (value: unknown): Promise<string[]> => (await full({ animation: { easing: { e: value } } })).filter((m) => m.level === "error").map((m) => m.problem);
  it("accepts the four forms, and an escaped text of any form (the escape passes unchecked)", async () => {
    for (const ok of ["ease", "ease-in-out", "step-end", "cubic-bezier(0.2, 0, 0, 1)", "cubic-bezier(0.34,1.56,0.64,1)", "cubic-bezier(0, -1, 1, 2)", "cubic-bezier(1, 0, .5, 1)", "steps(4)", "steps(4, jump-end)", "steps(2, jump-none)", "linear(0, 0.4 8%, 0.95 18%, 1.06 30%, 1 45%, 1)", "linear(0, 1)", "linear(0 0% 10%, 1)", "linear(0, 20% 0.5, 1)", "linear(0, 10% 20% 0.5, 1)"])
      expect(await errors(ok), ok).toEqual([]);
    for (const escaped of ["linear(0, 20% 0.5, 1)", "cubic-bezier(5, 0, 0, 1)", "bounce(3)"]) expect(await errors({ literal: escaped }), escaped).toEqual([]);
  });
  it("the x of a cubic-bezier is from 0 to 1, the y may overshoot", async () => {
    expect(await errors("cubic-bezier(1.2, 0, 0, 1)")).toEqual(['"cubic-bezier(1.2, 0, 0, 1)" has an x outside 0–1: the x of a cubic-bezier is from 0 to 1']);
    expect(await errors("cubic-bezier(0.2, 0, -0.1, 1)")).toHaveLength(1);
    expect(await errors("cubic-bezier(0.2, 3, 0.5, -2)")).toEqual([]);
    expect(await errors("cubic-bezier(0.2, 0, 1)")).toEqual(['"cubic-bezier(0.2, 0, 1)" is not a cubic-bezier']);
  });
  it("steps need a whole number from 1 and 2 for jump-none; linear() needs two stops", async () => {
    expect(await errors("steps(0)")).toHaveLength(1);
    expect(await errors("steps(2.5)")).toHaveLength(1);
    expect(await errors("steps(1, jump-none)")).toEqual(['"steps(1, jump-none)" has one step with jump-none']);
    expect(await errors("linear(0)")).toHaveLength(1);
    expect(await errors("linear(0, fast)")).toHaveLength(1);
    expect(await errors("ease-fast")).toHaveLength(1);
  });
  it("prints as written", () => {
    expect(easing.print!("ease-out", {})).toBe("ease-out");
    expect(easing.print!({ kind: "css", text: "cubic-bezier(0.2, 0, 0, 1)" }, {})).toBe("cubic-bezier(0.2, 0, 0, 1)");
    expect(printed({ animation: { easing: { standard: "cubic-bezier(0.2, 0, 0, 1)", tick: "steps(4, jump-end)" } } }, "animation.easing.tick")).toBe("steps(4, jump-end)");
  });
  it("in a transition and an animation the same pattern reads timingFunction, once (one mistake, one message)", async () => {
    const b = (await full({ animation: { transitions: { t: { duration: 200, timingFunction: "cubic-bezier(2, 0, 0, 1)" } } } })).filter((m) => m.level === "error");
    expect(b).toHaveLength(1);
    expect(b[0]!.path).toBe("animation.transitions.t.timingFunction");
  });
});

describe("108a-3. gradient: fields, defaults, stops, layers, none, printed as a join", () => {
  const brand = { type: "linear", angle: 135, stops: [{ color: { ref: "colors.ink" }, position: 0 }, { color: { ref: "colors.paper" }, position: 1 }] };
  const gradients = {
    colors: INK,
    effects: {
      gradient: {
        brand: { angle: 135, stops: [{ color: { ref: "colors.ink" }, position: 0 }, { color: { ref: "colors.paper" }, position: 1 }] },
        glow: { type: "radial", shape: "circle", position: [50, 40], stops: [{ color: { ref: "colors.ink", modifiers: [{ alpha: 0.4 }] } }, { color: "transparent" }] },
        spin: { type: "conic", angle: 90, position: [50, 50], stops: [{ color: { ref: "colors.ink" }, position: 0.35 }, { color: { ref: "colors.paper" } }] },
        sheen: [
          { type: "radial", shape: "ellipse", stops: [{ color: { ref: "colors.paper" } }, { color: "transparent" }] },
          { angle: 180, stops: [{ color: { ref: "colors.ink" } }, { color: { ref: "colors.paper" } }] },
        ],
        none: "none",
        plain: { stops: [{ color: { ref: "colors.ink" } }, { color: { ref: "colors.paper" } }] },
      },
    },
  };
  it("the token keeps what was written; the kind's normalize writes the linear type (step 7)", () => {
    const v = valueOf(tokenOf(gradients, "effects.gradient.brand"));
    expect(JSON.stringify(v)).not.toContain('"type"');
    expect(JSON.stringify(normalizeGradient(v).value)).toContain('"type":{"kind":"literal","value":{"kind":"string","value":"linear"}}');
    const given = valueOf(tokenOf(gradients, "effects.gradient.glow"));
    expect(normalizeGradient(given).value).toBe(given);
    expect(normalizeGradient(valueOf(tokenOf(gradients, "effects.gradient.none"))).value).toEqual({ kind: "string", value: "none" });
  });
  it("prints a join: the head by type, the stops with their position as a percentage, layers joined with a comma", () => {
    expect(printed(gradients, "effects.gradient.brand")).toBe("linear-gradient(135deg, {colors.ink} 0%, {colors.paper} 100%)");
    expect(printed(gradients, "effects.gradient.plain")).toBe("linear-gradient({colors.ink}, {colors.paper})");
    expect(printed(gradients, "effects.gradient.glow")).toBe("radial-gradient(circle at 50% 40%, alpha({colors.ink}, 0.4), transparent)");
    expect(printed(gradients, "effects.gradient.spin")).toBe("conic-gradient(from 90deg at 50% 50%, {colors.ink} 35%, {colors.paper})");
    expect(printed(gradients, "effects.gradient.sheen")).toBe("radial-gradient(ellipse, {colors.paper}, transparent), linear-gradient(180deg, {colors.ink}, {colors.paper})");
    expect(printed(gradients, "effects.gradient.none")).toBe("none");
  });
  it("the gradient prints the same from the model's value and from the value as written", () => {
    expect(show(printGradient(brand))).toBe("linear-gradient(135deg, {colors.ink} 0%, {colors.paper} 100%)");
    expect(show(printGradient([brand]))).toBe(show(printGradient(brand)));
    expect(() => printGradient(7)).toThrow(/not a gradient/);
  });
  it("a gradient reads a reference in its angle or its stop position and prints it (nothing is dropped)", () => {
    const ref = { kind: "ref", path: "layout.angle" } as const;
    const value = { kind: "struct", valueKind: "gradient", layers: [{ type: lit({ kind: "string", value: "conic" }), angle: ref, stops: { kind: "struct", valueKind: "gradient.stop", layers: [{ color: lit({ kind: "string", value: "red" }), position: ref }, { color: lit({ kind: "string", value: "blue" }) }] } }] };
    expect(show(printGradient(value))).toBe("conic-gradient(from {layout.angle}deg, red {layout.angle}, blue)");
  });
  it("the grammar's checks reach the build: stops, a literal colour, an order, a range, a type, the centre", async () => {
    const one = async (g: R): Promise<string[]> => (await full({ colors: INK, effects: { gradient: { g } } })).filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`);
    const a = { color: { ref: "colors.ink" } };
    const b = { color: { ref: "colors.paper" } };
    expect(await one({ stops: [a, b] })).toEqual([]);
    expect(await one({ stops: [a] })).toEqual(["effects.gradient.g.stops: a gradient has at least two stops"]);
    expect((await one({ stops: [{ color: "#000" }, b] }))[0]).toContain("effects.gradient.g.stops[0].color");
    expect((await one({ stops: [{ ...a, position: 0.6 }, { ...b, position: 0.4 }] }))[0]).toContain("is below the one before it (0.6)");
    expect((await one({ stops: [{ ...a, position: 1.5 }, b] }))[0]).toContain("1.5");
    expect(await one({ type: "spiral", stops: [a, b] })).toHaveLength(1);
    expect((await one({ type: "radial", position: [50], stops: [a, b] }))[0]).toContain("two numbers");
    expect((await one({ position: [50, 50], stops: [a, b] }))[0]).toContain("a linear gradient has no centre");
  });
});

describe("108b-1. transition: fields, time and easing, property in camelCase, lists, none", () => {
  const motion = {
    animation: {
      duration: { base: 200, fast: 120 },
      easing: { base: "cubic-bezier(0.2, 0, 0, 1)", out: "ease-out" },
      delay: { short: 50 },
      transitions: {
        fade: { property: "opacity", duration: { ref: "animation.duration" }, timingFunction: { ref: "animation.easing" } },
        quick: { property: "opacity", duration: { ref: "animation.duration.fast" }, timingFunction: { ref: "animation.easing.out" }, delay: { ref: "animation.delay.short" } },
        rise: [
          { property: "opacity", duration: 200 },
          { property: "boxShadow", duration: "0.12s", timingFunction: "ease-in", delay: 50 },
        ],
        many: { property: ["opacity", "backgroundColor"], duration: 150 },
        bare: { duration: 100 },
        still: "none",
      },
    },
  };
  it("prints property duration timing-function delay; a number is ms; a property is CSS's spelling; a list of properties is one per property", () => {
    expect(printed(motion, "animation.transitions.fade")).toBe("opacity {animation.duration} {animation.easing}");
    expect(printed(motion, "animation.transitions.quick")).toBe("opacity {animation.duration.fast} {animation.easing.out} {animation.delay.short}");
    expect(printed(motion, "animation.transitions.rise")).toBe("opacity 200ms, box-shadow 120ms ease-in 50ms");
    expect(printed(motion, "animation.transitions.many")).toBe("opacity 150ms, background-color 150ms");
    expect(printed(motion, "animation.transitions.bare")).toBe("100ms");
    expect(printed(motion, "animation.transitions.still")).toBe("none");
  });
  it("the model keeps the property in camelCase", () => {
    const rise = JSON.stringify(valueOf(tokenOf(motion, "animation.transitions.rise")));
    expect(rise).toContain('"value":"boxShadow"');
    expect(rise).not.toContain("box-shadow");
    expect(JSON.stringify(valueOf(tokenOf(motion, "animation.transitions.many")))).toContain('"value":["opacity","backgroundColor"]');
  });
  it("prints from a value as written, lists included", () => {
    expect(show(printTransition({ property: ["opacity", "color"], duration: 100 }))).toBe("opacity 100ms, color 100ms");
    expect(show(printTransition([{ property: "WebkitMask", duration: 100 }]))).toBe("-webkit-mask 100ms");
    expect(() => printTransition(3)).toThrow(/not a transition/);
  });
  it("vendor-prefixed and custom properties print as CSS spells them", () => {
    expect(show(printTransition({ property: ["msTransform", "WebkitMask", "MozAppearance", "boxShadow"], duration: 100 }))).toBe("-ms-transform 100ms, -webkit-mask 100ms, -moz-appearance 100ms, box-shadow 100ms");
    expect(show(printTransition({ property: "--accent", duration: 100 }))).toBe("--accent 100ms");
  });
  it("a --custom property is accepted in the property (and in a list), a kebab one is the grammar's error", async () => {
    expect((await full({ animation: { transitions: { t: { property: "--accent", duration: 100 }, u: { property: ["--accent", "opacity"], duration: 100 } } } })).filter((m) => m.level === "error")).toEqual([]);
    expect((await full({ animation: { transitions: { t: { property: "box-shadow", duration: 100 } } } })).filter((m) => m.level === "error")[0]!.code).toBe("name.kebab-property");
  });
  it("check: only what the grammar cannot see, a duration below 0 (a delay may be negative)", () => {
    expect(transitionProblem({ property: "opacity", duration: 200 })).toBeUndefined();
    expect(transitionProblem({ duration: 200, delay: -50 })).toBeUndefined();
    expect(transitionProblem("none")).toBeUndefined();
    expect(transitionProblem({ duration: -1 })!.problem).toBe("the transition duration: -1 is below 0: a duration cannot be negative");
    expect(transitionProblem({ duration: "-0.1s" })!.problem).toContain('"-0.1s" is below 0');
    expect(transitionProblem([{ duration: 100 }, { duration: -5 }])!.problem).toContain("transition 2 duration");
    expect(transitionProblem({ duration: { ref: "animation.duration" } })).toBeUndefined();
    expect(transitionProblem(7)!.problem).toContain("is not a transition");
  });
  it("the build refuses what the grammar sees, once: no duration, a listed all, a repeat, an empty list", async () => {
    const one = async (t: unknown): Promise<string[]> => (await full({ animation: { transitions: { t } } })).filter((m) => m.level === "error").map((m) => m.problem);
    expect(await one({ property: "opacity" })).toHaveLength(1);
    expect(await one({ duration: 100, property: ["opacity", "all"] })).toHaveLength(1);
    expect(await one({ duration: 100, property: ["opacity", "opacity"] })).toHaveLength(1);
    expect(await one({ duration: 100, property: [] })).toHaveLength(1);
    expect(await one({ duration: 100, delay: "soon" })).toHaveLength(1);
  });
  it("the build: a transition with a bad easing is an error at its token", async () => {
    expect((await full(motion)).filter((m) => m.level === "error")).toEqual([]);
    const bad = structuredClone(motion) as R;
    bad.animation.transitions.fade.timingFunction = "cubic-bezier(1.5, 0, 0, 1)";
    const m = (await full(bad)).filter((x) => x.level === "error");
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ code: "shape.pattern", path: "animation.transitions.fade.timingFunction" });
  });
});

describe("108b-2. animation: keyframes, defaults from the groups' base, the shorthand", () => {
  const withBase = {
    animation: {
      duration: { base: 200, spin: 800 },
      easing: { base: "cubic-bezier(0.2, 0, 0, 1)", linear: "linear" },
      delay: { long: 150 },
      keyframes: { "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } }, spin: { from: { rotate: "0deg" }, to: { rotate: "360deg" } } },
      animations: {
        "fade-in": { keyframes: "fade-in" },
        late: { keyframes: "fade-in", delay: { ref: "animation.delay.long" } },
        spin: { keyframes: "spin", duration: { ref: "animation.duration.spin" }, timingFunction: { ref: "animation.easing.linear" }, iterationCount: "infinite" },
        bounce: { keyframes: "spin", duration: 300, iterationCount: 3, direction: "alternate", fillMode: "both", playState: "paused" },
        off: "none",
      },
    },
  };
  it("a duration and a timingFunction left out are the groups' own values, in the model", () => {
    const v = JSON.stringify(valueOf(tokenOf(withBase, "animation.animations.fade-in")));
    expect(v).toContain('"duration":{"kind":"ref","path":"animation.duration"}');
    expect(v).toContain('"timingFunction":{"kind":"ref","path":"animation.easing"}');
    expect(tokensOf(withBase).messages).toEqual([]);
  });
  it("prints the shorthand: name duration timing-function delay iteration-count direction fill-mode play-state", () => {
    expect(printed(withBase, "animation.animations.fade-in")).toBe("{animation.keyframes.fade-in} {animation.duration} {animation.easing}");
    expect(printed(withBase, "animation.animations.late")).toBe("{animation.keyframes.fade-in} {animation.duration} {animation.easing} {animation.delay.long}");
    expect(printed(withBase, "animation.animations.spin")).toBe("{animation.keyframes.spin} {animation.duration.spin} {animation.easing.linear} infinite");
    expect(printed(withBase, "animation.animations.bounce")).toBe("{animation.keyframes.spin} 300ms {animation.easing} 3 alternate both paused");
    expect(printed(withBase, "animation.animations.off")).toBe("none");
    expect(show(printAnimation({ keyframes: "fade-in", delay: 50 }))).toBe("fade-in 0ms 50ms");
    expect(() => printAnimation([{ keyframes: "a" }, { keyframes: "b" }])).toThrow(/not an animation/);
  });
  it("the build: with no duration base, an animation that leaves its duration out is an error naming the base (Q686)", async () => {
    const theme = { animation: { easing: { base: "ease-out" }, duration: { fast: 120 }, keyframes: { f: { from: { opacity: 0 }, to: { opacity: 1 } } }, animations: { f: { keyframes: "f" } } } };
    const m = (await full(theme)).filter((x) => x.level === "error");
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ code: "value.animation-default-missing", path: "animation.animations.f" });
    expect(m[0]!.problem).toBe("animation.animations.f has no duration, and animation.duration has no base to default to");
    expect(m[0]!.fix).toContain("animation: { duration: { base: 200 } }");
  });
  it("with no easing base no timing function is written, and none prints (CSS's ease); a written one is kept", async () => {
    const theme = { animation: { duration: { base: 200 }, keyframes: { f: { from: { opacity: 0 }, to: { opacity: 1 } } }, animations: { f: { keyframes: "f" }, g: { keyframes: "f", timingFunction: "ease-in" } } } };
    expect((await full(theme)).filter((x) => x.level === "error")).toEqual([]);
    expect(printed(theme, "animation.animations.f")).toBe("{animation.keyframes.f} {animation.duration}");
    expect(printed(theme, "animation.animations.g")).toBe("{animation.keyframes.f} {animation.duration} ease-in");
  });
  it("neither base: one error (the duration's), not two", async () => {
    const theme = { animation: { keyframes: { f: { from: { opacity: 0 }, to: { opacity: 1 } } }, animations: { f: { keyframes: "f" }, g: { keyframes: "f", duration: 100 } } } };
    const m = (await full(theme)).filter((x) => x.level === "error");
    expect(m.map((x) => [x.code, x.path])).toEqual([["value.animation-default-missing", "animation.animations.f"]]);
  });
  it("check: what the grammar cannot see, a duration below 0 and a list in place of one animation", () => {
    expect(animationProblem({ keyframes: "fade-in" })).toBeUndefined();
    expect(animationProblem("none")).toBeUndefined();
    expect(animationProblem([{ keyframes: "a" }, { keyframes: "b" }])!.problem).toContain("is not an animation");
    expect(animationProblem({ keyframes: "a", duration: -5 })!.problem).toBe("the animation duration: -5 is below 0: a duration cannot be negative");
    expect(animationProblem({ keyframes: "a", delay: -5 })).toBeUndefined();
  });
  it("the build: a bad fill mode, direction, play state, count and field are the grammar's, each once", async () => {
    const one = async (a: R): Promise<string[]> => (await full({ ...withBase, animation: { ...withBase.animation, animations: { x: { keyframes: "fade-in", ...a } } } })).filter((m) => m.level === "error").map((m) => m.path);
    expect(await one({ fillMode: "all" })).toEqual(["animation.animations.x.fillMode"]);
    expect(await one({ direction: "sideways" })).toEqual(["animation.animations.x.direction"]);
    expect(await one({ playState: "stopped" })).toEqual(["animation.animations.x.playState"]);
    expect(await one({ iterationCount: -1 })).toEqual(["animation.animations.x.iterationCount"]);
    expect(await one({ speed: 2 })).toHaveLength(1);
    expect(await one({ duration: -5 })).toEqual(["animation.animations.x"]);
  });
});

describe("108b-3. shadow: inline derivations per mode, the pair warning (Q676)", () => {
  const layer = (blur: number, color: R | string, extra: R = {}): R => ({ offsetY: 1, blur, color, ...extra });
  it("an inline derivation colour is accepted and printed as the derivation, over a colour that has a dark value", async () => {
    const theme = {
      colors: { ink: ["#0e1117", "#f4f4f4"], shadow: { soft: [{ ref: "colors.ink", modifiers: [{ alpha: 0.08 }] }, { ref: "colors.ink", modifiers: [{ alpha: 0.4 }] }] } },
      effects: { shadow: { sm: layer(2, { ref: "colors.ink", modifiers: [{ alpha: 0.1 }] }), md: layer(4, { ref: "colors.shadow.soft" }) } },
    };
    expect((await full(theme)).filter((m) => m.level !== "note")).toEqual([]);
    expect(printed(theme, "effects.shadow.sm")).toBe("0 1px 2px alpha({colors.ink}, 0.1)");
    expect(printed(theme, "effects.shadow.md")).toBe("0 1px 4px {colors.shadow.soft}");
    expect(show(printShadow([{ offsetY: 1, blur: 2, color: { ref: "colors.ink" } }]))).toBe("0 1px 2px {colors.ink}");
  });
  it("a literal colour stays an error", () => {
    expect(shadowProblem({ offsetY: 1, blur: 2, color: "#000" })!.problem).toContain("literal colour");
  });
  it("two layers that differ only in colour warn, at the token, with the code and the fix (from the kind's check)", async () => {
    const theme = { colors: { a: "#111111", b: "#eeeeee" }, effects: { shadow: { pair: [layer(2, { ref: "colors.a" }), layer(2, { ref: "colors.b" })] } } };
    const m = (await full(theme)).filter((x) => x.code === "value.shadow-pair");
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ level: "warning", path: "effects.shadow.pair", fix: "a pair? use a colour pair or a `theme` table" });
    expect((await full(theme)).filter((x) => x.level === "error")).toEqual([]);
  });
  it("the pair warning is by value: defaults and units count; a different size, count, or two amounts of one colour do not warn", async () => {
    const a = { ref: "colors.a" };
    const b = { ref: "colors.b" };
    const warns = (v: unknown): number => (shadowProblem(v)?.code === "value.shadow-pair" ? 1 : 0);
    expect(warns([layer(2, a), layer(2, b)])).toBe(1);
    expect(warns([layer(2, a, { offsetX: 0, spread: 0, inset: false }), layer(2, b)])).toBe(1);
    expect(warns([layer(2, a), layer(2, "transparent")])).toBe(1);
    expect(warns([{ offsetY: 1, blur: 2, color: a }, { offsetY: "1px", blur: "2px", color: b }])).toBe(1);
    expect(warns([layer(2, a), layer(3, b)])).toBe(0);
    expect(warns([layer(2, a), layer(2, a)])).toBe(0);
    expect(warns([layer(2, a, { inset: true }), layer(2, b)])).toBe(0);
    expect(warns([layer(2, a), layer(2, b), layer(2, { ref: "colors.c" })])).toBe(0);
    expect(warns([layer(2, { ref: "colors.a", modifiers: [{ alpha: 0.1 }] }), layer(2, { ref: "colors.a", modifiers: [{ alpha: 0.2 }] })])).toBe(0);
    expect(warns(layer(2, a))).toBe(0);
    expect(warns("none")).toBe(0);
    const theme = { colors: { a: "#111111", b: "#eeeeee" }, effects: { shadow: { sm: [layer(1, a), layer(3, b)], solo: layer(2, a) } } };
    expect((await full(theme)).filter((x) => x.code === "value.shadow-pair")).toEqual([]);
  });
  it("a mode cell with such a pair warns at the cell", async () => {
    const theme = {
      colors: { a: "#111111", b: "#eeeeee" },
      effects: { shadow: { x: { base: layer(2, { ref: "colors.a" }), modes: { theme: { dark: [layer(2, { ref: "colors.a" }), layer(2, { ref: "colors.b" })] } } } } },
    };
    const m = (await full(theme)).filter((x) => x.code === "value.shadow-pair");
    expect(m).toHaveLength(1);
    expect(m[0]!.path).toContain("dark");
  });
});

// ---- the examples (read-only): each one that shows a kind's value builds with the messages its comments state

const HAS = existsSync(EXAMPLES);
const load = async (file: string): Promise<R> => structuredClone((await import(/* @vite-ignore */ path.join(EXAMPLES, file))).default) as R;
const FILES = [
  "animation/01-plain-values.ts", "animation/02-easings.ts", "animation/03-delays-and-roles.ts", "animation/04-duration-scale.ts", "animation/05-keyframes.ts", "animation/06-animations.ts",
  "animation/07-transitions.ts", "animation/08-reduced-motion.ts", "animation/09-bound-mode.ts", "animation/10-brands.ts", "animation/11-beast-mode.ts",
  "effects/02-one-shadow.ts", "effects/03-shadow-scale.ts", "effects/06-dark-pair.ts", "effects/10-scales.ts", "effects/11-gradients.ts", "effects/13-text-and-drop-shadows.ts",
  "borders/01-plain-values.ts", "borders/02-border-tokens.ts",
];

it.todo("example animation/04: the duration scale's 120, 320 and 480 ms are computed once the values pass runs (step 7, M1.T3.S8); effects/10 likewise");

describe.skipIf(!HAS)("the examples that show a motion, effect or border value", () => {
  for (const file of FILES)
    it(`${file} builds with no error and no shadow-pair warning, and every kind value it writes passes its check and prints`, async () => {
      const raw = await load(file);
      const out = await full(raw);
      expect(out.filter((m) => m.level === "error" || m.code === "value.shadow-pair"), JSON.stringify(out)).toEqual([]);
      const { tokens } = tokensOf(raw);
      for (const t of tokens) {
        const [domain, key] = t.path.split(".") as [string, string];
        const sub = SUBSYSTEMS.find((s) => s.key === domain);
        const spec = (sub?.schema as Record<string, Subsystem["schema"][string]> | undefined)?.[key];
        if (!sub || !spec || spec.tag !== "token" || !["time", "easing", "transition", "animation", "gradient", "shadow"].includes(spec.kind)) continue;
        const entry = sub.kinds![spec.kind]!;
        for (const v of [t.value, ...t.overrides.map((o) => o.value)]) {
          if (v.kind !== "literal" && v.kind !== "struct") continue;
          const value = v.kind === "literal" ? v.value : v;
          expect(entry.check?.(value, { ...(spec.min !== undefined && { min: spec.min }) }), `${file} ${t.path}`).toBeUndefined();
          entry.print!(value, {});
        }
      }
    });
  it("the values the examples state", async () => {
    const check = (file: string, says: string): void => expect(readFileSync(path.join(EXAMPLES, file), "utf8").includes(says), `${file} says ${says}`).toBe(true);
    // 06: fade-in defaults to the groups' base; spin names its own duration and curve
    check("animation/06-animations.ts", "so fade-in runs 200ms with cubic-bezier(0.2, 0, 0, 1)");
    const anim = await load("animation/06-animations.ts");
    expect(printed(anim, "animation.animations.fade-in")).toBe("{animation.keyframes.fade-in} {animation.duration} {animation.easing}");
    expect(printed(anim, "animation.animations.spin")).toBe("{animation.keyframes.spin} {animation.duration.spin} {animation.easing.linear} infinite");
    // 07: a list is several transitions; "none" is a value
    check("animation/07-transitions.ts", "rise has 2");
    const tr = await load("animation/07-transitions.ts");
    expect(printed(tr, "animation.transitions.rise")).toBe("opacity {animation.duration} {animation.easing}, transform {animation.duration.fast} {animation.easing.out} {animation.delay.short}");
    expect(printed(tr, "animation.transitions.still")).toBe("none");
    // 03: a delay may be negative: stagger is -100ms
    check("animation/03-delays-and-roles.ts", "stagger is -100ms");
    expect(valueOf(tokenOf(await load("animation/03-delays-and-roles.ts"), "animation.delay.stagger"))).toEqual({ kind: "number", value: -100 });
    // 04: the scale grows from the seed, 200ms, in three steps (the steps' values are the generator's, evaluated at print time)
    check("animation/04-duration-scale.ts", "fast 120ms, slow 320ms, slower 480ms");
    const scale = tokensOf(await load("animation/04-duration-scale.ts")).tokens.filter((t) => t.path.startsWith("animation.duration"));
    expect(scale.map((t) => t.path)).toEqual(["animation.duration", "animation.duration.fast", "animation.duration.slow", "animation.duration.slower"]);
    expect(valueOf(scale[0]!)).toEqual({ kind: "number", value: 200 });
    // 11: brand is linear, 135, from 0 to 1; glow is radial with a circle; sheen has 2 layers
    check("effects/11-gradients.ts", "brand is linear, angle 135");
    const g = await load("effects/11-gradients.ts");
    expect(printed(g, "effects.gradient.brand")).toBe("linear-gradient(135deg, {colors.brand.100} 0%, {colors.brand.700} 100%)");
    expect(printed(g, "effects.gradient.glow")).toBe("radial-gradient(circle, alpha({colors.brand.500}, 0.4), transparent)");
    check("effects/11-gradients.ts", "sheen has 2 layers");
    expect(printed(g, "effects.gradient.sheen").split("-gradient(").length - 1).toBe(2);
    // 03: md has 2 layers, lg 3, inner is inset
    check("effects/03-shadow-scale.ts", "md: [");
    expect(printed(await load("effects/03-shadow-scale.ts"), "effects.shadow.inner")).toBe("inset 0 1px 2px alpha({colors.ink}, 0.1)");
    expect(printed(await load("effects/02-one-shadow.ts"), "effects.shadow")).toBe("0 2px 4px alpha({colors.ink}, 0.1)");
    // 06: a shadow takes no pair itself; a list of two is two layers (their colours are refs, their sizes differ)
    check("effects/06-dark-pair.ts", "so `[a, b]` on a shadow is two layers, never light and dark");
    // borders: 01 and 02 print the lengths and the style they state
    check("borders/01-plain-values.ts", "xl is 1.5rem");
    expect(printed(await load("borders/02-border-tokens.ts"), "borders.style")).toBe("solid");
  });
});
