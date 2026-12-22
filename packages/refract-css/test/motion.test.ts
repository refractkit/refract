// Step 208 (M1.T6.S22): the time, transition, animation, gradient and easing kinds and the reduced-motion floor, printed by the CSS adapter (ADR 0008 decision 3's kind bullets, ADR 0002 decision 13).
// The time kind prints its computed value, a number of milliseconds (a `"0.2s"` is `200ms`, ADR 0008 decision 3); the floor's own rules are also asserted in globals-surface-motion.test.ts, this file asserts them in the printed sheet.
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { canonCss } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R, config: R = {}) => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: "css" }], ...config } as never, { adapters: { css } } as never);
  const file = (r.outputs["css"]?.["theme.css"] ?? "") as string;
  const errors = r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem}`);
  return { r, file, errors };
};
/** The `:root` declarations of the tokens layer, by property. */
const root = (file: string): Map<string, string> => {
  const m = new Map<string, string>();
  for (const l of canonCss(file, { layer: "refract.tokens", statement: false })) {
    const x = /^@layer refract\.tokens \| :root \| ([^:]+): (.*)$/.exec(l);
    if (x) m.set(x[1]!, x[2]!);
  }
  return m;
};
const KF = { k: { from: { opacity: 0 }, to: { opacity: 1 } } };

describe("time (Q393)", () => {
  it("a number is ms, a string is its computed ms, a negative delay keeps its sign, a reference is var()", async () => {
    const t = await run({ animation: { duration: { a: 200, b: "0.2s", c: "150ms", r: { ref: "animation.duration.c" } }, delay: { neg: -100, negs: "-0.1s", d: { ref: "animation.duration.c" } } } });
    expect(t.errors).toEqual([]);
    const r = root(t.file);
    expect(r.get("--df-duration-a")).toBe("200ms");
    expect(r.get("--df-duration-b")).toBe("200ms");
    expect(r.get("--df-duration-c")).toBe("150ms");
    expect(r.get("--df-duration-r")).toBe("var(--df-duration-c)");
    expect(r.get("--df-delay-neg")).toBe("-100ms");
    expect(r.get("--df-delay-negs")).toBe("-100ms");
    expect(r.get("--df-delay-d")).toBe("var(--df-duration-c)");
  });
  it("a join of times: references stay var(), a literal part is converted to ms like a token", async () => {
    const t = await run({ animation: { duration: { a: "0.2s", b: "150ms", refs: { join: [{ ref: "animation.duration.a" }, ", ", { ref: "animation.duration.b" }] }, lits: { join: ["0.2s", ", ", "150ms"] }, mix: { join: [{ ref: "animation.duration.b" }, ", ", "0.25s"] } } } });
    expect(t.errors).toEqual([]);
    const r = root(t.file);
    expect(r.get("--df-duration-refs")).toBe("var(--df-duration-a), var(--df-duration-b)");
    expect(r.get("--df-duration-lits")).toBe("200ms, 150ms");
    expect(r.get("--df-duration-mix")).toBe("var(--df-duration-b), 250ms");
  });
});

describe("transition (Q381, Q392)", () => {
  const anim = (x: R): R => ({ animation: { duration: { base: 200, fast: 100 }, easing: { base: "ease-out", io: "ease-in-out" }, delay: { s: "0.05s" }, ...x } });
  it("a single, a list, none; a camelCase property in kebab-case, all stays; refs are var(); a time string is its ms", async () => {
    const t = await run(anim({ transitions: {
      one: { property: "boxShadow", duration: { ref: "animation.duration.fast" }, timingFunction: { ref: "animation.easing.io" }, delay: { ref: "animation.delay.s" } },
      all: { property: "all", duration: "0.3s" },
      list: [{ property: "opacity", duration: 150 }, { property: "backgroundColor", duration: "0.2s", timingFunction: "linear", delay: -50 }],
      none: "none",
    } }));
    expect(t.errors).toEqual([]);
    const r = root(t.file);
    expect(r.get("--df-transition-one")).toBe("box-shadow var(--df-duration-fast) var(--df-ease-io) var(--df-delay-s)");
    expect(r.get("--df-transition-all")).toBe("all 300ms");
    expect(r.get("--df-transition-list")).toBe("opacity 150ms, background-color 200ms linear -50ms");
    expect(r.get("--df-transition-none")).toBe("none");
  });
});

describe("a list that mixes a ref layer and a string-time layer (the field flag is per name, not per layer)", () => {
  const th = (layers: R[]): R => ({ animation: { duration: { slow: 300 }, delay: { late: 40 }, transitions: { c: layers } } });
  it("duration", async () => {
    const t = await run(th([{ property: "opacity", duration: "0.25s" }, { property: "color", duration: { ref: "animation.duration.slow" } }]));
    expect(t.errors).toEqual([]);
    expect(root(t.file).get("--df-transition-c")).toBe("opacity 250ms, color var(--df-duration-slow)");
  });
  it("delay", async () => {
    const t = await run(th([{ property: "opacity", duration: 100, delay: "-0.5s" }, { property: "color", duration: 100, delay: { ref: "animation.delay.late" } }]));
    expect(t.errors).toEqual([]);
    expect(root(t.file).get("--df-transition-c")).toBe("opacity 100ms -500ms, color 100ms var(--df-delay-late)");
  });
  it("in a brand entry", async () => {
    const t = await run({ brands: { b: { animation: { transitions: { c: [{ property: "opacity", duration: "0.25s" }, { property: "color", duration: { ref: "animation.duration.slow" } }] } } } }, animation: { duration: { slow: 300 }, transitions: { c: [{ property: "opacity", duration: 100 }] } } });
    expect(t.errors).toEqual([]);
    expect(t.file).toContain("opacity 250ms, color var(--df-duration-slow)");
  });
});

describe("animation (Q391, Q686) and keyframes", () => {
  const kf = (animations: R, group: R = { duration: { base: 200 }, easing: { base: "ease-out" } }): R => ({ animation: { ...group, keyframes: KF, animations } });
  it("with and without its own duration and timing function: the groups' base fills the rest; the keyframes name is prefixed", async () => {
    const t = await run(kf({ plain: { keyframes: "k" }, own: { keyframes: "k", duration: 300, timingFunction: "linear" }, viaRef: { keyframes: { ref: "animation.keyframes.k" } } }));
    expect(t.errors).toEqual([]);
    const r = root(t.file);
    expect(r.get("--df-animate-plain")).toBe("var(--df-duration) var(--df-ease) df-k");
    expect(r.get("--df-animate-own")).toBe("300ms linear df-k");
    expect(r.get("--df-animate-via-ref")).toBe("var(--df-duration) var(--df-ease) df-k");
  });
  it("a time string is its ms in an animation too", async () => {
    const t = await run(kf({ a: { keyframes: "k", duration: "0.4s", delay: "-0.1s" } }));
    expect(t.errors).toEqual([]);
    expect(root(t.file).get("--df-animate-a")).toBe("400ms var(--df-ease) -100ms df-k");
  });
  it("no easing base prints no timing function; no duration base is an error", async () => {
    const t = await run(kf({ a: { keyframes: "k" } }, { duration: { base: 200 } }));
    expect(t.errors).toEqual([]);
    expect(root(t.file).get("--df-animate-a")).toBe("var(--df-duration) df-k");
    const bad = await run(kf({ a: { keyframes: "k" } }, {}));
    expect(bad.errors.map((e) => e.split(" ")[0])).toEqual(["value.animation-default-missing"]);
  });
  it("@keyframes is printed once, in theme.css, whatever the number of animations that read it", async () => {
    const t = await run(kf({ a: { keyframes: "k" }, b: { keyframes: "k", duration: 50 } }));
    expect(canonCss(t.file).filter((l) => l.includes("@keyframes df-k | from"))).toHaveLength(1);
    expect(t.file.match(/@keyframes df-k\b/g)).toHaveLength(1);
  });
});

describe("gradient (Q380) and easing (Q395)", () => {
  it("linear with an angle, radial with a shape and position, conic; var() refs and literal stops with positions", async () => {
    const t = await run({ colors: { ink: "#111111", sky: "#3366ff", paper: "#ffffff" }, effects: { gradient: {
      lin: { angle: 45, stops: [{ color: { ref: "colors.ink" } }, { color: { ref: "colors.paper" }, position: 0.5 }, { color: { ref: "colors.sky" }, position: 1 }] },
      rad: { type: "radial", shape: "ellipse", position: [30, 70], stops: [{ color: { ref: "colors.ink" }, position: 0 }, { color: { ref: "colors.paper" } }] },
      con: { type: "conic", angle: 180, position: [50, 50], stops: [{ color: { ref: "colors.ink" } }, { color: { ref: "colors.sky" }, position: 0.75 }] },
    } } });
    expect(t.errors).toEqual([]);
    const r = root(t.file);
    expect(r.get("--df-gradient-lin")).toMatch(/^linear-gradient\(45deg, var\(--df-color-ink\), var\(--df-color-paper\) 50%, var\(--df-color-sky\) 100%\)$/);
    expect(r.get("--df-gradient-rad")).toMatch(/^radial-gradient\(ellipse at 30% 70%, var\(--df-color-ink\) 0%, var\(--df-color-paper\)\)$/);
    expect(r.get("--df-gradient-con")).toBe("conic-gradient(from 180deg at 50% 50%, var(--df-color-ink), var(--df-color-sky) 75%)");
  });
  it("cubic-bezier, steps with jump-none, linear() stops and a keyword print as written", async () => {
    const t = await run({ animation: { easing: { bez: "cubic-bezier(0.2, 0, 0, 1)", stp: "steps(4, jump-none)", lin: "linear(0, 0.5 50%, 1)", kw: "ease-in-out" } } });
    expect(t.errors).toEqual([]);
    const r = root(t.file);
    expect(r.get("--df-ease-bez")).toBe("cubic-bezier(0.2, 0, 0, 1)");
    expect(r.get("--df-ease-stp")).toBe("steps(4, jump-none)");
    expect(r.get("--df-ease-lin")).toBe("linear(0, 0.5 50%, 1)");
    expect(r.get("--df-ease-kw")).toBe("ease-in-out");
  });
});

describe("the reduced-motion floor (ADR 0002 decision 13)", () => {
  const floorLines = (file: string): string[] => canonCss(file).filter((l) => l.includes("refract.env.floor") && l.includes("@media"));
  it("true: the blanket rule in refract.env.floor, no !important", async () => {
    const t = await run({ globals: { reducedMotion: true } });
    expect(t.errors).toEqual([]);
    const l = floorLines(t.file);
    expect(l.length).toBeGreaterThan(0);
    expect(l.join("\n")).toContain("@media (prefers-reduced-motion: reduce)");
    expect(l.join("\n")).not.toContain("!important");
    expect(l.filter((x) => x.includes("animation-duration: 0.01ms"))).toHaveLength(1);
    expect(t.file).not.toContain("!important");
    expect(t.r.messages.some((m) => m.code === "build.scoped-root")).toBe(false);
  });
  it("scoped: under the theme root, and the default root `:root` is noted (build.scoped-root); a root of its own is not", async () => {
    const t = await run({ globals: { reducedMotion: "scoped" } });
    expect(floorLines(t.file).join("\n")).toContain(":where(:root)");
    expect(t.r.messages.filter((m) => m.code === "build.scoped-root").map((m) => m.level)).toEqual(["note"]);
    const own = await run({ globals: { reducedMotion: "scoped" } }, { root: ".app" });
    expect(floorLines(own.file).join("\n")).toContain(":where(.app)");
    expect(own.r.messages.some((m) => m.code === "build.scoped-root")).toBe(false);
  });
  it("false and absent print nothing", async () => {
    expect(floorLines((await run({ globals: { reducedMotion: false } })).file)).toEqual([]);
    expect(floorLines((await run({ globals: {} })).file)).toEqual([]);
  });
  it("a part's env entry wins over the floor: the floor is in the earlier layer", async () => {
    const t = await run({ globals: { reducedMotion: true }, components: { spin: { parts: { root: { css: { animationName: "spin" }, when: [{ if: { env: "reduced-motion" }, css: { animationDuration: "1s" } }] } } } } });
    expect(t.errors).toEqual([]);
    const statement = /@layer ([^;]*refract\.env[^;]*);/.exec(t.file)?.[1] ?? "";
    const order = statement.split(",").map((s) => s.trim());
    expect(order.indexOf("refract.env.floor")).toBeGreaterThanOrEqual(0);
    expect(order.indexOf("refract.env.floor")).toBeLessThan(order.indexOf("refract.env.parts"));
    const lines = canonCss(t.file);
    expect(lines.some((l) => l.includes("refract.env.parts") && l.includes("animation-duration: 1s"))).toBe(true);
  });
});
